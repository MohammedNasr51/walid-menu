import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LuArrowUpDown as ArrowUpDown,
  LuCheck as Check,
  LuChevronDown as ChevronDown,
  LuChevronUp as ChevronUp,
  LuCircleCheck as CheckCircle2,
  LuCircleX as XCircle,
  LuClock as Clock,
  LuMessageSquareText as NoteIcon,
  LuRefreshCw as RefreshCw,
  LuRotateCcw as RotateCcw,
  LuSearch as Search,
  LuShoppingBag as ShoppingBag,
  LuTag as Tag,
  LuWallet as Wallet,
  LuX as X,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError, isConflictError } from "../api/errors";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { canEditSection } from "../permissions";
import type { User } from "../types";

type Localized = { ar: string; en: string };
type OrderItem = {
  name?: Localized;
  productName?: Localized;
  quantity: number;
  salesUnit?: "piece" | "kg";
  unit?: "piece" | "kg";
  note?: string;
  regularLineTotal?: number;
  discountAmount?: number;
  lineTotal: number;
  offerTitle?: Localized;
  choices?: Array<{ groupName: Localized; choiceName: Localized; priceDelta: number; quantity?: number }>;
};
type Order = {
  _id: string;
  reference: string;
  createdAt: string;
  updatedAt?: string | null;
  status: "whatsapp_opened" | "confirmed" | "cancelled";
  total: number;
  deliveryFee?: number;
  orderNote?: string;
  items: OrderItem[];
};

type StatusFilter = "all" | Order["status"];
type OrderSort = "newest" | "oldest" | "total-desc" | "total-asc";

const STATUS_META: Record<Order["status"], { label: string; tone: "amber" | "emerald" | "rose"; Icon: typeof Clock }> = {
  whatsapp_opened: { label: "فُتح واتساب · بانتظار التأكيد", tone: "amber", Icon: Clock },
  confirmed: { label: "تم تأكيده", tone: "emerald", Icon: CheckCircle2 },
  cancelled: { label: "ملغي", tone: "rose", Icon: XCircle },
};

const COLLAPSED_ITEM_LIMIT = 1;
const ORDERS_PAGE_SIZE = 30;

function formatExtraItemsLabel(count: number): string {
  if (count === 1) return "صنف إضافي واحد";
  if (count === 2) return "صنفان إضافيان";
  if (count <= 10) return `${count} أصناف إضافية`;
  return `${count} صنفًا إضافيًا`;
}

export function OrdersPage({
  user,
  focusOrderId,
  onFocusOrderHandled,
}: {
  user?: User;
  focusOrderId?: string | null;
  onFocusOrderHandled?: () => void;
}) {
  const queryClient = useQueryClient();
  const canEdit = user ? canEditSection(user, "orders") : true;
  const [cancelOrder, setCancelOrder] = useState<Order | null>(null);
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<OrderSort>("newest");
  const [visibleCount, setVisibleCount] = useState(ORDERS_PAGE_SIZE);
  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    setVisibleCount(ORDERS_PAGE_SIZE);
  }, [statusFilter, deferredSearch, sortBy]);

  const toggleOrderExpanded = (orderId: string) => {
    setExpandedOrders((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  const query = useQuery<Order[]>({
    queryKey: ["orders"],
    queryFn: () => apiRequest("/dashboard/orders"),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  const status = useMutation({
    mutationFn: ({ id, value, expectedUpdatedAt }: { id: string; value: "confirmed" | "cancelled"; expectedUpdatedAt?: string | null }) =>
      apiRequest(`/dashboard/orders/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status: value,
          ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
        }),
      }),
    onSuccess: (_data, variables) => {
      setCancelOrder(null);
      status.reset();
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-notifications"] });
      toast.success(variables.value === "confirmed" ? "تم تأكيد الطلب بنجاح" : "تم إلغاء الطلب");
    },
    onError: (err) => {
      if (isConflictError(err)) {
        setCancelOrder(null);
        status.reset();
        queryClient.invalidateQueries({ queryKey: ["orders"] });
        queryClient.invalidateQueries({ queryKey: ["dashboard-notifications"] });
      }
      toast.error(friendlyError(err, "تعذر تحديث حالة الطلب. يرجى المحاولة مرة أخرى."));
    },
  });

  const allOrders = query.data ?? [];

  // When navigated from a notification click, ensure the target order is visible, expanded, and marked for scroll/highlight
  useEffect(() => {
    if (!focusOrderId || !allOrders.length) return;
    const targetIdx = allOrders.findIndex((o) => o._id === focusOrderId);
    if (targetIdx === -1) {
      onFocusOrderHandled?.();
      return;
    }
    setStatusFilter("all");
    setSearch("");
    setSortBy("newest");
    setVisibleCount((prev) => Math.max(prev, targetIdx + 5));
    setExpandedOrders((prev) => ({ ...prev, [focusOrderId]: true }));
    setHighlightedOrderId(focusOrderId);
    onFocusOrderHandled?.();
  }, [focusOrderId, allOrders, onFocusOrderHandled]);

  // Scroll smoothly to the highlighted order after DOM updates (separate effect so clearing focusOrderId never cancels the timer)
  useEffect(() => {
    if (!highlightedOrderId) return;
    let raf1 = 0;
    let raf2 = 0;
    const scrollToTarget = () => {
      const el = document.querySelector<HTMLElement>(`[data-order-id="${highlightedOrderId}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(scrollToTarget);
    });
    const retryTimer = window.setTimeout(scrollToTarget, 220);
    const clearTimer = window.setTimeout(() => {
      setHighlightedOrderId((cur) => (cur === highlightedOrderId ? null : cur));
    }, 3600);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(retryTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightedOrderId]);

  const counts = useMemo(() => {
    let pending = 0;
    let confirmed = 0;
    let cancelled = 0;
    let confirmedTotal = 0;
    for (const order of allOrders) {
      if (order.status === "whatsapp_opened") pending += 1;
      else if (order.status === "confirmed") {
        confirmed += 1;
        confirmedTotal += Number(order.total) || 0;
      } else if (order.status === "cancelled") {
        cancelled += 1;
      }
    }
    return { total: allOrders.length, pending, confirmed, cancelled, confirmedTotal };
  }, [allOrders]);

  const visibleOrders = useMemo(() => {
    const q = deferredSearch.trim().toLocaleLowerCase();
    const filtered = allOrders.filter((order) => {
      if (statusFilter !== "all" && order.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        order.reference,
        ...order.items.flatMap((item) => [
          item.name?.ar,
          item.name?.en,
          item.productName?.ar,
          item.productName?.en,
          item.offerTitle?.ar,
          item.note,
        ]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
      return haystack.includes(q);
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case "total-desc":
          return b.total - a.total;
        case "total-asc":
          return a.total - b.total;
        case "newest":
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });
    return sorted;
  }, [allOrders, statusFilter, deferredSearch, sortBy]);
  const pagedOrders = useMemo(() => visibleOrders.slice(0, visibleCount), [visibleOrders, visibleCount]);
  const hasMoreOrders = visibleOrders.length > visibleCount;

  const hasActiveFilters = statusFilter !== "all" || Boolean(search.trim()) || sortBy !== "newest";
  const resetFilters = () => {
    setStatusFilter("all");
    setSearch("");
    setSortBy("newest");
  };

  return <>
    <PageTitle
      eyebrow="إدارة الطلبات"
      title="طلبات واتساب"
      action={
        <button
          type="button"
          className="secondary"
          disabled={query.isFetching}
          onClick={() => {
            status.reset();
            void query.refetch();
          }}
        >
          <RefreshCw className={query.isFetching ? "spin-icon" : ""} aria-hidden="true" />
          {query.isFetching ? "جارٍ التحديث…" : "تحديث الطلبات"}
        </button>
      }
    />
    <p className="orders-explain">
      يُسجَّل الطلب عند ضغط العميل زر واتساب. حالة «فُتح واتساب» لا تعني أن الرسالة وصلت؛ أكّد الطلب بعد مراجعة المحادثة.
    </p>

    {query.data && (
      <div className="stats orders-kpi-grid">
        <article className="stat">
          <div className="stat-icon tone-emerald"><Wallet /></div>
          <span>أرباح الطلبات المؤكدة</span>
          <strong>{counts.confirmedTotal.toLocaleString("ar-EG")} ج.م</strong>
          <small>من {counts.confirmed.toLocaleString("ar-EG")} طلب مؤكد</small>
        </article>
        <article className="stat">
          <div className="stat-icon tone-indigo"><ShoppingBag /></div>
          <span>إجمالي الطلبات</span>
          <strong>{counts.total.toLocaleString("ar-EG")}</strong>
          <small>جميع الطلبات المسجلة</small>
        </article>
        <article className="stat">
          <div className="stat-icon tone-amber"><Clock /></div>
          <span>بانتظار التأكيد</span>
          <strong>{counts.pending.toLocaleString("ar-EG")}</strong>
          <small>تحتاج مراجعة محادثة واتساب</small>
        </article>
        <article className="stat">
          <div className="stat-icon tone-emerald"><CheckCircle2 /></div>
          <span>الطلبات المؤكدة</span>
          <strong>{counts.confirmed.toLocaleString("ar-EG")}</strong>
          <small>طلبات تم تأكيدها</small>
        </article>
        <article className="stat">
          <div className="stat-icon tone-rose"><XCircle /></div>
          <span>الطلبات الملغية</span>
          <strong>{counts.cancelled.toLocaleString("ar-EG")}</strong>
          <small>طلبات تم إلغاؤها</small>
        </article>
      </div>
    )}

    {query.data && allOrders.length > 0 && (
      <div className="toolbar resource-toolbar orders-toolbar">
        <div className="resource-search">
          <Search aria-hidden="true" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث برقم الطلب أو اسم الصنف أو الملاحظة…"
          />
        </div>

        <div className="resource-controls">
          <div className="resource-filter-chips" role="group" aria-label="تصفية الطلبات حسب الحالة">
            <button
              type="button"
              className={`filter-chip ${statusFilter === "all" ? "active" : ""}`}
              aria-pressed={statusFilter === "all"}
              onClick={() => setStatusFilter("all")}
            >
              الكل ({counts.total})
            </button>
            <button
              type="button"
              className={`filter-chip ${statusFilter === "whatsapp_opened" ? "active" : ""}`}
              aria-pressed={statusFilter === "whatsapp_opened"}
              onClick={() => setStatusFilter("whatsapp_opened")}
            >
              بانتظار التأكيد ({counts.pending})
            </button>
            <button
              type="button"
              className={`filter-chip ${statusFilter === "confirmed" ? "active" : ""}`}
              aria-pressed={statusFilter === "confirmed"}
              onClick={() => setStatusFilter("confirmed")}
            >
              مؤكد ({counts.confirmed})
            </button>
            <button
              type="button"
              className={`filter-chip ${statusFilter === "cancelled" ? "active" : ""}`}
              aria-pressed={statusFilter === "cancelled"}
              onClick={() => setStatusFilter("cancelled")}
            >
              ملغي ({counts.cancelled})
            </button>
          </div>

          <label className="sort-select-wrap">
            <ArrowUpDown aria-hidden="true" />
            <select
              aria-label="ترتيب الطلبات"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as OrderSort)}
            >
              <option value="newest">الأحدث أولًا</option>
              <option value="oldest">الأقدم أولًا</option>
              <option value="total-desc">الأعلى قيمة</option>
              <option value="total-asc">الأقل قيمة</option>
            </select>
          </label>

          {hasActiveFilters && (
            <button type="button" className="secondary small-button reset-filters-btn" onClick={resetFilters}>
              <RotateCcw aria-hidden="true" /> إعادة ضبط
            </button>
          )}
        </div>
      </div>
    )}

    {query.isLoading && <Skeleton variant="orders" />}
    {query.isError && (
      <div className="page-error">
        تعذر تحميل الطلبات. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    )}
    {status.isError && !cancelOrder && (
      <div role="alert" className="page-error page-error-dismissible">
        <span>{friendlyError(status.error, "تعذر تغيير حالة الطلب. يرجى المحاولة مرة أخرى.")}</span>
        <button
          type="button"
          className="page-error-close"
          onClick={() => status.reset()}
          aria-label="إغلاق رسالة الخطأ"
        >
          <X aria-hidden="true" />
        </button>
      </div>
    )}
    {query.data && allOrders.length === 0 && <div className="table-empty">لا توجد طلبات بعد.</div>}
    {query.data && allOrders.length > 0 && visibleOrders.length === 0 && (
      <div className="table-empty">
        لا توجد طلبات مطابقة للتصفية الحالية.
        <div style={{ marginTop: 12 }}>
          <button type="button" className="secondary small-button" onClick={resetFilters}>
            <RotateCcw aria-hidden="true" /> عرض كل الطلبات
          </button>
        </div>
      </div>
    )}

    <div className="order-list">
      {pagedOrders.map((order) => {
        const meta = STATUS_META[order.status] || STATUS_META.whatsapp_opened;
        const StatusIcon = meta.Icon;
        const isExpanded = Boolean(expandedOrders[order._id]);
        const hiddenItemsCount = Math.max(0, order.items.length - COLLAPSED_ITEM_LIMIT);
        const hasMoreItems = hiddenItemsCount > 0;
        const displayedItems = isExpanded ? order.items : order.items.slice(0, COLLAPSED_ITEM_LIMIT);

        return (
          <article
            key={order._id}
            data-order-id={order._id}
            className={`order-card order-ticket tone-${meta.tone}${hasMoreItems && !isExpanded ? " is-collapsed" : ""}${highlightedOrderId === order._id ? " is-highlighted" : ""}`}
          >
            <header className="order-ticket-head">
              <div className="audit-actor">
                <span className={`audit-action-icon tone-${meta.tone}`} aria-hidden="true">
                  <StatusIcon />
                </span>
                <div>
                  <strong className="order-ref-title">طلب #{order.reference}</strong>
                  <small>
                    {new Date(order.createdAt).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" })}
                    {" · "}
                    {order.items.length} {order.items.length === 1 ? "صنف" : "أصناف"}
                  </small>
                </div>
              </div>
              <span className={`tag-pill tone-${meta.tone}`}>
                <StatusIcon aria-hidden="true" />
                {meta.label}
              </span>
            </header>

            <div className="order-items-list">
              {displayedItems.map((item, index) => {
                const isKg = item.salesUnit === "kg" || item.unit === "kg";
                const qtyText = `${item.quantity} ${isKg ? "كجم" : "قطعة"}`;
                const hasDiscount = typeof item.discountAmount === "number" && item.discountAmount > 0;
                return (
                  <div className="order-item-row" key={index}>
                    <div className="order-item-main">
                      <div className="order-item-title-line">
                        <span className="order-qty-pill">{qtyText}</span>
                        <b>{item.name?.ar || item.productName?.ar || "صنف"}</b>
                        {item.offerTitle?.ar && (
                          <span className="tag-pill tone-violet order-offer-pill">
                            <Tag aria-hidden="true" /> {item.offerTitle.ar}
                          </span>
                        )}
                      </div>

                      {Boolean(item.choices?.length) && (
                        <div className="order-item-choices">
                          {item.choices!.map((choice, cIdx) => {
                            const choiceQty = typeof choice.quantity === "number" && choice.quantity > 1 ? choice.quantity : 1;
                            const totalChoiceDelta = Math.round((choice.priceDelta * choiceQty + Number.EPSILON) * 100) / 100;
                            return (
                              <span className="order-choice-chip" key={cIdx}>
                                {choice.groupName?.ar || ""}: {choice.choiceName?.ar || ""}
                                {choiceQty > 1 ? ` × ${choiceQty}` : ""}
                                {totalChoiceDelta > 0 ? ` (+${totalChoiceDelta} ج.م)` : ""}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {item.note && (
                        <div className="order-item-note">
                          <NoteIcon aria-hidden="true" />
                          <span>ملاحظة: {item.note}</span>
                        </div>
                      )}
                    </div>

                    <div className="order-item-price">
                      {hasDiscount && item.regularLineTotal !== undefined && (
                        <del>{item.regularLineTotal.toLocaleString("ar-EG")} ج.م</del>
                      )}
                      <strong>{item.lineTotal.toLocaleString("ar-EG")} ج.م</strong>
                    </div>
                  </div>
                );
              })}

              {hasMoreItems && (
                <button
                  type="button"
                  className={`order-expand-btn${isExpanded ? " is-expanded" : ""}`}
                  aria-expanded={isExpanded}
                  onClick={() => toggleOrderExpanded(order._id)}
                >
                  {isExpanded ? (
                    <>
                      <ChevronUp aria-hidden="true" />
                      <span>عرض أقل</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown aria-hidden="true" />
                      <span>عرض المزيد ({formatExtraItemsLabel(hiddenItemsCount)})</span>
                    </>
                  )}
                </button>
              )}

              {order.orderNote && (
                <div className="order-item-note order-general-note">
                  <NoteIcon aria-hidden="true" />
                  <span>ملاحظة عامة: {order.orderNote}</span>
                </div>
              )}
            </div>

            <footer className="order-ticket-foot">
              <div className="order-total-box">
                <small>
                  الإجمالي
                  {typeof order.deliveryFee === "number" && order.deliveryFee > 0
                    ? ` (شامل التوصيل ${order.deliveryFee.toLocaleString("ar-EG")} ج.م)`
                    : ""}
                </small>
                <strong>{order.total.toLocaleString("ar-EG")} ج.م</strong>
              </div>
              {order.status === "whatsapp_opened" && canEdit ? (
                <div className="order-ticket-actions">
                  <button
                    type="button"
                    className="primary"
                    disabled={status.isPending}
                    onClick={() => status.mutate({ id: order._id, value: "confirmed", expectedUpdatedAt: order.updatedAt })}
                  >
                    <Check aria-hidden="true" /> تأكيد الاستلام
                  </button>
                  <button
                    type="button"
                    className="order-cancel-btn"
                    disabled={status.isPending}
                    onClick={() => { status.reset(); setCancelOrder(order); }}
                  >
                    <X aria-hidden="true" /> إلغاء
                  </button>
                </div>
              ) : (
                <span className={`order-final-note tone-${meta.tone}`}>
                  {order.status === "confirmed"
                    ? "تم تأكيد هذا الطلب وحفظه في المبيعات المؤكدة"
                    : order.status === "cancelled"
                      ? "تم إلغاء هذا الطلب"
                      : "عرض فقط — بانتظار التأكيد"}
                </span>
              )}
            </footer>
          </article>
        );
      })}
    </div>

    {hasMoreOrders && (
      <div className="table-load-more">
        <button
          type="button"
          className="secondary small-button"
          onClick={() => setVisibleCount((count) => count + ORDERS_PAGE_SIZE)}
        >
          عرض المزيد من الطلبات ({pagedOrders.length} من {visibleOrders.length})
        </button>
      </div>
    )}

    {cancelOrder && <ConfirmDialog
      title="إلغاء الطلب"
      message={`هل أنت متأكد من إلغاء الطلب رقم #${cancelOrder.reference}؟ لن تتمكن من تأكيده بعد الإلغاء.`}
      confirmLabel="تأكيد الإلغاء"
      pendingLabel="جارٍ الإلغاء…"
      pending={status.isPending}
      error={status.isError ? friendlyError(status.error, "تعذر إلغاء الطلب.") : undefined}
      onConfirm={() => status.mutate({ id: cancelOrder._id, value: "cancelled", expectedUpdatedAt: cancelOrder.updatedAt })}
      onCancel={() => { status.reset(); setCancelOrder(null); }}
    />}
  </>;
}
