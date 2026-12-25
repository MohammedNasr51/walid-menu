import { createPortal } from "react-dom";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LuCheck as Check, LuCircleAlert as AlertCircle, LuLoaderCircle as LoaderCircle, LuPlus as Plus, LuTrash2 as Trash2, LuX as X } from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError, isConflictError } from "../api/errors";
import { ImageUploadField } from "./ImageUploadField";
import type { ResourceItem, ResourceType } from "../types";

type Props = { type: ResourceType; item?: ResourceItem; onClose: () => void };
type OptionChoiceDraft = { name: { ar: string; en: string }; priceDelta: string };

const resourceNames = { categories: "القسم", products: "المنتج", locations: "الفرع" };

const choiceKey = (choice: OptionChoiceDraft) =>
  `${choice.name.ar.trim().toLowerCase()}|${choice.name.en.trim().toLowerCase()}`;

const parseDraftNumber = (raw: string) => {
  const trimmed = raw.trim();
  if (!trimmed) return Number.NaN;
  return Number(trimmed);
};

export function CreateResourceModal({ type, item, onClose }: Props) {
  const queryClient = useQueryClient();
  const editing = Boolean(item);
  const existingSizes = item?.variantGroups?.find((group) => group.type === "single")?.choices || [];
  const existingExtraGroup = item?.extraGroups?.[0];
  const existingExtras = item?.extraGroups?.flatMap((group) => group.choices || []) || [];
  const [hasDiscount, setHasDiscount] = useState(Boolean(item?.discount?.value || item?.oldPrice));
  const [price, setPrice] = useState(item?.basePrice !== undefined ? String(item.basePrice) : "");
  const [oldPrice, setOldPrice] = useState(
    item?.oldPrice !== undefined && item.oldPrice !== null
      ? String(item.oldPrice)
      : item?.basePrice !== undefined
        ? String(item.basePrice)
        : "",
  );
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">(
    item?.discount?.type === "fixed" ? "fixed" : "percentage",
  );
  const [discountValue, setDiscountValue] = useState(
    item?.discount?.value ? String(item.discount.value) : "",
  );
  const [hasSizes, setHasSizes] = useState(existingSizes.length > 0);
  const [sizeChoices, setSizeChoices] = useState<OptionChoiceDraft[]>(
    existingSizes.length
      ? existingSizes.map((choice) => ({
          name: { ar: choice.name?.ar || "", en: choice.name?.en || "" },
          priceDelta: choice.priceDelta ? String(choice.priceDelta) : "",
        }))
      : [{ name: { ar: "", en: "" }, priceDelta: "" }],
  );
  const [hasExtras, setHasExtras] = useState(existingExtras.length > 0);
  const [extraChoices, setExtraChoices] = useState<OptionChoiceDraft[]>(
    existingExtras.length
      ? existingExtras.map((choice) => ({
          name: { ar: choice.name?.ar || "", en: choice.name?.en || "" },
          priceDelta: choice.priceDelta ? String(choice.priceDelta) : "",
        }))
      : [{ name: { ar: "", en: "" }, priceDelta: "" }],
  );
  const [productImage, setProductImage] = useState(item?.image || "");
  const [imageUploading, setImageUploading] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearFieldError = (field: string) => {
    setFieldErrors((cur) => {
      if (!cur[field]) return cur;
      const next = { ...cur };
      delete next[field];
      return next;
    });
  };
  const numericPrice = parseDraftNumber(price);
  const numericOldPrice = parseDraftNumber(oldPrice);
  const numericDiscount = parseDraftNumber(discountValue);
  const safeOldPrice = Number.isFinite(numericOldPrice) ? Math.max(0, numericOldPrice) : 0;
  const safeDiscountInput = Number.isFinite(numericDiscount) ? Math.max(0, numericDiscount) : 0;
  const effectiveDiscountValue = discountType === "percentage"
    ? Math.min(safeDiscountInput, 100)
    : Math.min(safeDiscountInput, safeOldPrice);
  const calculatedPrice = hasDiscount
    ? Math.max(0, Number((discountType === "percentage"
      ? safeOldPrice * (1 - effectiveDiscountValue / 100)
      : safeOldPrice - effectiveDiscountValue).toFixed(2)))
    : numericPrice;
  const categories = useQuery<ResourceItem[]>({
    queryKey: ["categories"],
    queryFn: () => apiRequest("/dashboard/categories"),
    enabled: type === "products" || type === "categories",
  });
  const topLevelParentOptions = useMemo(
    () =>
      (categories.data || []).filter(
        (cat) => !cat.parentId && cat._id !== item?._id,
      ),
    [categories.data, item?._id],
  );
  const categoryLabelById = useMemo(() => {
    const all = categories.data || [];
    const byId = new Map(all.map((cat) => [cat._id, cat]));
    const labels = new Map<string, string>();
    for (const cat of all) {
      const parent = cat.parentId ? byId.get(cat.parentId) : undefined;
      labels.set(
        cat._id,
        parent ? `${parent.name?.ar || parent.name?.en || ""} ← ${cat.name?.ar || cat.name?.en || ""}` : (cat.name?.ar || cat.name?.en || ""),
      );
    }
    return labels;
  }, [categories.data]);
  const products = useQuery<ResourceItem[]>({
    queryKey: ["products"],
    queryFn: () => apiRequest("/dashboard/products"),
    enabled: type === "products",
  });
  const savedExtras = useMemo(() => {
    const map = new Map<string, OptionChoiceDraft>();
    for (const product of products.data || []) {
      for (const group of product.extraGroups || []) {
        for (const choice of group.choices || []) {
          const delta = Math.max(0, Number(choice.priceDelta) || 0);
          const draft: OptionChoiceDraft = {
            name: { ar: choice.name?.ar?.trim() || "", en: choice.name?.en?.trim() || "" },
            priceDelta: delta > 0 ? String(delta) : "",
          };
          if (!draft.name.ar && !draft.name.en) continue;
          const key = choiceKey(draft);
          if (!map.has(key)) map.set(key, draft);
        }
      }
    }
    return Array.from(map.values());
  }, [products.data]);
  const selectedExtraKeys = useMemo(
    () => new Set(extraChoices.filter((choice) => choice.name.ar.trim() || choice.name.en.trim()).map(choiceKey)),
    [extraChoices],
  );
  const addQuickExtra = (extra: OptionChoiceDraft) => {
    setExtraChoices((current) => {
      const exists = current.some((choice) => choiceKey(choice) === choiceKey(extra));
      if (exists) return current;
      if (current.length === 1 && !current[0].name.ar.trim() && !current[0].name.en.trim()) {
        return [{ name: { ...extra.name }, priceDelta: extra.priceDelta }];
      }
      return [...current, { name: { ...extra.name }, priceDelta: extra.priceDelta }];
    });
  };
  const save = useMutation({
    mutationFn: (body: unknown) => apiRequest(
      editing ? `/dashboard/${type}/${item!._id}` : `/dashboard/${type}`,
      { method: editing ? "PATCH" : "POST", body: JSON.stringify(body) },
    ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [type] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      toast.success(editing ? `تم تحديث ${resourceNames[type]} بنجاح` : `تمت إضافة ${resourceNames[type]} بنجاح`);
      onClose();
    },
    onError: (err) => {
      if (isConflictError(err)) {
        queryClient.invalidateQueries({ queryKey: [type] });
      }
      toast.error(friendlyError(err, `تعذر حفظ ${resourceNames[type]}. يرجى المحاولة مرة أخرى.`));
    },
  });

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && !save.isPending && onClose();
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose, save.isPending]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError("");
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const name = { ar: String(form.get("ar") || "").trim(), en: String(form.get("en") || "").trim() };
    const description = { ar: String(form.get("detailsAr") || "").trim(), en: String(form.get("detailsEn") || "").trim() };
    const sortOrder = Math.max(1, Number(form.get("sortOrder") || 1) || 1);

    const nextErrors: Record<string, string> = {};
    if (!name.ar) nextErrors.ar = `يرجى إدخال اسم ${resourceNames[type]} بالعربية.`;
    if (!name.en) nextErrors.en = `يرجى إدخال اسم ${resourceNames[type]} بالإنجليزية.`;

    const concurrencyField = editing && item?.updatedAt ? { expectedUpdatedAt: item.updatedAt } : {};

    const failValidation = (errors: Record<string, string>, summary?: string) => {
      setFieldErrors(errors);
      const firstKey = Object.keys(errors)[0];
      setValidationError(summary || (firstKey ? errors[firstKey] : ""));
      if (firstKey) {
        const el = formEl.querySelector<HTMLElement>(`[data-field="${firstKey}"], [name="${firstKey}"]`);
        el?.focus();
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };

    if (type === "locations") {
      const phone = String(form.get("phone") || "").trim();
      const mapUrl = String(form.get("mapUrl") || "").trim();
      if (!phone) nextErrors.phone = "يرجى إدخال رقم هاتف الفرع.";
      if (mapUrl && !/^https?:\/\//i.test(mapUrl)) {
        nextErrors.mapUrl = "يرجى إدخال رابط خرائط جوجل صحيح يبدأ بـ https://";
      }
      if (Object.keys(nextErrors).length > 0) {
        failValidation(nextErrors);
        return;
      }
      setFieldErrors({});
      save.mutate({
        label: name,
        address: description,
        openingHours: { ar: String(form.get("hoursAr") || "").trim(), en: String(form.get("hoursEn") || "").trim() },
        phone,
        mapUrl,
        visible: form.get("active") === "on",
        sortOrder,
        ...concurrencyField,
      });
      return;
    }

    if (type === "categories") {
      if (Object.keys(nextErrors).length > 0) {
        failValidation(nextErrors);
        return;
      }
      setFieldErrors({});
      const parentIdRaw = String(form.get("parentId") || "").trim();
      save.mutate({
        name,
        description,
        parentId: parentIdRaw || null,
        visible: form.get("active") === "on",
        sortOrder,
        ...concurrencyField,
      });
      return;
    }

    const categoryId = String(form.get("categoryId") || "").trim();
    if (!categoryId) nextErrors.categoryId = "يرجى اختيار القسم الذي ينتمي إليه المنتج.";
    if (!Number.isFinite(calculatedPrice) || calculatedPrice < 0) {
      nextErrors.price = "يرجى إدخال سعر أساسي صحيح (صفر أو أكثر).";
    }
    if (hasDiscount) {
      if (!Number.isFinite(numericOldPrice) || numericOldPrice <= 0) {
        nextErrors.oldPrice = "يرجى إدخال السعر القديم قبل الخصم بقيمة أكبر من صفر.";
      }
      if (discountType === "percentage" && (!Number.isFinite(numericDiscount) || numericDiscount <= 0 || numericDiscount > 100)) {
        nextErrors.discountValue = "نسبة الخصم يجب أن تكون بين 1% و 100%.";
      }
      if (discountType === "fixed" && (!Number.isFinite(numericDiscount) || numericDiscount <= 0 || numericDiscount > numericOldPrice)) {
        nextErrors.discountValue = "قيمة الخصم الثابتة يجب أن تكون أكبر من صفر وألا تتجاوز السعر القديم.";
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      failValidation(nextErrors);
      return;
    }
    setFieldErrors({});

    const image = productImage.trim();
    if (imageUploading) {
      setValidationError("يرجى الانتظار حتى يكتمل رفع صورة المنتج.");
      return;
    }

    if (hasSizes) {
      const hasIncompleteSize = sizeChoices.some((choice) => !choice.name.ar.trim() || !choice.name.en.trim());
      if (hasIncompleteSize) {
        setValidationError("يرجى كتابة اسم كل حجم بالعربية والإنجليزية، أو حذف الصف الفارغ.");
        return;
      }
    }

    if (hasExtras) {
      const hasIncompleteExtra = extraChoices.some((choice) => !choice.name.ar.trim() || !choice.name.en.trim());
      if (hasIncompleteExtra) {
        setValidationError("يرجى كتابة اسم كل إضافة بالعربية والإنجليزية، أو حذف الصف الفارغ.");
        return;
      }
    }

    const cleanedSizes = sizeChoices
      .map((choice) => ({
        name: { ar: choice.name.ar.trim(), en: choice.name.en.trim() },
        priceDelta: Math.max(0, Number(choice.priceDelta) || 0),
      }))
      .filter((choice) => choice.name.ar || choice.name.en);
    const cleanedExtras = extraChoices
      .map((choice) => ({
        name: { ar: choice.name.ar.trim(), en: choice.name.en.trim() },
        priceDelta: Math.max(0, Number(choice.priceDelta) || 0),
      }))
      .filter((choice) => choice.name.ar || choice.name.en);

    save.mutate({
      name,
      description,
      image,
      basePrice: calculatedPrice,
      salesUnit: String(form.get("salesUnit") || "piece"),
      oldPrice: hasDiscount ? safeOldPrice : null,
      discount: hasDiscount
        ? { type: discountType, value: effectiveDiscountValue }
        : { type: "none", value: 0 },
      categoryId,
      available: form.get("active") === "on",
      featured: form.get("featured") === "on",
      variantGroups: hasSizes && cleanedSizes.length ? [{
        name: { ar: "الحجم", en: "Size" }, type: "single", required: true,
        choices: cleanedSizes,
      }] : [],
      extraGroups: hasExtras && cleanedExtras.length ? [{
        name: existingExtraGroup?.name?.ar || existingExtraGroup?.name?.en
          ? existingExtraGroup.name
          : { ar: "إضافات", en: "Extras" },
        type: "multi",
        required: false,
        choices: cleanedExtras,
      }] : [],
      sortOrder,
      ...concurrencyField,
    });
  };

  const displayName = item?.name || item?.label;
  const details = item?.description || item?.address;
  const hasConflict = save.isError && isConflictError(save.error);
  const displayedError = validationError || (save.isError ? friendlyError(save.error, "تعذر حفظ التغييرات. يرجى مراجعة الحقول والمحاولة مرة أخرى.") : "");

  const modalNode = <div className="overlay" dir="rtl" onMouseDown={() => !save.isPending && onClose()}>
    <form
      className="dialog resource-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resource-dialog-title"
      onMouseDown={(event) => event.stopPropagation()}
      onSubmit={submit}
      noValidate
    >
      <button type="button" className="dialog-x" onClick={onClose} disabled={save.isPending} aria-label="إغلاق"><X aria-hidden="true" /></button>
      <span>{editing ? "تعديل المحتوى" : "عنصر جديد"}</span><h2 id="resource-dialog-title">{editing ? `تعديل ${resourceNames[type]}` : `إضافة ${resourceNames[type]}`}</h2>
      <fieldset className="form-fieldset" disabled={save.isPending}>
      <div className="two"><label>الاسم بالعربية<input name="ar" defaultValue={displayName?.ar} aria-invalid={Boolean(fieldErrors.ar)} onChange={() => clearFieldError("ar")} required />{fieldErrors.ar && <small className="field-error">{fieldErrors.ar}</small>}</label><label>English name<input name="en" dir="ltr" defaultValue={displayName?.en} aria-invalid={Boolean(fieldErrors.en)} onChange={() => clearFieldError("en")} required />{fieldErrors.en && <small className="field-error">{fieldErrors.en}</small>}</label></div>
      <div className="two"><label>{type === "locations" ? "العنوان بالعربية" : "الوصف بالعربية"}<textarea name="detailsAr" defaultValue={details?.ar} /></label><label>{type === "locations" ? "English address" : "English description"}<textarea name="detailsEn" dir="ltr" defaultValue={details?.en} /></label></div>
      {type === "categories" && (
        <label>
          القسم الرئيسي (اختياري — لإنشاء قسم فرعي)
          <select name="parentId" defaultValue={item?.parentId || ""}>
            <option value="">قسم رئيسي مستقل</option>
            {topLevelParentOptions.map((cat) => (
              <option value={cat._id} key={cat._id}>
                {cat.name?.ar || cat.name?.en}
              </option>
            ))}
          </select>
        </label>
      )}
      {type === "products" && <>
        <label>وحدة البيع<select name="salesUnit" defaultValue={item?.salesUnit || "piece"}><option value="piece">بالقطعة</option><option value="kg">بالكيلو (يمكن طلب ربع أو نصف كيلو)</option></select></label>
        <div className="two"><label>القسم<select name="categoryId" defaultValue={item?.categoryId} aria-invalid={Boolean(fieldErrors.categoryId)} onChange={() => clearFieldError("categoryId")} required><option value="" disabled>اختر القسم</option>{categories.data?.map((category) => <option value={category._id} key={category._id}>{categoryLabelById.get(category._id) || category.name?.ar}</option>)}</select>{fieldErrors.categoryId && <small className="field-error">{fieldErrors.categoryId}</small>}</label><label>{hasDiscount ? "السعر بعد الخصم (محسوب)" : "السعر الأساسي"}<input name="price" type="number" min="0" step="0.01" dir="ltr" placeholder="مثال: 120" aria-invalid={Boolean(fieldErrors.price)} value={hasDiscount ? (oldPrice.trim() ? String(calculatedPrice) : "") : price} onChange={(event) => { clearFieldError("price"); setPrice(event.target.value); }} readOnly={hasDiscount} required />{fieldErrors.price && <small className="field-error">{fieldErrors.price}</small>}</label></div>
        <ImageUploadField
          label="صورة المنتج (عالية الدقة)"
          folder="products"
          value={productImage}
          onChange={(url) => { setValidationError(""); setProductImage(url); }}
          onUploadingChange={setImageUploading}
          previewShape="square"
          hint="ارفع صورة واضحة للمنتج (JPG أو PNG أو WebP أو AVIF، بحد أقصى 8 ميجابايت)"
        />
        <div className="option-switches">
          <label className="check-field"><input name="featured" type="checkbox" defaultChecked={item?.featured} /> منتج مميز</label>
          <label className="check-field"><input type="checkbox" checked={hasDiscount} onChange={(event) => { const enabled = event.target.checked; if (enabled && !oldPrice.trim() && price.trim()) setOldPrice(price); if (!enabled && oldPrice.trim() && Number.isFinite(calculatedPrice)) setPrice(String(calculatedPrice)); setHasDiscount(enabled); }} /> إضافة خصم</label>
          <label className="check-field"><input type="checkbox" checked={hasSizes} onChange={(event) => setHasSizes(event.target.checked)} /> إضافة أحجام</label>
          <label className="check-field"><input type="checkbox" checked={hasExtras} onChange={(event) => setHasExtras(event.target.checked)} /> إضافة إضافات</label>
        </div>
        {hasDiscount && <section className="product-options discount-options"><h3>إعدادات الخصم</h3><div className="three"><label>السعر القديم قبل الخصم<input type="number" min="0.01" step="0.01" dir="ltr" placeholder="مثال: 150" data-field="oldPrice" aria-invalid={Boolean(fieldErrors.oldPrice)} value={oldPrice} onChange={(event) => { clearFieldError("oldPrice"); setOldPrice(event.target.value); }} required />{fieldErrors.oldPrice && <small className="field-error">{fieldErrors.oldPrice}</small>}</label><label>نوع الخصم<select value={discountType} onChange={(event) => { setDiscountType(event.target.value as "percentage" | "fixed"); setDiscountValue(""); clearFieldError("discountValue"); }}><option value="percentage">نسبة مئوية</option><option value="fixed">قيمة ثابتة</option></select></label><label>{discountType === "percentage" ? "نسبة الخصم %" : "قيمة الخصم"}<input type="number" min="0" max={discountType === "percentage" ? 100 : safeOldPrice || undefined} step="0.01" dir="ltr" placeholder={discountType === "percentage" ? "مثال: 15" : "مثال: 25"} data-field="discountValue" aria-invalid={Boolean(fieldErrors.discountValue)} value={discountValue} onChange={(event) => { clearFieldError("discountValue"); setDiscountValue(event.target.value); }} required />{fieldErrors.discountValue && <small className="field-error">{fieldErrors.discountValue}</small>}</label></div><div className="discount-calculation"><span>السعر القديم <del>{safeOldPrice.toFixed(2)} ج.م</del></span><span>الخصم <b>{discountType === "percentage" ? `${effectiveDiscountValue}%` : `${effectiveDiscountValue.toFixed(2)} ج.م`}</b></span><span>السعر الجديد <strong>{(Number.isFinite(calculatedPrice) ? calculatedPrice : 0).toFixed(2)} ج.م</strong></span></div></section>}
        {hasSizes && <section className="product-options"><div className="option-heading"><h3>الأحجام والأسعار</h3><button type="button" className="secondary small-button" onClick={() => setSizeChoices((choices) => [...choices, { name: { ar: "", en: "" }, priceDelta: "" }])}><Plus /> إضافة حجم</button></div>
          <div className="size-list">{sizeChoices.map((choice, index) => <div className="size-row" key={index}><label>الاسم بالعربية<input value={choice.name.ar} onChange={(event) => setSizeChoices((choices) => choices.map((current, choiceIndex) => choiceIndex === index ? { ...current, name: { ...current.name, ar: event.target.value } } : current))} required /></label><label>English name<input dir="ltr" value={choice.name.en} onChange={(event) => setSizeChoices((choices) => choices.map((current, choiceIndex) => choiceIndex === index ? { ...current, name: { ...current.name, en: event.target.value } } : current))} required /></label><label>زيادة السعر<input type="number" min="0" step="0.01" dir="ltr" placeholder="0" value={choice.priceDelta} onChange={(event) => setSizeChoices((choices) => choices.map((current, choiceIndex) => choiceIndex === index ? { ...current, priceDelta: event.target.value } : current))} /></label><button type="button" className="remove-size" onClick={() => setSizeChoices((choices) => choices.filter((_, choiceIndex) => choiceIndex !== index))} disabled={sizeChoices.length === 1} aria-label="حذف الحجم"><Trash2 /></button></div>)}</div>
        </section>}
        {hasExtras && <section className="product-options"><div className="option-heading"><h3>الإضافات والأسعار</h3><button type="button" className="secondary small-button" onClick={() => setExtraChoices((choices) => [...choices, { name: { ar: "", en: "" }, priceDelta: "" }])}><Plus /> إضافة عنصر</button></div>
          {savedExtras.length > 0 && <div className="quick-extras">
            <small>إضافات مستخدمة سابقًا (اضغط للإضافة السريعة)</small>
            <div className="quick-extras-list">
              {savedExtras.map((extra) => {
                const key = choiceKey(extra);
                const added = selectedExtraKeys.has(key);
                return (
                  <button type="button" className="quick-extra-chip" key={key} disabled={added} onClick={() => addQuickExtra(extra)}>
                    {added ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
                    <span>{extra.name.ar || extra.name.en}</span>
                    {Number(extra.priceDelta) > 0 && <small>+{extra.priceDelta} ج.م</small>}
                  </button>
                );
              })}
            </div>
          </div>}
          <div className="size-list">{extraChoices.map((choice, index) => <div className="size-row" key={index}><label>اسم الإضافة بالعربية<input value={choice.name.ar} onChange={(event) => setExtraChoices((choices) => choices.map((current, choiceIndex) => choiceIndex === index ? { ...current, name: { ...current.name, ar: event.target.value } } : current))} placeholder="مثال: صوص شوكولاتة" required /></label><label>Extra name (EN)<input dir="ltr" value={choice.name.en} onChange={(event) => setExtraChoices((choices) => choices.map((current, choiceIndex) => choiceIndex === index ? { ...current, name: { ...current.name, en: event.target.value } } : current))} placeholder="e.g. Chocolate sauce" required /></label><label>السعر الإضافي<input type="number" min="0" step="0.01" dir="ltr" placeholder="0" value={choice.priceDelta} onChange={(event) => setExtraChoices((choices) => choices.map((current, choiceIndex) => choiceIndex === index ? { ...current, priceDelta: event.target.value } : current))} /></label><button type="button" className="remove-size" onClick={() => setExtraChoices((choices) => choices.filter((_, choiceIndex) => choiceIndex !== index))} disabled={extraChoices.length === 1} aria-label="حذف الإضافة"><Trash2 /></button></div>)}</div>
        </section>}
      </>}
      {type === "locations" && <>
        <label>الهاتف<input name="phone" defaultValue={item?.phone} aria-invalid={Boolean(fieldErrors.phone)} onChange={() => clearFieldError("phone")} required />{fieldErrors.phone && <small className="field-error">{fieldErrors.phone}</small>}</label>
        <label>
          رابط الموقع على خرائط جوجل (اختياري)
          <input
            name="mapUrl"
            type="url"
            dir="ltr"
            defaultValue={item?.mapUrl || ""}
            aria-invalid={Boolean(fieldErrors.mapUrl)}
            onChange={() => clearFieldError("mapUrl")}
            placeholder="https://maps.app.goo.gl/... أو https://maps.google.com/..."
          />
          {fieldErrors.mapUrl && <small className="field-error">{fieldErrors.mapUrl}</small>}
          <small className="field-hint">انسخ رابط «مشاركة» من خرائط جوجل ليتمكن العملاء من فتح الاتجاهات مباشرة للفرع.</small>
        </label>
        <div className="two"><label>مواعيد العمل بالعربية<input name="hoursAr" defaultValue={item?.openingHours?.ar} /></label><label>Opening hours<input name="hoursEn" dir="ltr" defaultValue={item?.openingHours?.en} /></label></div>
      </>}
      <div className="two form-footer-fields"><label>ترتيب العرض<input name="sortOrder" type="number" min="1" dir="ltr" placeholder="1" defaultValue={item?.sortOrder !== undefined ? String(Math.max(1, item.sortOrder)) : ""} /></label><label className="check-field"><input name="active" type="checkbox" defaultChecked={type === "products" ? item?.available ?? true : item?.visible ?? true} /> {type === "products" ? "متوفر" : "ظاهر"}</label></div>
      </fieldset>
      {displayedError && (
        <div className="form-error" role="alert">
          <AlertCircle aria-hidden="true" />
          <span>{displayedError}</span>
          {hasConflict && (
            <button
              type="button"
              className="secondary small-button"
              style={{ marginInlineStart: "auto" }}
              onClick={() => {
                queryClient.invalidateQueries({ queryKey: [type] });
                onClose();
              }}
            >
              تحديث البيانات وإغلاق
            </button>
          )}
        </div>
      )}
      <button className="primary submit-button" disabled={save.isPending || imageUploading}>{save.isPending ? <><LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ الحفظ…</> : imageUploading ? <><LoaderCircle className="spin-icon" aria-hidden="true" /> بانتظار اكتمال رفع الصورة…</> : editing ? "حفظ التعديلات" : "إضافة العنصر"}</button>
    </form>
  </div>;

  return typeof document !== "undefined" ? createPortal(modalNode, document.body) : modalNode;
}
