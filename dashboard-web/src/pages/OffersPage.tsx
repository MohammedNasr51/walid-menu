import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LuArrowDown as ArrowDown,
  LuArrowUp as ArrowUp,
  LuCheck as Check,
  LuCircleAlert as AlertCircle,
  LuPencil as Edit3,
  LuEye as Eye,
  LuPlus as Plus,
  LuShoppingBag as ShoppingBag,
  LuTrash2 as Trash2,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError, isConflictError } from "../api/errors";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ImageUploadField } from "../components/ImageUploadField";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { canEditSection } from "../permissions";
import type { DashboardOffer, OfferChoiceSelection, ResourceItem, User } from "../types";

type DraftOfferItem = {
  productId: string;
  quantity: string;
  choices: OfferChoiceSelection[];
  note: string;
};

type OfferMode = "bundle" | "standalone";

const OFFERS_CATEGORY_RE = /(?:^|\s)(?:ال)?عروض(?:\s|$)|(?:^|\s)offers?(?:\s|$)/i;

function isOffersCategory(cat: ResourceItem): boolean {
  const ar = (cat.name?.ar || "").trim();
  const en = (cat.name?.en || "").trim();
  return OFFERS_CATEGORY_RE.test(ar) || OFFERS_CATEGORY_RE.test(en);
}

const STATUS_LABELS: Record<DashboardOffer["status"], string> = {
  active: "نشط الآن",
  scheduled: "مجدول",
  expired: "منتهي",
  disabled: "معطّل",
  unavailable_items: "يحتوي أصنافًا غير متاحة",
};

const STATUS_CLASS: Record<DashboardOffer["status"], string> = {
  active: "badge-active",
  scheduled: "badge-role",
  expired: "badge-legacy",
  disabled: "badge-disabled",
  unavailable_items: "badge-warn",
};

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function defaultChoicesForProduct(product?: ResourceItem): OfferChoiceSelection[] {
  if (!product) return [];
  const groups = [...(product.variantGroups ?? []), ...(product.extraGroups ?? [])];
  return groups.flatMap((group, groupIndex) =>
    group.required && group.choices.length > 0 ? [{ groupIndex, choiceIndexes: [0] }] : [],
  );
}

export function OffersPage({ user }: { user?: User }) {
  const queryClient = useQueryClient();
  const canEdit = user ? canEditSection(user, "offers") : true;

  const offersQuery = useQuery<{ offers: DashboardOffer[] }>({
    queryKey: ["offers"],
    queryFn: () => apiRequest("/dashboard/offers"),
  });

  const productsQuery = useQuery<ResourceItem[]>({
    queryKey: ["products"],
    queryFn: () => apiRequest("/dashboard/products"),
  });

  const categoriesQuery = useQuery<ResourceItem[]>({
    queryKey: ["categories"],
    queryFn: () => apiRequest("/dashboard/categories"),
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingUpdatedAt, setEditingUpdatedAt] = useState<string | null>(null);
  const [uploadResetKey, setUploadResetKey] = useState(0);
  const [conflictOfferId, setConflictOfferId] = useState<string | null>(null);
  const [offerMode, setOfferMode] = useState<OfferMode>("bundle");
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [descAr, setDescAr] = useState("");
  const [descEn, setDescEn] = useState("");
  const [badgeAr, setBadgeAr] = useState("");
  const [badgeEn, setBadgeEn] = useState("");
  const [image, setImage] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [discountType, setDiscountType] = useState<"none" | "percentage" | "fixed">("none");
  const [discountValue, setDiscountValue] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validTo, setValidTo] = useState("");
  const [originalValidFrom, setOriginalValidFrom] = useState("");
  const [originalValidTo, setOriginalValidTo] = useState("");
  const [active, setActive] = useState(true);
  const [items, setItems] = useState<DraftOfferItem[]>([]);
  const [formError, setFormError] = useState("");
  const [imageUploading, setImageUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DashboardOffer | null>(null);

  const products = productsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const productsById = useMemo(
    () => new Map(products.map((p) => [p._id, p])),
    [products],
  );

  // Exclude products that belong to an "Offers / العروض" category so other offers don't clutter the product picker
  const offerCategoryIds = useMemo(
    () => new Set(categories.filter(isOffersCategory).map((cat) => cat._id)),
    [categories],
  );
  const selectableProducts = useMemo(
    () => products.filter((p) => !p.categoryId || !offerCategoryIds.has(p.categoryId)),
    [products, offerCategoryIds],
  );
  const categoryNameById = useMemo(
    () => new Map(categories.map((cat) => [cat._id, cat.name?.ar || cat.name?.en || ""])),
    [categories],
  );

  const resetForm = () => {
    setEditingId(null);
    setEditingUpdatedAt(null);
    setConflictOfferId(null);
    setUploadResetKey((k) => k + 1);
    setOfferMode("bundle");
    setTitleAr("");
    setTitleEn("");
    setDescAr("");
    setDescEn("");
    setBadgeAr("");
    setBadgeEn("");
    setImage("");
    setCustomPrice("");
    setOriginalPrice("");
    setDiscountType("none");
    setDiscountValue("");
    setValidFrom("");
    setValidTo("");
    setOriginalValidFrom("");
    setOriginalValidTo("");
    setActive(true);
    setItems([]);
    setFormError("");
  };

  const loadForEdit = (offer: DashboardOffer) => {
    const isStandalone = offer.items.length === 0;
    setEditingId(offer._id);
    setEditingUpdatedAt(offer.updatedAt ?? null);
    setConflictOfferId(null);
    setUploadResetKey((k) => k + 1);
    setOfferMode(isStandalone ? "standalone" : "bundle");
    setTitleAr(offer.title.ar);
    setTitleEn(offer.title.en);
    setDescAr(offer.description.ar);
    setDescEn(offer.description.en);
    setBadgeAr(offer.badge.ar);
    setBadgeEn(offer.badge.en);
    setImage(offer.image);
    setCustomPrice(isStandalone && offer.offerTotal > 0 ? String(offer.customPrice ?? offer.offerTotal) : "");
    setOriginalPrice(isStandalone && offer.originalPrice && offer.originalPrice > (offer.customPrice ?? offer.offerTotal) ? String(offer.originalPrice) : "");
    setDiscountType(offer.discount.type);
    setDiscountValue(offer.discount.type !== "none" && offer.discount.value > 0 ? String(offer.discount.value) : "");
    const localFrom = toLocalDatetimeInput(offer.validFrom);
    const localTo = toLocalDatetimeInput(offer.validTo);
    setValidFrom(localFrom);
    setValidTo(localTo);
    setOriginalValidFrom(localFrom);
    setOriginalValidTo(localTo);
    setActive(offer.active);
    setItems(
      offer.items.map((item) => ({
        productId: item.productId,
        quantity: String(item.quantity),
        choices: item.choices,
        note: item.note,
      })),
    );
    setFormError("");
  };

  const saveOffer = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      editingId
        ? apiRequest<{ offer: DashboardOffer }>(`/dashboard/offers/${editingId}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : apiRequest<{ offer: DashboardOffer }>("/dashboard/offers", {
            method: "POST",
            body: JSON.stringify(payload),
          }),
    onSuccess: () => {
      const wasEditing = Boolean(editingId);
      queryClient.invalidateQueries({ queryKey: ["offers"] });
      resetForm();
      toast.success(wasEditing ? "تم تحديث العرض بنجاح" : "تم إنشاء العرض بنجاح");
    },
    onError: (err) => {
      const msg = friendlyError(err, "تعذر حفظ العرض. يرجى مراجعة البيانات والمحاولة مرة أخرى.");
      if (isConflictError(err)) {
        setConflictOfferId(editingId);
        queryClient.invalidateQueries({ queryKey: ["offers"] });
      }
      setFormError(msg);
      toast.error(msg);
    },
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, nextActive, expectedUpdatedAt }: { id: string; nextActive: boolean; expectedUpdatedAt?: string | null }) =>
      apiRequest(`/dashboard/offers/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          active: nextActive,
          ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
        }),
      }),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["offers"] });
      toast.success(vars.nextActive ? "تم تفعيل العرض" : "تم إيقاف العرض");
    },
    onError: (err) => {
      if (isConflictError(err)) {
        queryClient.invalidateQueries({ queryKey: ["offers"] });
      }
      toast.error(friendlyError(err, "تعذر تحديث حالة العرض."));
    },
  });

  const reorderOffers = useMutation({
    mutationFn: (orderedIds: string[]) =>
      apiRequest("/dashboard/offers/reorder", {
        method: "PATCH",
        body: JSON.stringify({ orderedIds }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["offers"] });
      toast.success("تم حفظ ترتيب العروض");
    },
    onError: (err) => toast.error(friendlyError(err, "تعذر حفظ ترتيب العروض.")),
  });

  const deleteOffer = useMutation({
    mutationFn: (id: string) => apiRequest(`/dashboard/offers/${id}`, { method: "DELETE" }),
    onSuccess: (_data, deletedId) => {
      setDeleteTarget(null);
      if (editingId === deletedId) resetForm();
      queryClient.invalidateQueries({ queryKey: ["offers"] });
      toast.success("تم حذف العرض بنجاح");
    },
    onError: (err) => toast.error(friendlyError(err, "تعذر حذف العرض.")),
  });

  const addDraftItem = () => {
    const pool = selectableProducts.length > 0 ? selectableProducts : products;
    const first = pool.find((p) => p.available !== false) ?? pool[0];
    if (!first) return;
    setItems((prev) => [
      ...prev,
      {
        productId: first._id,
        quantity: first.salesUnit === "kg" ? "0.5" : "1",
        choices: defaultChoicesForProduct(first),
        note: "",
      },
    ]);
  };

  const updateItemProduct = (index: number, productId: string) => {
    const product = productsById.get(productId);
    setItems((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? {
              productId,
              quantity: product?.salesUnit === "kg" ? "0.5" : "1",
              choices: defaultChoicesForProduct(product),
              note: item.note,
            }
          : item,
      ),
    );
  };

  const toggleChoice = (itemIndex: number, groupIndex: number, choiceIndex: number, type: "single" | "multi") => {
    setItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== itemIndex) return item;
        const other = item.choices.filter((c) => c.groupIndex !== groupIndex);
        const current = item.choices.find((c) => c.groupIndex === groupIndex)?.choiceIndexes ?? [];
        const nextIndexes =
          type === "single"
            ? [choiceIndex]
            : current.includes(choiceIndex)
              ? current.filter((i) => i !== choiceIndex)
              : [...current, choiceIndex];
        return {
          ...item,
          choices: nextIndexes.length > 0 ? [...other, { groupIndex, choiceIndexes: nextIndexes }] : other,
        };
      }),
    );
  };

  // Live preview calculation matching server-side discount pricing
  const preview = useMemo(() => {
    if (offerMode === "standalone") {
      const priceVal = Math.max(0, roundMoney(Number(customPrice) || 0));
      const origVal = Math.max(0, roundMoney(Number(originalPrice) || 0));
      const regularTotal = origVal > priceVal ? origVal : priceVal;
      const discountAmount = roundMoney(Math.max(0, regularTotal - priceVal));
      return { lines: [], regularTotal, discountAmount, offerTotal: priceVal };
    }

    const lines = items.map((item) => {
      const product = productsById.get(item.productId);
      const groups = [...(product?.variantGroups ?? []), ...(product?.extraGroups ?? [])];
      let delta = 0;
      const choiceText: string[] = [];
      for (const sel of item.choices) {
        const group = groups[sel.groupIndex];
        if (!group) continue;
        for (const ci of sel.choiceIndexes) {
          const choice = group.choices[ci];
          if (!choice) continue;
          delta += Number(choice.priceDelta ?? 0);
          choiceText.push(`${group.name.ar || group.name.en}: ${choice.name.ar || choice.name.en}`);
        }
      }
      const numericQty = Math.max(0, Number(item.quantity) || 0);
      const regularLine = roundMoney((Number(product?.basePrice ?? 0) + delta) * numericQty);
      return {
        productName: product?.name?.ar || product?.name?.en || "اختر منتجًا",
        salesUnit: product?.salesUnit === "kg" ? "kg" : "piece",
        quantity: numericQty,
        choiceText,
        note: item.note.trim(),
        regularLine,
      };
    });

    const regularTotal = roundMoney(lines.reduce((sum, l) => sum + l.regularLine, 0));
    const numericDiscount = Math.max(0, Number(discountValue) || 0);
    let discountAmount = 0;
    if (discountType === "percentage") {
      discountAmount = roundMoney(regularTotal * (Math.min(100, numericDiscount) / 100));
    } else if (discountType === "fixed") {
      discountAmount = roundMoney(Math.min(regularTotal, numericDiscount));
    }
    const offerTotal = roundMoney(Math.max(0, regularTotal - discountAmount));
    return { lines, regularTotal, discountAmount, offerTotal };
  }, [offerMode, customPrice, originalPrice, items, productsById, discountType, discountValue]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFormError("");
    if (!titleAr.trim()) {
      setFormError("يرجى إدخال عنوان العرض بالعربية.");
      return;
    }

    const isStandalone = offerMode === "standalone";
    const parsedCustomPrice = Number(customPrice);
    const parsedOriginalPrice = originalPrice.trim() ? Number(originalPrice) : null;

    if (isStandalone) {
      if (!Number.isFinite(parsedCustomPrice) || parsedCustomPrice <= 0) {
        setFormError("يرجى إدخال سعر صحيح للعرض (أكبر من صفر).");
        return;
      }
      if (parsedOriginalPrice !== null && (!Number.isFinite(parsedOriginalPrice) || parsedOriginalPrice <= parsedCustomPrice)) {
        setFormError("السعر قبل الخصم يجب أن يكون أكبر من سعر العرض الحالي (أو اتركه فارغًا).");
        return;
      }
    } else if (items.length === 0) {
      setFormError("أضف منتجًا واحدًا على الأقل داخل العرض، أو اختر «عرض مستقل بسعر خاص».");
      return;
    }

    const cutoffMs = Date.now() - 60_000;
    const checkFromNotPast = !editingId || validFrom !== originalValidFrom;
    const checkToNotPast = !editingId || validTo !== originalValidTo;
    if (validFrom && checkFromNotPast && new Date(validFrom).getTime() < cutoffMs) {
      setFormError("تاريخ بداية العرض لا يمكن أن يكون في الماضي.");
      return;
    }
    if (validTo && checkToNotPast && new Date(validTo).getTime() < cutoffMs) {
      setFormError("تاريخ انتهاء العرض لا يمكن أن يكون في الماضي.");
      return;
    }
    if (validFrom && validTo && new Date(validFrom) > new Date(validTo)) {
      setFormError("تاريخ بداية العرض يجب أن يكون قبل تاريخ الانتهاء أو مساويًا له.");
      return;
    }

    if (!isStandalone) {
      if (discountType === "percentage") {
        const numericDiscount = Number(discountValue);
        if (!Number.isFinite(numericDiscount) || numericDiscount <= 0 || numericDiscount > 100) {
          setFormError("نسبة الخصم يجب أن تكون رقمًا بين 1% و 100%.");
          return;
        }
      } else if (discountType === "fixed") {
        const numericDiscount = Number(discountValue);
        if (!Number.isFinite(numericDiscount) || numericDiscount <= 0) {
          setFormError("قيمة الخصم الثابتة يجب أن تكون رقمًا أكبر من صفر.");
          return;
        }
      }
      for (const item of items) {
        const product = productsById.get(item.productId);
        if (!product) {
          setFormError("يرجى اختيار منتج صالح لكل صنف داخل العرض.");
          return;
        }
        const parsedQty = Number(item.quantity);
        if (!item.quantity.trim() || !Number.isFinite(parsedQty) || parsedQty <= 0) {
          setFormError(`يرجى إدخال كمية صحيحة للمنتج «${product.name?.ar || product.name?.en || ""}».`);
          return;
        }
        const groups = [...(product.variantGroups ?? []), ...(product.extraGroups ?? [])];
        const missingRequired = groups.some((group, idx) => {
          if (!group.required) return false;
          const selected = item.choices.find((c) => c.groupIndex === idx);
          return !selected || selected.choiceIndexes.length === 0;
        });
        if (missingRequired) {
          setFormError(`المنتج «${product.name?.ar || product.name?.en || ""}» يحتاج تحديد خيار إجباري (مثل الحجم) داخل العرض.`);
          return;
        }
      }
    }

    const trimmedImage = image.trim();
    const isValidImage =
      !trimmedImage ||
      trimmedImage.startsWith("/") ||
      /^https?:\/\//i.test(trimmedImage) ||
      /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(trimmedImage);
    if (!isValidImage) {
      setFormError("رابط الصورة يجب أن يبدأ بـ / أو https:// أو http:// أو ارفع صورة (أو اتركه فارغًا).");
      return;
    }
    saveOffer.mutate({
      title: { ar: titleAr.trim(), en: titleEn.trim() },
      description: { ar: descAr.trim(), en: descEn.trim() },
      badge: { ar: badgeAr.trim(), en: badgeEn.trim() },
      image: trimmedImage,
      discount: isStandalone
        ? { type: "none", value: 0 }
        : {
            type: discountType,
            value: discountType === "none" ? 0 : Number(discountValue) || 0,
          },
      customPrice: isStandalone ? roundMoney(parsedCustomPrice) : null,
      originalPrice: isStandalone && parsedOriginalPrice ? roundMoney(parsedOriginalPrice) : null,
      items: isStandalone
        ? []
        : items.map((item) => ({ ...item, quantity: Number(item.quantity) })),
      validFrom: validFrom ? new Date(validFrom).toISOString() : null,
      validTo: validTo ? new Date(validTo).toISOString() : null,
      active,
      ...(editingId && editingUpdatedAt ? { expectedUpdatedAt: editingUpdatedAt } : {}),
    });
  };

  const moveOffer = (index: number, direction: -1 | 1) => {
    const list = offersQuery.data?.offers ?? [];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    const ids = list.map((o) => o._id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorderOffers.mutate(ids);
  };

  return <>
    <PageTitle eyebrow="العروض الترويجية" title="إدارة العروض المتحركة" />
    <p className="orders-explain">
      أنشئ عروضًا مجدولة تحتوي على أصناف جاهزة للإضافة إلى سلة العميل بضغطة واحدة. تُعرض العروض النشطة فقط على المنيو العام وتُحتسب الخصومات على الخادم.
    </p>

    <div className="offers-editor-grid">
      {canEdit && (
        <form className="order-card offer-form" onSubmit={submit} noValidate>
        <h3>{editingId ? "تعديل العرض" : "إنشاء عرض جديد"}</h3>

        <div className="offer-mode-tabs" role="tablist" aria-label="نوع العرض">
          <button
            type="button"
            role="tab"
            aria-selected={offerMode === "bundle"}
            className={`offer-mode-tab${offerMode === "bundle" ? " active" : ""}`}
            onClick={() => { setFormError(""); setOfferMode("bundle"); }}
          >
            عرض من منتجات المنيو
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={offerMode === "standalone"}
            className={`offer-mode-tab${offerMode === "standalone" ? " active" : ""}`}
            onClick={() => { setFormError(""); setOfferMode("standalone"); }}
          >
            عرض مستقل بسعر خاص
          </button>
        </div>

        <div className="two">
          <label>عنوان العرض (عربي)
            <input value={titleAr} onChange={(e) => setTitleAr(e.target.value)} required maxLength={120} placeholder="مثال: بوكس السعادة" />
          </label>
          <label>عنوان العرض (إنجليزي)
            <input dir="ltr" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} maxLength={120} placeholder="Happiness Box" />
          </label>
        </div>

        <div className="two">
          <label>وصف مختصر (عربي)
            <input value={descAr} onChange={(e) => setDescAr(e.target.value)} maxLength={300} placeholder="نصف كيلو بقلاوة + كنافة بخصم خاص" />
          </label>
          <label>وصف مختصر (إنجليزي)
            <input dir="ltr" value={descEn} onChange={(e) => setDescEn(e.target.value)} maxLength={300} placeholder="0.5 kg Baklava + Kunafa" />
          </label>
        </div>

        <div className="two">
          <label>شارة قصيرة (عربي)
            <input value={badgeAr} onChange={(e) => setBadgeAr(e.target.value)} maxLength={60} placeholder="وفر 15%" />
          </label>
          <label>شارة قصيرة (إنجليزي)
            <input dir="ltr" value={badgeEn} onChange={(e) => setBadgeEn(e.target.value)} maxLength={60} placeholder="Save 15%" />
          </label>
        </div>

        <ImageUploadField
          label="صورة العرض (عالية الدقة)"
          folder="offers"
          value={image}
          onChange={(url) => { setFormError(""); setImage(url); }}
          onUploadingChange={setImageUploading}
          previewShape="wide"
          resetSignal={uploadResetKey}
          hint="ارفع صورة عالية الجودة لبنر العرض (JPG أو PNG أو WebP أو AVIF، بحد أقصى 8 ميجابايت)"
        />

        {offerMode === "standalone" ? (
          <div className="two">
            <label>سعر العرض (ج.م)
              <input
                dir="ltr"
                type="number"
                min="0.01"
                step="0.01"
                required
                placeholder="مثال: 350"
                value={customPrice}
                onChange={(e) => { setFormError(""); setCustomPrice(e.target.value); }}
              />
            </label>
            <label>السعر قبل الخصم (اختياري)
              <input
                dir="ltr"
                type="number"
                min="0"
                step="0.01"
                placeholder="مثال: 420"
                value={originalPrice}
                onChange={(e) => { setFormError(""); setOriginalPrice(e.target.value); }}
              />
            </label>
          </div>
        ) : (
          <div className="two">
            <label>نوع الخصم على العرض
              <select
                value={discountType}
                onChange={(e) => {
                  const next = e.target.value as "none" | "percentage" | "fixed";
                  setDiscountType(next);
                  if (next === "none") setDiscountValue("");
                }}
              >
                <option value="none">بدون خصم إضافي</option>
                <option value="percentage">نسبة مئوية (%)</option>
                <option value="fixed">خصم ثابت (ج.م)</option>
              </select>
            </label>
            <label>قيمة الخصم
              <input
                dir="ltr"
                type="number"
                min="0"
                max={discountType === "percentage" ? "100" : undefined}
                step="0.01"
                disabled={discountType === "none"}
                placeholder={discountType === "percentage" ? "مثال: 15" : discountType === "fixed" ? "مثال: 50" : ""}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
            </label>
          </div>
        )}

        <div className="two">
          <label>يبدأ العرض في (اختياري)
            <input
              dir="ltr"
              type="datetime-local"
              min={!editingId ? toLocalDatetimeInput(new Date().toISOString()) : undefined}
              value={validFrom}
              onChange={(e) => {
                const next = e.target.value;
                setFormError("");
                setValidFrom(next);
                if (next && next !== originalValidFrom) {
                  setActive(true);
                }
              }}
            />
          </label>
          <label>ينتهي العرض في (اختياري)
            <input
              dir="ltr"
              type="datetime-local"
              min={(() => {
                const nowMin = toLocalDatetimeInput(new Date().toISOString());
                if (validFrom && validFrom > nowMin) return validFrom;
                return !editingId ? nowMin : validFrom || undefined;
              })()}
              value={validTo}
              onChange={(e) => {
                const next = e.target.value;
                setFormError("");
                setValidTo(next);
                if (next && next !== originalValidTo) {
                  setActive(true);
                }
              }}
            />
          </label>
        </div>

        <label className="check-field">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          تفعيل العرض للظهور ضمن الجدول المحدد
        </label>
        {(validFrom || validTo) && active && (
          <small className="offer-schedule-hint">
            العرض مفعّل ومجدول تلقائيًا — سيظهر للعملاء فور بدء موعده ويختفي تلقائيًا عند انتهائه.
          </small>
        )}

        {offerMode === "bundle" && (
        <div className="product-options">
          <div className="option-heading">
            <h3>أصناف العرض ({items.length})</h3>
            <button type="button" className="secondary small-button" onClick={addDraftItem} disabled={selectableProducts.length === 0 && products.length === 0}>
              <Plus /> إضافة صنف
            </button>
          </div>

          {items.length === 0 && <small>أضف الأصناف التي ستُضاف تلقائيًا إلى سلة العميل عند الضغط على العرض.</small>}

          {items.map((item, idx) => {
            const product = productsById.get(item.productId);
            const isKg = product?.salesUnit === "kg";
            const groups = [...(product?.variantGroups ?? []), ...(product?.extraGroups ?? [])];
            const optionsPool = selectableProducts.some((p) => p._id === item.productId) || !product
              ? selectableProducts
              : [product, ...selectableProducts];
            return (
              <div key={idx} className="offer-item-row">
                <div className="two">
                  <label>المنتج
                    <select value={item.productId} onChange={(e) => updateItemProduct(idx, e.target.value)}>
                      {optionsPool.map((p) => {
                        const catName = p.categoryId ? categoryNameById.get(p.categoryId) : "";
                        return (
                          <option key={p._id} value={p._id}>
                            {p.name?.ar || p.name?.en}{catName ? ` [${catName}]` : ""} ({p.basePrice} ج.م / {p.salesUnit === "kg" ? "كجم" : "قطعة"})
                          </option>
                        );
                      })}
                    </select>
                  </label>
                  <label>الكمية ({isKg ? "كجم - حتى منزلتين عشريتين" : "قطعة"})
                    <input
                      dir="ltr"
                      type="number"
                      min={isKg ? "0.01" : "1"}
                      step={isKg ? "0.01" : "1"}
                      placeholder={isKg ? "0.5" : "1"}
                      value={item.quantity}
                      onChange={(e) => {
                        const qty = e.target.value;
                        setItems((prev) => prev.map((entry, i) => (i === idx ? { ...entry, quantity: qty } : entry)));
                      }}
                    />
                  </label>
                </div>

                {groups.map((group, groupIndex) => {
                  const selected = item.choices.find((c) => c.groupIndex === groupIndex)?.choiceIndexes ?? [];
                  const isMulti = group.type === "multi";
                  return (
                    <div key={groupIndex} className="offer-choice-group">
                      <span className="offer-choice-group-title">
                        {group.name.ar || group.name.en}
                        {group.required && <em>*</em>}
                        <small>{group.required ? "إجباري" : "اختياري"}</small>
                      </span>
                      <div className="offer-choice-pills">
                        {group.choices.map((choice, choiceIndex) => {
                          const isChecked = selected.includes(choiceIndex);
                          return (
                            <label
                              key={choiceIndex}
                              className={`offer-choice-pill${isChecked ? " is-checked" : ""}${isMulti ? " is-multi" : ""}`}
                            >
                              <input
                                type={isMulti ? "checkbox" : "radio"}
                                name={`offer-item-${idx}-group-${groupIndex}`}
                                checked={isChecked}
                                onChange={() => toggleChoice(idx, groupIndex, choiceIndex, group.type)}
                              />
                              <span className="offer-choice-indicator" aria-hidden="true">
                                <Check />
                              </span>
                              <span className="offer-choice-name">{choice.name.ar || choice.name.en}</span>
                              {choice.priceDelta > 0 && (
                                <small className="offer-choice-delta">+{choice.priceDelta} ج.م</small>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <div className="offer-item-foot">
                  <input
                    placeholder="ملاحظة تحضير مسبقة (اختياري)"
                    maxLength={500}
                    value={item.note}
                    onChange={(e) =>
                      setItems((prev) => prev.map((entry, i) => (i === idx ? { ...entry, note: e.target.value } : entry)))
                    }
                  />
                  <button
                    type="button"
                    className="remove-size"
                    aria-label="حذف الصنف"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        )}

        {formError && (
          <div className="status-message error" role="alert">
            <AlertCircle aria-hidden="true" />
            <span>{formError}</span>
            {conflictOfferId && (
              <button
                type="button"
                className="secondary small-button"
                style={{ marginInlineStart: "auto" }}
                onClick={async () => {
                  const fresh = await offersQuery.refetch();
                  const latestOffer = fresh.data?.offers.find((o) => o._id === conflictOfferId);
                  if (latestOffer) {
                    loadForEdit(latestOffer);
                    toast.info("تم تحميل أحدث نسخة من العرض للمراجعة.");
                  } else {
                    resetForm();
                  }
                }}
              >
                تحميل أحدث نسخة
              </button>
            )}
          </div>
        )}

        <div className="offer-form-actions">
          <button className="primary" disabled={saveOffer.isPending || imageUploading}>
            {saveOffer.isPending ? "جارٍ الحفظ..." : imageUploading ? "بانتظار اكتمال رفع الصورة…" : editingId ? "حفظ التعديلات" : "إنشاء العرض"}
          </button>
          {editingId && (
            <button type="button" className="secondary" onClick={resetForm}>إلغاء التعديل</button>
          )}
        </div>
      </form>
      )}

      {canEdit && (
      <aside className="order-card offer-preview-panel">
        <h3><Eye /> معاينة ما سيُضاف إلى سلة العميل</h3>
        <div className="offer-banner-mock">
          {image && <img src={image} alt="" className="offer-banner-thumb" />}
          {badgeAr && <span className="badge-warn">{badgeAr}</span>}
          <strong>{titleAr || "عنوان العرض"}</strong>
          <p>{descAr || "سيظهر الوصف المختصر في شريط العروض المتحرك."}</p>
        </div>

        <h4><ShoppingBag /> محتويات السلة عند الضغط على العرض</h4>
        {offerMode === "standalone" ? (
          <ul className="ranking-list">
            <li>
              <div>
                <b>{titleAr || "عرض مستقل"}</b>
                <small>{descAr || "عرض خاص بسعر مستقل بدون ربط بمنتجات حالية"}</small>
              </div>
              <b>{preview.offerTotal} ج.م</b>
            </li>
          </ul>
        ) : preview.lines.length === 0 ? (
          <div className="table-empty">أضف أصنافًا لمعاينة محتويات السلة والسعر النهائي.</div>
        ) : (
          <ul className="ranking-list">
            {preview.lines.map((line, i) => (
              <li key={i}>
                <div>
                  <b>{line.productName}</b>
                  <small>
                    {line.quantity} {line.salesUnit === "kg" ? "كجم" : "قطعة"}
                    {line.choiceText.length > 0 ? ` · ${line.choiceText.join("، ")}` : ""}
                  </small>
                  {line.note && <small>ملاحظة: {line.note}</small>}
                </div>
                <b>{line.regularLine} ج.م</b>
              </li>
            ))}
          </ul>
        )}

        <div className="offer-preview-totals">
          <div><span>السعر قبل الخصم</span><b>{preview.regularTotal} ج.م</b></div>
          <div><span>الخصم</span><b>- {preview.discountAmount} ج.م</b></div>
          <div><strong>سعر العرض النهائي</strong><strong>{preview.offerTotal} ج.م</strong></div>
        </div>
      </aside>
      )}
    </div>

    {offersQuery.isLoading && <Skeleton variant="offers" />}
    {offersQuery.isError && (
      <div className="page-error">
        تعذر تحميل العروض. <button onClick={() => offersQuery.refetch()}>إعادة المحاولة</button>
      </div>
    )}

    {offersQuery.data && (
      <div className="order-list">
        {offersQuery.data.offers.length === 0 && (
          <div className="table-empty">لا توجد عروض مسجلة بعد.</div>
        )}
        {offersQuery.data.offers.map((offer, index) => (
          <article key={offer._id} className="order-card">
            <header>
              <div>
                <strong>{offer.title.ar || offer.title.en}</strong>
                {offer.description.ar && <small>{offer.description.ar}</small>}
                <small>
                  {offer.validFrom ? `من ${new Date(offer.validFrom).toLocaleString("ar-EG")}` : "بداية فورية"}
                  {" — "}
                  {offer.validTo ? `حتى ${new Date(offer.validTo).toLocaleString("ar-EG")}` : "بدون تاريخ انتهاء"}
                </small>
              </div>
              <div className="staff-badges">
                <span className={STATUS_CLASS[offer.status]}>{STATUS_LABELS[offer.status]}</span>
                {offer.discountAmount > 0 && (
                  <span className="badge-warn">وفر {offer.discountAmount} ج.م</span>
                )}
              </div>
            </header>

            {offer.items.length > 0 ? (
              <ul>
                {offer.items.map((item, idx) => (
                  <li key={idx}>
                    <b>{item.productName.ar || item.productName.en || "صنف"}</b> · {item.quantity}{" "}
                    {item.salesUnit === "kg" ? "كجم" : "قطعة"} — {item.lineTotal} ج.م
                    {item.choiceLabels.length > 0 && (
                      <p>الاختيارات: {item.choiceLabels.map((c) => `${c.groupName.ar}: ${c.choiceName.ar}`).join("، ")}</p>
                    )}
                    {item.note && <p>ملاحظة: {item.note}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="offer-standalone-note">عرض مستقل بسعر خاص (غير مرتبط بمنتجات حالية)</p>
            )}

            <footer>
              <strong>
                الإجمالي: {offer.offerTotal} ج.م
                {offer.discountAmount > 0 ? ` (بدلاً من ${offer.regularTotal} ج.م)` : ""}
              </strong>
              {canEdit ? (
              <div>
                <button
                  type="button"
                  className="secondary small-button"
                  aria-label="تحريك لأعلى"
                  disabled={index === 0 || reorderOffers.isPending}
                  onClick={() => moveOffer(index, -1)}
                >
                  <ArrowUp />
                </button>
                <button
                  type="button"
                  className="secondary small-button"
                  aria-label="تحريك لأسفل"
                  disabled={index === offersQuery.data.offers.length - 1 || reorderOffers.isPending}
                  onClick={() => moveOffer(index, 1)}
                >
                  <ArrowDown />
                </button>
                <button type="button" className="secondary small-button" onClick={() => loadForEdit(offer)}>
                  <Edit3 /> <span>تعديل</span>
                </button>
                <button
                  type="button"
                  className={offer.active ? "secondary small-button" : "primary small-button"}
                  disabled={toggleStatus.isPending}
                  onClick={() => toggleStatus.mutate({ id: offer._id, nextActive: !offer.active, expectedUpdatedAt: offer.updatedAt })}
                >
                  {offer.active ? "تعطيل" : "تفعيل"}
                </button>
                <button
                  type="button"
                  className="danger small-button"
                  disabled={deleteOffer.isPending}
                  onClick={() => { deleteOffer.reset(); setDeleteTarget(offer); }}
                >
                  <Trash2 /> <span>حذف</span>
                </button>
              </div>
              ) : (
                <small>عرض فقط</small>
              )}
            </footer>
          </article>
        ))}
      </div>
    )}

    {deleteTarget && (
      <ConfirmDialog
        title="حذف العرض"
        message={`هل أنت متأكد من حذف العرض «${deleteTarget.title.ar || deleteTarget.title.en}»؟ سيتم حذفه نهائيًا ولن يظهر في المنيو.`}
        confirmLabel="حذف العرض"
        pendingLabel="جاري الحذف…"
        pending={deleteOffer.isPending}
        error={deleteOffer.isError ? friendlyError(deleteOffer.error, "تعذر حذف العرض.") : undefined}
        onConfirm={() => deleteOffer.mutate(deleteTarget._id)}
        onCancel={() => { deleteOffer.reset(); setDeleteTarget(null); }}
      />
    )}
  </>;
}
