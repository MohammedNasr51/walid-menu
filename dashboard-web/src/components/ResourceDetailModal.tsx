import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import {
  LuCakeSlice as CakeSlice,
  LuExternalLink as ExternalLink,
  LuLayers as Layers3,
  LuMapPin as MapPin,
  LuPencil as Edit3,
  LuSparkles as Sparkles,
  LuX as X,
} from "react-icons/lu";
import type { ResourceItem, ResourceType } from "../types";

type Props = {
  type: ResourceType;
  item: ResourceItem;
  categoryLabel?: string;
  parentCategoryLabel?: string;
  canEdit?: boolean;
  onEdit?: () => void;
  onClose: () => void;
};

const TYPE_LABELS: Record<ResourceType, string> = {
  products: "تفاصيل المنتج",
  categories: "تفاصيل القسم",
  locations: "تفاصيل الفرع",
};

export function ResourceDetailModal({
  type,
  item,
  categoryLabel,
  parentCategoryLabel,
  canEdit,
  onEdit,
  onClose,
}: Props) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [item._id, item.image]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const titleAr = item.name?.ar || item.label?.ar || "—";
  const titleEn = item.name?.en || item.label?.en || "";
  const descAr = item.description?.ar || item.address?.ar || "";
  const descEn = item.description?.en || item.address?.en || "";
  const isActive = type === "products" ? item.available !== false : item.visible !== false;
  const sizes = item.variantGroups?.flatMap((g) => g.choices || []) || [];
  const extras = item.extraGroups?.flatMap((g) => g.choices || []) || [];
  const hasDiscount = Boolean(item.discount && item.discount.type !== "none" && item.discount.value > 0);

  const modalNode = (
    <div className="overlay" dir="rtl" onMouseDown={onClose}>
      <div
        className="dialog detail-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="resource-detail-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button type="button" className="dialog-x" onClick={onClose} aria-label="إغلاق">
          <X aria-hidden="true" />
        </button>

        <div className="detail-head">
          <span className="detail-eyebrow">
            {type === "products" ? <CakeSlice aria-hidden="true" /> : type === "locations" ? <MapPin aria-hidden="true" /> : <Layers3 aria-hidden="true" />}
            {TYPE_LABELS[type]}
          </span>
          <h2 id="resource-detail-title">{titleAr}</h2>
          {titleEn && <p className="detail-en-name" dir="ltr">{titleEn}</p>}
          <div className="detail-badges">
            <span className={`tag-pill ${isActive ? "tone-emerald" : "tone-slate"}`}>
              {isActive ? (type === "products" ? "متوفر" : "ظاهر") : (type === "products" ? "غير متوفر" : "مخفي")}
            </span>
            {type === "products" && item.featured && (
              <span className="tag-pill tone-amber"><Sparkles aria-hidden="true" /> منتج مميز</span>
            )}
            {type === "products" && categoryLabel && (
              <span className="tag-pill tone-sky">{categoryLabel}</span>
            )}
            {type === "categories" && parentCategoryLabel && (
              <span className="tag-pill tone-indigo">قسم فرعي من: {parentCategoryLabel}</span>
            )}
            <span className="tag-pill tone-slate">
              الترتيب: {Math.max(1, item.sortOrder ?? 1)}
            </span>
          </div>
        </div>

        {type === "products" && item.image && !imgFailed && (
          <div className="detail-media">
            <img src={item.image} alt={titleAr} width={520} height={220} loading="lazy" onError={() => setImgFailed(true)} />
          </div>
        )}

        {type === "products" && (
          <div className="detail-grid">
            <div className="detail-metric">
              <small>السعر الحالي</small>
              <strong>{Number(item.basePrice ?? 0).toFixed(2)} ج.م</strong>
              <span>{item.salesUnit === "kg" ? "بالكيلو" : "بالقطعة"}</span>
            </div>
            {hasDiscount && (
              <div className="detail-metric">
                <small>الخصم</small>
                <strong>
                  {item.discount?.type === "percentage"
                    ? `${item.discount.value}%`
                    : `${Number(item.discount?.value ?? 0).toFixed(2)} ج.م`}
                </strong>
                {item.oldPrice ? <span>قبل الخصم: {Number(item.oldPrice).toFixed(2)} ج.م</span> : null}
              </div>
            )}
          </div>
        )}

        {type === "locations" && (
          <div className="detail-grid">
            <div className="detail-metric">
              <small>رقم الهاتف</small>
              <strong dir="ltr">{item.phone || "—"}</strong>
            </div>
            {(item.openingHours?.ar || item.openingHours?.en) && (
              <div className="detail-metric">
                <small>مواعيد العمل</small>
                <strong>{item.openingHours?.ar || item.openingHours?.en}</strong>
                {item.openingHours?.ar && item.openingHours?.en && <span dir="ltr">{item.openingHours.en}</span>}
              </div>
            )}
            {item.mapUrl && /^https?:\/\//i.test(item.mapUrl) && (
              <div className="detail-metric">
                <small>خرائط جوجل</small>
                <a href={item.mapUrl} target="_blank" rel="noreferrer noopener" className="detail-link">
                  فتح الموقع <ExternalLink aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        )}

        {(descAr || descEn) && (
          <div className="detail-section">
            <h4>{type === "locations" ? "العنوان" : "الوصف"}</h4>
            {descAr && <p>{descAr}</p>}
            {descEn && <p className="detail-en-desc" dir="ltr">{descEn}</p>}
          </div>
        )}

        {type === "products" && sizes.length > 0 && (
          <div className="detail-section">
            <h4>الأحجام والخيارات ({sizes.length})</h4>
            <div className="detail-option-list">
              {sizes.map((choice, idx) => (
                <div key={idx} className="detail-option-row">
                  <span>
                    <b>{choice.name?.ar || "—"}</b>
                    {choice.name?.en && <small dir="ltr">{choice.name.en}</small>}
                  </span>
                  <em>{choice.priceDelta > 0 ? `+${choice.priceDelta} ج.م` : "ضمن السعر"}</em>
                </div>
              ))}
            </div>
          </div>
        )}

        {type === "products" && extras.length > 0 && (
          <div className="detail-section">
            <h4>الإضافات ({extras.length})</h4>
            <div className="detail-option-list">
              {extras.map((choice, idx) => (
                <div key={idx} className="detail-option-row">
                  <span>
                    <b>{choice.name?.ar || "—"}</b>
                    {choice.name?.en && <small dir="ltr">{choice.name.en}</small>}
                  </span>
                  <em>{choice.priceDelta > 0 ? `+${choice.priceDelta} ج.م` : "مجانية"}</em>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="detail-foot">
          <button type="button" className="secondary" onClick={onClose}>إغلاق</button>
          {canEdit && onEdit && (
            <button type="button" className="primary" onClick={onEdit}>
              <Edit3 aria-hidden="true" /> تعديل
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalNode, document.body) : modalNode;
}
