import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LuArrowUpDown as ArrowUpDown,
  LuCheck as Check,
  LuCircleCheck as CheckCircle2,
  LuCircleX as XCircle,
  LuClock as Clock,
  LuEye as Eye,
  LuMapPin as MapPin,
  LuPhone as Phone,
  LuRefreshCw as RefreshCw,
  LuRotateCcw as RotateCcw,
  LuSearch as Search,
  LuShoppingBag as ShoppingBag,
  LuStore as Store,
  LuTruck as Truck,
  LuWallet as Wallet,
  LuX as X,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError, isConflictError } from "../api/errors";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { ExportReportMenu } from "../components/ExportReportMenu";
import { OrderDetailModal, type DashboardOrder } from "../components/OrderDetailModal";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { PeriodFilter } from "../components/PeriodFilter";
import { RefreshButton } from "../components/RefreshButton";
import { TablePagination } from "../components/TablePagination";
import { formatRangeSummary, getTodayRange, type DateRangeValue } from "../dateRange";
import { canEditSection } from "../permissions";
import type { User } from "../types";

type StatusFilter = "all" | DashboardOrder["status"];
type OrderSort = "newest" | "oldest" | "total-desc" | "total-asc";

const STATUS_META: Record<DashboardOrder["status"], { label: string; shortLabel: string; tone: "amber" | "emerald" | "rose"; Icon: typeof Clock }> = {
  whatsapp_opened: { label: "فُتح واتساب · بانتظار التأكيد", shortLabel: "بانتظار التأكيد", tone: "amber", Icon: Clock },
  confirmed: { label: "تم تأكيده", shortLabel: "مؤكد", tone: "emerald", Icon: CheckCircle2 },
  cancelled: { label: "ملغي", shortLabel: "ملغي", tone: "rose", Icon: XCircle },
};

const ORDERS_PER_PAGE = 15;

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
  const initialPeriod = getTodayRange();
  const [period, setPeriod] = useState<DateRangeValue>({
    preset: "today",
    from: initialPeriod.from,
    to: initialPeriod.to,
  });
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [cancelOrder, setCancelOrder] = useState<DashboardOrder | null>(null);
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<OrderSort>("newest");
  const [currentPage, setCurrentPage] = useState(1);
  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, deferredSearch, sortBy, period.from, period.to]);

  const query = useQuery<DashboardOrder[]>({
    queryKey: period.from || period.to ? ["orders", period.from, period.to] : ["orders"],
    queryFn: () => {
      const params = new URLSearchParams();
      if (period.from) params.set("from", period.from);
      if (period.to) params.set("to", period.to);
      const qs = params.toString();
      return apiRequest(`/dashboard/orders${qs ? `?${qs}` : ""}`);
    },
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

  const selectedOrder = useMemo(
    () => (selectedOrderId ? allOrders.find((o) => o._id === selectedOrderId) ?? null : null),
    [allOrders, selectedOrderId],
  );

  // When navigated from a notification click, jump to the order's page, highlight it, and open its full detail modal
  useEffect(() => {
    if (!focusOrderId || !query.data) return;
    const targetIdx = allOrders.findIndex((o) => o._id === focusOrderId);
    if (targetIdx === -1) {
      if (period.from || period.to) {
        setPeriod({ preset: "all", from: "", to: "" });
        return;
      }
      onFocusOrderHandled?.();
      return;
    }
    setStatusFilter("all");
    setSearch("");
    setSortBy("newest");
    setCurrentPage(Math.floor(targetIdx / ORDERS_PER_PAGE) + 1);
    setHighlightedOrderId(focusOrderId);
    setSelectedOrderId(focusOrderId);
    onFocusOrderHandled?.();
  }, [focusOrderId, query.data, allOrders, period.from, period.to, onFocusOrderHandled]);

  // Smoothly scroll to the highlighted row in the table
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
        order.customer?.name,
        order.customer?.phone,
        order.customer?.address,
        order.orderNote,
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

  const totalPages = Math.max(1, Math.ceil(visibleOrders.length / ORDERS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedOrders = useMemo(
    () => visibleOrders.slice((safePage - 1) * ORDERS_PER_PAGE, safePage * ORDERS_PER_PAGE),
    [visibleOrders, safePage],
  );

  const hasActiveFilters = statusFilter !== "all" || Boolean(search.trim()) || sortBy !== "newest";
  const resetFilters = () => {
    setStatusFilter("all");
    setSearch("");
    setSortBy("newest");
    setCurrentPage(1);
  };

  return <>
    <PageTitle
      eyebrow="إدارة الطلبات"
      title="طلبات واتساب"
      action={
        <div className="page-title-actions">
          <ExportReportMenu
            disabled={!query.data}
            getReport={() => ({
              fileName: "تقرير-الطلبات",
              title: "تقرير طلبات واتساب",
              subtitle: "سجل الطلبات المسجلة وحالات التأكيد والإلغاء",
              periodLabel: formatRangeSummary(period.from, period.to, "كل الطلبات"),
              kpis: [
                { label: "أرباح الطلبات المؤكدة", value: `${counts.confirmedTotal.toLocaleString("ar-EG")} ج.م`, note: `من ${counts.confirmed} طلب مؤكد`, tone: "emerald" },
                { label: "إجمالي الطلبات", value: counts.total.toLocaleString("ar-EG"), tone: "indigo" },
                { label: "بانتظار التأكيد", value: counts.pending.toLocaleString("ar-EG"), tone: "amber" },
                { label: "طلبات مؤكدة", value: counts.confirmed.toLocaleString("ar-EG"), tone: "teal" },
                { label: "طلبات ملغاة", value: counts.cancelled.toLocaleString("ar-EG"), tone: "rose" },
              ],
              tables: [
                {
                  title: "قائمة الطلبات",
                  columns: [
                    { header: "رقم الطلب", align: "center" },
                    { header: "التاريخ والوقت" },
                    { header: "العميل" },
                    { header: "الهاتف", align: "center" },
                    { header: "النوع والعنوان" },
                    { header: "الأصناف" },
                    { header: "الإجمالي (ج.م)", align: "center" },
                    { header: "الحالة", align: "center" },
                  ],
                  rows: visibleOrders.map((order) => [
                    `#${order.reference}`,
                    new Date(order.createdAt).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" }),
                    order.customer?.name || "—",
                    order.customer?.phone || "—",
                    order.customer?.orderType === "pickup"
                      ? "استلام من الفرع"
                      : (order.customer?.address ? `توصيل · ${order.customer.address}` : "توصيل"),
                    order.items
                      .map((item) => {
                        const title = item.offerTitle?.ar || item.name?.ar || item.productName?.ar || "صنف";
                        const unit = item.salesUnit === "kg" ? `${item.quantity} كجم` : `×${item.quantity}`;
                        return `${title} (${unit})`;
                      })
                      .join(" ، "),
                    order.total,
                    STATUS_META[order.status]?.shortLabel ?? order.status,
                  ]),
                  emptyText: "لا توجد طلبات مطابقة في هذه الفترة.",
                },
              ],
            })}
          />
          <RefreshButton
            isFetching={query.isFetching}
            label="تحديث الطلبات"
            onRefresh={() => {
              status.reset();
              void query.refetch();
            }}
          />
        </div>
      }
    />
    <p className="orders-explain">
      يُسجَّل الطلب عند ضغط العميل زر واتساب. اضغط على أي طلب لعرض بيانات العميل والأصناف كاملة وتأكيد الطلب بعد مراجعة المحادثة.
    </p>

    <PeriodFilter value={period} onChange={setPeriod} allowAll allLabel="كل الطلبات" />

    {query.data && (
      <div className="stats orders-kpi-grid">
        <article className="stat">
          <div className="stat-icon tone-emerald"><Wallet /></div>
          <span>أرباح الطلبات المؤكدة</span>
          <strong className="tabular-nums">{counts.confirmedTotal.toLocaleString("ar-EG")} ج.م</strong>
          <small>من {counts.confirmed.toLocaleString("ar-EG")} طلب مؤكد</small>
        </article>
        <article className="stat">
          <div className="stat-icon tone-indigo"><ShoppingBag /></div>
          <span>إجمالي الطلبات</span>
          <strong className="tabular-nums">{counts.total.toLocaleString("ar-EG")}</strong>
          <small>جميع الطلبات المسجلة</small>
        </article>
        <article className="stat">
          <div className="stat-icon tone-amber"><Clock /></div>
          <span>بانتظار التأكيد</span>
          <strong className="tabular-nums">{counts.pending.toLocaleString("ar-EG")}</strong>
          <small>تحتاج مراجعة محادثة واتساب</small>
        </article>
        <article className="stat">
          <div className="stat-icon tone-emerald"><CheckCircle2 /></div>
          <span>الطلبات المؤكدة</span>
          <strong className="tabular-nums">{counts.confirmed.toLocaleString("ar-EG")}</strong>
          <small>طلبات تم تأكيدها</small>
        </article>
        <article className="stat">
          <div className="stat-icon tone-rose"><XCircle /></div>
          <span>الطلبات الملغية</span>
          <strong className="tabular-nums">{counts.cancelled.toLocaleString("ar-EG")}</strong>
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
            placeholder="ابحث برقم الطلب أو اسم العميل أو رقم الهاتف أو الصنف…"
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

    {query.isLoading && <Skeleton variant="table" />}
    {query.isError && (
      <div className="page-error">
        تعذر تحميل الطلبات. <button type="button" onClick={() => query.refetch()}>إعادة المحاولة</button>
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
    {query.data && allOrders.length === 0 && (
      <EmptyState
        icon={ShoppingBag}
        tone="indigo"
        title="لا توجد طلبات في هذه الفترة"
        description="ستظهر هنا تلقائيًا أي طلبات يرسلها العملاء عبر واتساب خلال الفترة المحددة."
      />
    )}
    {query.data && allOrders.length > 0 && visibleOrders.length === 0 && (
      <EmptyState
        icon={Search}
        tone="amber"
        title="لا توجد طلبات مطابقة للتصفية الحالية"
        description="جرّب تغيير حالة الطلب أو مسح كلمة البحث لعرض جميع الطلبات."
        action={
          <button type="button" className="secondary small-button" onClick={resetFilters}>
            <RotateCcw aria-hidden="true" /> عرض كل الطلبات
          </button>
        }
      />
    )}

    {pagedOrders.length > 0 && (
      <div className="orders-table-wrap">
        <table className="orders-table">
          <thead>
            <tr>
              <th scope="col">الطلب</th>
              <th scope="col">العميل والتوصيل</th>
              <th scope="col">الأصناف</th>
              <th scope="col">الإجمالي</th>
              <th scope="col">الحالة</th>
              <th scope="col">الإجراءات</th>
            </tr>
          </thead>
          <tbody>
            {pagedOrders.map((order) => {
              const meta = STATUS_META[order.status] || STATUS_META.whatsapp_opened;
              const StatusIcon = meta.Icon;
              const firstItem = order.items[0];
              const firstItemName = firstItem?.name?.ar || firstItem?.productName?.ar || "صنف";
              const extraCount = Math.max(0, order.items.length - 1);
              const isPickup = order.customer?.orderType === "pickup";
              const customerName = order.customer?.name?.trim() || "عميل";
              const customerPhone = order.customer?.phone?.trim() || "";
              const customerAddress = order.customer?.address?.trim() || "";

              return (
                <tr
                  key={order._id}
                  data-order-id={order._id}
                  className={`orders-row${highlightedOrderId === order._id ? " is-highlighted" : ""}`}
                  onClick={() => setSelectedOrderId(order._id)}
                >
                  <td className="orders-cell-ref" data-label="الطلب">
                    <button
                      type="button"
                      className="orders-ref-btn"
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedOrderId(order._id);
                      }}
                    >
                      <strong dir="ltr" className="tabular-nums">#{order.reference}</strong>
                    </button>
                    <small>
                      {new Date(order.createdAt).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" })}
                    </small>
                  </td>

                  <td className="orders-cell-customer" data-label="العميل">
                    <div className="orders-customer-main">
                      <b>{customerName}</b>
                      <span className={`orders-type-chip ${isPickup ? "is-pickup" : "is-delivery"}`}>
                        {isPickup ? <Store aria-hidden="true" /> : <Truck aria-hidden="true" />}
                        {isPickup ? "فرع" : "توصيل"}
                      </span>
                    </div>
                    {customerPhone && (
                      <small className="orders-customer-sub" dir="ltr">
                        <Phone aria-hidden="true" />
                        <span className="tabular-nums">{customerPhone}</span>
                      </small>
                    )}
                    {!isPickup && customerAddress && (
                      <small className="orders-customer-address" title={customerAddress}>
                        <MapPin aria-hidden="true" />
                        <span>{customerAddress}</span>
                      </small>
                    )}
                  </td>

                  <td className="orders-cell-items" data-label="الأصناف">
                    <div className="orders-items-preview">
                      <span>{firstItemName}</span>
                      {extraCount > 0 && (
                        <em className="orders-extra-count">+{extraCount}</em>
                      )}
                    </div>
                    <small>
                      {order.items.length} {order.items.length === 1 ? "صنف" : "أصناف"}
                    </small>
                  </td>

                  <td className="orders-cell-total" data-label="الإجمالي">
                    <strong className="tabular-nums">{order.total.toLocaleString("ar-EG")} ج.م</strong>
                    {typeof order.deliveryFee === "number" && order.deliveryFee > 0 && (
                      <small>شامل توصيل {order.deliveryFee.toLocaleString("ar-EG")}</small>
                    )}
                  </td>

                  <td className="orders-cell-status" data-label="الحالة">
                    <span className={`tag-pill tone-${meta.tone}`}>
                      <StatusIcon aria-hidden="true" />
                      {meta.shortLabel}
                    </span>
                  </td>

                  <td className="orders-cell-actions" data-label="الإجراءات" onClick={(e) => e.stopPropagation()}>
                    <div className="orders-row-actions">
                      <button
                        type="button"
                        className="orders-action-btn view"
                        onClick={() => setSelectedOrderId(order._id)}
                        aria-label={`عرض تفاصيل الطلب #${order.reference}`}
                        title="عرض كل التفاصيل"
                      >
                        <Eye aria-hidden="true" />
                        <span>عرض</span>
                      </button>
                      {order.status === "whatsapp_opened" && canEdit && (
                        <>
                          <button
                            type="button"
                            className="orders-action-btn confirm"
                            disabled={status.isPending}
                            onClick={() => status.mutate({ id: order._id, value: "confirmed", expectedUpdatedAt: order.updatedAt })}
                            aria-label={`تأكيد الطلب #${order.reference}`}
                            title="تأكيد الاستلام"
                          >
                            <Check aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="orders-action-btn cancel"
                            disabled={status.isPending}
                            onClick={() => { status.reset(); setCancelOrder(order); }}
                            aria-label={`إلغاء الطلب #${order.reference}`}
                            title="إلغاء الطلب"
                          >
                            <X aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    )}

    <TablePagination
      currentPage={safePage}
      totalPages={totalPages}
      totalItems={visibleOrders.length}
      itemLabel="طلب"
      disabled={query.isFetching}
      onPageChange={(nextPage) => {
        setCurrentPage(nextPage);
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }}
    />

    {selectedOrder && (
      <OrderDetailModal
        order={selectedOrder}
        canEdit={canEdit}
        pending={status.isPending}
        onConfirmOrder={(order) =>
          status.mutate({ id: order._id, value: "confirmed", expectedUpdatedAt: order.updatedAt })
        }
        onRequestCancel={(order) => {
          status.reset();
          setCancelOrder(order);
        }}
        onClose={() => setSelectedOrderId(null)}
      />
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
