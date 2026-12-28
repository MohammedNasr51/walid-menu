import { createPortal } from "react-dom";
import { useEffect, useId, useMemo, useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import {
  LuTriangleAlert as AlertTriangle,
  LuArrowRight as ArrowRight,
  LuCircleCheck as CheckCircle2,
  LuDownload as Download,
  LuFileSpreadsheet as FileSpreadsheet,
  LuFileText as FileText,
  LuLoaderCircle as LoaderCircle,
  LuSparkles as Sparkles,
  LuTrash2 as Trash2,
  LuUpload as Upload,
  LuX as X,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import {
  buildSampleCsvTemplate,
  buildSampleTextTemplate,
  parseMenuImport,
  type ParsedImportCategory,
} from "../utils/menuTextParser";

type ImportMode = "append" | "upsert";

type ImportSummary = {
  categoriesCreated: number;
  productsCreated: number;
  productsUpdated: number;
  productsSkipped: number;
};

type BulkImportModalProps = {
  onClose: () => void;
  onImported: () => void;
};

export function BulkImportModal({ onClose, onImported }: BulkImportModalProps) {
  const titleId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<"input" | "preview" | "done">("input");
  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [categories, setCategories] = useState<ParsedImportCategory[]>([]);
  const [skippedLines, setSkippedLines] = useState<string[]>([]);
  const [mode, setMode] = useState<ImportMode>("append");
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, submitting]);

  const stats = useMemo(() => {
    let totalItems = 0;
    let missingPrices = 0;
    for (const cat of categories) {
      totalItems += cat.items.length;
      for (const item of cat.items) {
        if (!Number.isFinite(item.basePrice) || item.basePrice <= 0) {
          missingPrices += 1;
        }
      }
    }
    return {
      categoryCount: categories.length,
      totalItems,
      missingPrices,
    };
  }, [categories]);

  const readSelectedFile = async (file: File) => {
    if (!/\.(txt|csv)$/i.test(file.name)) {
      toast.error("يُسمح فقط بملفات النص (.txt) أو ملفات الجداول (.csv).");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("حجم الملف كبير جدًا (الحد الأقصى 2 ميجابايت).");
      return;
    }
    try {
      const content = await file.text();
      setRawText(content);
      setFileName(file.name);
      toast.success(`تم تحميل الملف: ${file.name}`);
    } catch {
      toast.error("تعذر قراءة الملف. تأكد أنه بصيغة UTF-8.");
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void readSelectedFile(file);
  };

  const handleParse = () => {
    const result = parseMenuImport(rawText, fileName || undefined);
    if (result.categories.length === 0) {
      toast.error("لم يتم العثور على أصناف صالحة. تأكد من كتابة اسم الصنف وبجانبه السعر.");
      return;
    }
    const total = result.categories.reduce((sum, c) => sum + c.items.length, 0);
    if (total > 500) {
      toast.error(`تم العثور على ${total} صنف، والحد الأقصى في المرة الواحدة هو 500 صنف. قسّم الملف إلى دفعتين.`);
      return;
    }
    setCategories(result.categories);
    setSkippedLines(result.skippedLines);
    setStep("preview");
  };

  const handleDownloadCsvTemplate = () => {
    const csv = buildSampleCsvTemplate();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "menu-import-template.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const updateCategoryName = (catId: string, nextName: string) => {
    setCategories((prev) =>
      prev.map((cat) => (cat.id === catId ? { ...cat, nameAr: nextName } : cat)),
    );
  };

  const removeCategory = (catId: string) => {
    setCategories((prev) => prev.filter((cat) => cat.id !== catId));
  };

  const updateItemField = (
    catId: string,
    itemId: string,
    patch: Partial<{ nameAr: string; descriptionAr: string; basePrice: number }>,
  ) => {
    setCategories((prev) =>
      prev.map((cat) =>
        cat.id !== catId
          ? cat
          : {
              ...cat,
              items: cat.items.map((item) =>
                item.id === itemId
                  ? {
                      ...item,
                      ...patch,
                      needsPriceReview:
                        patch.basePrice !== undefined ? patch.basePrice <= 0 : item.needsPriceReview,
                    }
                  : item,
              ),
            },
      ),
    );
  };

  const removeItem = (catId: string, itemId: string) => {
    setCategories((prev) =>
      prev
        .map((cat) =>
          cat.id === catId
            ? { ...cat, items: cat.items.filter((item) => item.id !== itemId) }
            : cat,
        )
        .filter((cat) => cat.items.length > 0),
    );
  };

  const handleSubmitImport = async () => {
    const cleaned = categories
      .map((cat) => ({
        name: { ar: cat.nameAr.trim(), en: cat.nameEn.trim() },
        description: { ar: cat.descriptionAr.trim(), en: "" },
        items: cat.items
          .filter((item) => item.nameAr.trim().length > 0)
          .map((item) => {
            const safeBase = Number.isFinite(item.basePrice) && item.basePrice >= 0 ? item.basePrice : 0;
            const variantGroups =
              item.sizes && item.sizes.length >= 2
                ? [
                    {
                      name: { ar: "الحجم", en: "Size" },
                      type: "single" as const,
                      required: true,
                      choices: item.sizes.map((s) => ({
                        name: { ar: s.labelAr, en: s.labelEn },
                        priceDelta: Math.max(0, Number((s.price - safeBase).toFixed(2))),
                      })),
                    },
                  ]
                : [];
            return {
              name: { ar: item.nameAr.trim(), en: item.nameEn.trim() },
              description: { ar: item.descriptionAr.trim(), en: "" },
              basePrice: safeBase,
              salesUnit: item.salesUnit,
              variantGroups,
            };
          }),
      }))
      .filter((cat) => cat.name.ar.length > 0 && cat.items.length > 0);

    if (cleaned.length === 0) {
      toast.error("لا توجد أصناف صالحة للحفظ.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiRequest<ImportSummary>("/dashboard/menu-import", {
        method: "POST",
        body: JSON.stringify({ mode, categories: cleaned }),
      });
      setSummary(result);
      setStep("done");
      onImported();
      toast.success(
        `تم الاستيراد بنجاح: ${result.productsCreated} منتج جديد${result.productsUpdated > 0 ? ` و${result.productsUpdated} محدّث` : ""}`,
      );
    } catch (error) {
      toast.error(friendlyError(error, "تعذر استيراد المنيو. تحقق من البيانات وحاول مرة أخرى."));
    } finally {
      setSubmitting(false);
    }
  };

  const modal = (
    <div
      className="overlay"
      dir="rtl"
      onMouseDown={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="dialog bulk-import-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="dialog-head">
          <div>
            <h2 id={titleId}>استيراد منيو جماعي</h2>
            <p className="bulk-import-sub">
              {step === "input"
                ? "الصق نص المنيو أو ارفع ملف .txt أو .csv لتحليله وتقسيمه تلقائيًا"
                : step === "preview"
                  ? "راجع الأقسام والأسعار وعدّل أي صنف قبل الحفظ في قاعدة البيانات"
                  : "تم حفظ الأصناف وتحديث المنيو العامة بنجاح"}
            </p>
          </div>
          <button
            type="button"
            className="dialog-x"
            onClick={onClose}
            disabled={submitting}
            aria-label="إغلاق"
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="bulk-import-steps" aria-label="خطوات الاستيراد">
          <span className={`bulk-step-pill${step === "input" ? " is-active" : " is-done"}`}>
            1. إدخال الملف أو النص
          </span>
          <span className={`bulk-step-pill${step === "preview" ? " is-active" : step === "done" ? " is-done" : ""}`}>
            2. مراجعة وتعديل
          </span>
          <span className={`bulk-step-pill${step === "done" ? " is-active" : ""}`}>
            3. اعتماد وحفظ
          </span>
        </div>

        {step === "input" ? (
          <div className="bulk-import-body">
            <div
              className={`bulk-dropzone${isDragging ? " is-dragging" : ""}${fileName ? " has-file" : ""}`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
            >
              <span className="bulk-dropzone-icon" aria-hidden="true">
                {fileName ? <FileText /> : <Upload />}
              </span>
              <div className="bulk-dropzone-copy">
                <strong>
                  {fileName ? fileName : "اسحب ملف المنيو هنا أو اضغط للاختيار"}
                </strong>
                <span>
                  {fileName
                    ? "تم تحميل محتوى الملف في الصندوق بالأسفل — يمكنك استبداله بملف آخر"
                    : "يدعم ملفات النص (.txt) وجداول Excel (.csv) حتى 2 ميجابايت"}
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.csv,text/plain,text/csv"
                className="bulk-file-input-hidden"
                tabIndex={-1}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void readSelectedFile(file);
                  event.target.value = "";
                }}
              />
              <div className="bulk-dropzone-actions" onClick={(event) => event.stopPropagation()}>
                {fileName ? (
                  <button
                    type="button"
                    className="secondary small-button"
                    onClick={() => {
                      setFileName("");
                      setRawText("");
                    }}
                  >
                    <X aria-hidden="true" /> مسح
                  </button>
                ) : null}
                <button
                  type="button"
                  className="secondary small-button bulk-pick-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload aria-hidden="true" /> {fileName ? "تغيير الملف" : "اختيار ملف"}
                </button>
              </div>
            </div>

            <div className="bulk-helper-bar">
              <button type="button" className="secondary small-button" onClick={handleDownloadCsvTemplate}>
                <Download aria-hidden="true" /> تحميل قالب Excel (CSV)
              </button>
              <button
                type="button"
                className="secondary small-button"
                onClick={() => {
                  setRawText(buildSampleTextTemplate());
                  setFileName("");
                }}
              >
                <Sparkles aria-hidden="true" /> تجربة مثال جاهز
              </button>
            </div>

            <label className="bulk-textarea-label">
              <span>نص المنيو (يدعم الأرقام العربية والإنجليزية والأقسام التلقائية)</span>
              <textarea
                rows={11}
                value={rawText}
                onChange={(event) => {
                  setRawText(event.target.value);
                  if (fileName) setFileName("");
                }}
                placeholder={"مشروبات ساخنة\n——————\nشاي كرك (50)\nهوت شوكليت (60)\n\nوافل\n——————\nوافل نوتيلا (100)"}
              />
            </label>
          </div>
        ) : step === "preview" ? (
          <div className="bulk-import-body">
            <div className="bulk-preview-summary">
              <div className="bulk-summary-stat">
                <span>الأقسام</span>
                <strong>{stats.categoryCount}</strong>
              </div>
              <div className="bulk-summary-stat">
                <span>الأصناف</span>
                <strong>{stats.totalItems}</strong>
              </div>
              {stats.missingPrices > 0 ? (
                <div className="bulk-summary-stat is-warn">
                  <span>تحتاج سعر</span>
                  <strong>{stats.missingPrices}</strong>
                </div>
              ) : null}
            </div>

            <div className="bulk-mode-group" role="radiogroup" aria-label="طريقة التعامل مع الأصناف الموجودة">
              <button
                type="button"
                role="radio"
                aria-checked={mode === "append"}
                className={`bulk-mode-option${mode === "append" ? " is-selected" : ""}`}
                onClick={() => setMode("append")}
              >
                <strong>إضافة الجديد فقط</strong>
                <small>يحافظ على الأصناف الموجودة حاليًا بدون أي تعديل، ويضيف الجديد فقط.</small>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={mode === "upsert"}
                className={`bulk-mode-option${mode === "upsert" ? " is-selected" : ""}`}
                onClick={() => setMode("upsert")}
              >
                <strong>تحديث الأسعار وإضافة الجديد</strong>
                <small>يحدّث سعر ووصف الأصناف المتطابقة بالاسم في نفس القسم، ويضيف الجديد.</small>
              </button>
            </div>

            {skippedLines.length > 0 ? (
              <div className="bulk-skipped-note">
                <AlertTriangle aria-hidden="true" />
                <span>تم تجاهل {skippedLines.length} سطر غير مفهوم — يمكنك مراجعة الأصناف أدناه.</span>
              </div>
            ) : null}

            <div className="bulk-preview-list">
              {categories.map((cat) => (
                <section className="bulk-preview-cat" key={cat.id}>
                  <div className="bulk-preview-cat-head">
                    <input
                      type="text"
                      className="bulk-cat-name-input"
                      value={cat.nameAr}
                      aria-label="اسم القسم"
                      onChange={(event) => updateCategoryName(cat.id, event.target.value)}
                    />
                    <span className="bulk-cat-count">{cat.items.length} صنف</span>
                    <button
                      type="button"
                      className="bulk-icon-delete"
                      title="حذف القسم من الاستيراد"
                      aria-label={`حذف قسم ${cat.nameAr}`}
                      onClick={() => removeCategory(cat.id)}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>

                  <div className="bulk-preview-rows">
                    {cat.items.map((item) => {
                      const missingPrice = !Number.isFinite(item.basePrice) || item.basePrice <= 0;
                      return (
                        <div className={`bulk-preview-row${missingPrice ? " is-warn" : ""}`} key={item.id}>
                          <input
                            type="text"
                            value={item.nameAr}
                            placeholder="اسم الصنف"
                            aria-label="اسم الصنف"
                            onChange={(event) => updateItemField(cat.id, item.id, { nameAr: event.target.value })}
                          />
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="0.5"
                            className="bulk-price-input"
                            value={Number.isFinite(item.basePrice) ? item.basePrice : 0}
                            aria-label={`سعر ${item.nameAr}`}
                            onChange={(event) => {
                              const next = Number.parseFloat(event.target.value);
                              updateItemField(cat.id, item.id, { basePrice: Number.isFinite(next) ? next : 0 });
                            }}
                          />
                          <input
                            type="text"
                            value={item.descriptionAr}
                            placeholder="وصف أو مكونات (اختياري)"
                            aria-label={`وصف ${item.nameAr}`}
                            onChange={(event) =>
                              updateItemField(cat.id, item.id, { descriptionAr: event.target.value })
                            }
                          />
                          <button
                            type="button"
                            className="bulk-icon-delete"
                            title="حذف الصنف"
                            aria-label={`حذف ${item.nameAr}`}
                            onClick={() => removeItem(cat.id, item.id)}
                          >
                            <Trash2 aria-hidden="true" />
                          </button>
                          {item.sizes && item.sizes.length >= 2 ? (
                            <div className="bulk-row-sizes">
                              <span className="bulk-sizes-label">الأحجام:</span>
                              {item.sizes.map((size) => (
                                <span className="bulk-size-chip" key={size.labelAr}>
                                  {size.labelAr}: {size.price} ج.م
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>
        ) : (
          <div className="bulk-import-done">
            <CheckCircle2 aria-hidden="true" />
            <h3>تم استيراد المنيو بنجاح</h3>
            <p>الأقسام والأصناف الجديدة ظهرت الآن في الداشبورد والمنيو العامة.</p>
            {summary ? (
              <div className="bulk-done-grid">
                <div><span>أقسام جديدة</span><strong>{summary.categoriesCreated}</strong></div>
                <div><span>منتجات مضافة</span><strong>{summary.productsCreated}</strong></div>
                <div><span>منتجات محدّثة</span><strong>{summary.productsUpdated}</strong></div>
                <div><span>تم تخطيها</span><strong>{summary.productsSkipped}</strong></div>
              </div>
            ) : null}
          </div>
        )}

        <div className="bulk-import-foot">
          {step === "input" ? (
            <>
              <button type="button" className="secondary" onClick={onClose}>إلغاء</button>
              <button
                type="button"
                className="primary"
                disabled={!rawText.trim()}
                onClick={handleParse}
              >
                <FileSpreadsheet aria-hidden="true" /> تحليل ومعاينة الأصناف
              </button>
            </>
          ) : step === "preview" ? (
            <>
              <button
                type="button"
                className="secondary"
                disabled={submitting}
                onClick={() => setStep("input")}
              >
                <ArrowRight aria-hidden="true" /> رجوع للنص
              </button>
              <button
                type="button"
                className="primary"
                disabled={submitting || stats.totalItems === 0}
                onClick={() => void handleSubmitImport()}
              >
                {submitting ? (
                  <>
                    <LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ الحفظ...
                  </>
                ) : (
                  <>اعتماد وإضافة ({stats.totalItems} صنف)</>
                )}
              </button>
            </>
          ) : (
            <button type="button" className="primary" onClick={onClose}>
              إغلاق وعرض المنتجات
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal;
}

export default BulkImportModal;
