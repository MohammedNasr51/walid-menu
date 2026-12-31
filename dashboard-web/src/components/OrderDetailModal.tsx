import { useEffect } from "react";
import { createPortal } from "react-dom";
import { FaWhatsapp } from "react-icons/fa6";
import {
  LuCheck as Check,
  LuCircleCheck as CheckCircle2,
  LuCircleX as XCircle,
  LuClock as Clock,
  LuMapPin as MapPin,
  LuMessageSquareText as NoteIcon,
  LuPhone as Phone,
  LuStore as Store,
  LuTag as Tag,
  LuTruck as Truck,
  LuUser as UserIcon,
  LuX as X,
} from "react-icons/lu";

export type OrderLocalized = { ar: string; en: string };
export type DashboardOrderItem = {
  name?: OrderLocalized;
  productName?: OrderLocalized;
  quantity: number;
  salesUnit?: "piece" | "kg";
  unit?: "piece" | "kg";
  note?: string;
  regularLineTotal?: number;
  discountAmount?: number;
  lineTotal: number;
  offerTitle?: OrderLocalized;
  choices?: Array<{ groupName: OrderLocalized; choiceName: OrderLocalized; priceDelta: number; quantity?: number }>;
};

export type DashboardOrderCustomer = {
  orderType?: "delivery" | "pickup";
  name?: string;
  phone?: string;
  address?: string;
};

export type DashboardOrder = {
  _id: string;
  reference: string;
  createdAt: string;
  updatedAt?: string | null;
  status: "whatsapp_opened" | "confirmed" | "cancelled";
  total: number;
  deliveryFee?: number;
  orderNote?: string;
  customer?: DashboardOrderCustomer;
  items: DashboardOrderItem[];
};

const STATUS_META: Record<DashboardOrder["status"], { label: string; tone: "amber" | "emerald" | "rose"; Icon: typeof Clock }> = {
  whatsapp_opened: { label: "بانتظار التأكيد", tone: "amber", Icon: Clock },
  confirmed: { label: "تم تأكيده", tone: "emerald", Icon: CheckCircle2 },
  cancelled: { label: "ملغي", tone: "rose", Icon: XCircle },
};

function buildOrderWhatsappUrl(rawPhone: string): string {
  let digits = rawPhone.replace(/[^\d]/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (/^01[0125]\d{8}$/.test(digits)) digits = `2${digits}`;
  return digits ? `https://wa.me/${digits}` : "#";
}

type Props = {
  order: DashboardOrder;
  canEdit: boolean;
  pending: boolean;
  onConfirmOrder: (order: DashboardOrder) => void;
  onRequestCancel: (order: DashboardOrder) => void;
  onClose: () => void;
};

export function OrderDetailModal({
  order,
  canEdit,
  pending,
  onConfirmOrder,
  onRequestCancel,
  onClose,
}: Props) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const meta = STATUS_META[order.status] || STATUS_META.whatsapp_opened;
  const StatusIcon = meta.Icon;
  const customer = order.customer;
  const isPickup = customer?.orderType === "pickup";
  const customerName = customer?.name?.trim() || "";
  const customerPhone = customer?.phone?.trim() || "";
  const customerAddress = customer?.address?.trim() || "";
  const deliveryFee = typeof order.deliveryFee === "number" && order.deliveryFee > 0 ? order.deliveryFee : 0;
  const itemsSubtotal = Math.max(0, Math.round((order.total - deliveryFee + Number.EPSILON) * 100) / 100);

  const modalNode = (
    <div
      className="overlay order-detail-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="order-detail-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-detail-title"
        dir="rtl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="order-detail-head">
          <div className="audit-actor">
            <span className={`audit-action-icon tone-${meta.tone}`} aria-hidden="true">
              <StatusIcon />
            </span>
            <div>
              <h2 id="order-detail-title">
                طلب <span dir="ltr" className="tabular-nums">#{order.reference}</span>
              </h2>
              <small>
                {new Date(order.createdAt).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" })}
                {" · "}
                {order.items.length} {order.items.length === 1 ? "صنف" : "أصناف"}
              </small>
            </div>
          </div>
          <div className="order-detail-head-actions">
            <span className={`tag-pill tone-${meta.tone}`}>
              <StatusIcon aria-hidden="true" />
              {meta.label}
            </span>
            <button
              type="button"
              className="order-detail-close"
              onClick={onClose}
              aria-label="إغلاق تفاصيل الطلب"
            >
              <X aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="order-detail-body">
          {/* Customer verification card */}
          <section className="order-customer-card" aria-label="بيانات العميل">
            <div className="order-customer-head">
              <strong>بيانات العميل والتحقق</strong>
              <span className={`tag-pill ${isPickup ? "tone-indigo" : "tone-teal"}`}>
                {isPickup ? <Store aria-hidden="true" /> : <Truck aria-hidden="true" />}
                {isPickup ? "استلام من الفرع" : "توصيل للمنزل"}
              </span>
            </div>

            <div className="order-customer-grid">
              <div className="order-customer-field">
                <span className="order-customer-label">
                  <UserIcon aria-hidden="true" />
                  الاسم
                </span>
                <strong>{customerName || "غير مسجل"}</strong>
              </div>

              <div className="order-customer-field">
                <span className="order-customer-label">
                  <Phone aria-hidden="true" />
                  رقم الهاتف
                </span>
                {customerPhone ? (
                  <div className="order-phone-actions">
                    <strong dir="ltr" className="tabular-nums">{customerPhone}</strong>
                    <a
                      className="order-contact-pill whatsapp"
                      href={buildOrderWhatsappUrl(customerPhone)}
                      target="_blank"
                      rel="noreferrer noopener"
                      title="مراسلة العميل عبر واتساب"
                    >
                      <FaWhatsapp aria-hidden="true" />
                      <span>واتساب</span>
                    </a>
                    <a
                      className="order-contact-pill call"
                      href={`tel:${customerPhone.replace(/\s+/g, "")}`}
                      title="اتصال بالعميل"
                    >
                      <Phone aria-hidden="true" />
                      <span>اتصال</span>
                    </a>
                  </div>
                ) : (
                  <strong>غير مسجل</strong>
                )}
              </div>

              {!isPickup && (
                <div className="order-customer-field is-full">
                  <span className="order-customer-label">
                    <MapPin aria-hidden="true" />
                    عنوان التوصيل
                  </span>
                  <strong>{customerAddress || "غير مسجل"}</strong>
                </div>
              )}
            </div>
          </section>

          {/* Full items list */}
          <section className="order-detail-items-section" aria-label="الأصناف المطلوبة">
            <h3 className="order-detail-section-title">
              تفاصيل الأصناف ({order.items.length})
            </h3>
            <div className="order-items-list">
              {order.items.map((item, index) => {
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
                      <strong className="tabular-nums">{item.lineTotal.toLocaleString("ar-EG")} ج.م</strong>
                    </div>
                  </div>
                );
              })}
            </div>

            {order.orderNote && (
              <div className="order-item-note order-general-note">
                <NoteIcon aria-hidden="true" />
                <span>ملاحظة عامة على الطلب: {order.orderNote}</span>
              </div>
            )}
          </section>

          {/* Financial summary */}
          <section className="order-totals-summary" aria-label="ملخص الحساب">
            {deliveryFee > 0 && (
              <>
                <div className="order-totals-row">
                  <span>إجمالي الأصناف</span>
                  <strong className="tabular-nums">{itemsSubtotal.toLocaleString("ar-EG")} ج.م</strong>
                </div>
                <div className="order-totals-row">
                  <span>رسوم التوصيل</span>
                  <strong className="tabular-nums">{deliveryFee.toLocaleString("ar-EG")} ج.م</strong>
                </div>
              </>
            )}
            <div className="order-totals-row is-grand">
              <span>الإجمالي النهائي</span>
              <strong className="tabular-nums">{order.total.toLocaleString("ar-EG")} ج.م</strong>
            </div>
          </section>
        </div>

        <footer className="order-detail-foot">
          {order.status === "whatsapp_opened" && canEdit ? (
            <div className="order-ticket-actions">
              <button
                type="button"
                className="primary"
                disabled={pending}
                onClick={() => onConfirmOrder(order)}
              >
                <Check aria-hidden="true" /> تأكيد الاستلام
              </button>
              <button
                type="button"
                className="order-cancel-btn"
                disabled={pending}
                onClick={() => onRequestCancel(order)}
              >
                <X aria-hidden="true" /> إلغاء الطلب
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
          <button type="button" className="secondary" onClick={onClose}>
            إغلاق
          </button>
        </footer>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalNode, document.body) : modalNode;
}
