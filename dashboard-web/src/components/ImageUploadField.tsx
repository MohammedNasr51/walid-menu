import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { toast } from "sonner";
import {
  LuCircleAlert as AlertCircle,
  LuCircleCheck as CheckCircle2,
  LuImageUp as ImageUp,
  LuLoaderCircle as LoaderCircle,
  LuTrash2 as Trash2,
} from "react-icons/lu";
import { MAX_IMAGE_UPLOAD_BYTES, apiRequest, uploadImageFile } from "../api/client";
import { friendlyError } from "../api/errors";
import { optimizeImageForUpload } from "../utils/imageOptimize";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);

type Props = {
  label: string;
  folder: "products" | "offers" | "branding";
  value: string;
  onChange: (url: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  allowRemove?: boolean;
  hint?: string;
  previewShape?: "square" | "wide" | "circle";
  resetSignal?: number;
};

export function ImageUploadField({
  label,
  folder,
  value,
  onChange,
  onUploadingChange,
  allowRemove = true,
  hint = "ارفع صورة عالية الدقة (JPG أو PNG أو WebP أو AVIF، بحد أقصى 8 ميجابايت)",
  previewShape = "square",
  resetSignal = 0,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [justUploaded, setJustUploaded] = useState(false);
  const lastSessionUploadRef = useRef<string>("");

  useEffect(() => {
    if (!value || value !== lastSessionUploadRef.current) {
      setJustUploaded(false);
      if (value !== lastSessionUploadRef.current) {
        lastSessionUploadRef.current = "";
      }
    }
  }, [value]);

  useEffect(() => {
    if (resetSignal > 0) {
      setJustUploaded(false);
      setError("");
      lastSessionUploadRef.current = "";
    }
  }, [resetSignal]);

  const cleanupUnsavedUpload = (url: string) => {
    if (!url || url !== lastSessionUploadRef.current) return;
    lastSessionUploadRef.current = "";
    void apiRequest("/dashboard/uploads/image", {
      method: "DELETE",
      body: JSON.stringify({ url }),
    }).catch(() => {});
  };

  const setUploadingState = (next: boolean) => {
    setUploading(next);
    onUploadingChange?.(next);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setJustUploaded(false);

    if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
      setError("صيغة الملف غير مدعومة. يرجى اختيار صورة JPG أو PNG أو WebP أو AVIF أو GIF.");
      return;
    }
    if (file.size === 0) {
      setError("ملف الصورة فارغ. يرجى اختيار صورة أخرى.");
      return;
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setError(`حجم الصورة (${sizeMb} ميجابايت) يتجاوز الحد الأقصى المسموح به وهو 8 ميجابايت.`);
      return;
    }

    setUploadingState(true);
    try {
      const previousSessionUrl = lastSessionUploadRef.current;
      const { file: readyFile } = await optimizeImageForUpload(file, folder);
      const uploaded = await uploadImageFile(readyFile, folder);
      if (previousSessionUrl && previousSessionUrl !== uploaded.url) {
        cleanupUnsavedUpload(previousSessionUrl);
      }
      lastSessionUploadRef.current = uploaded.url;
      onChange(uploaded.url);
      setJustUploaded(true);
    } catch (reason) {
      const msg = friendlyError(reason, "تعذر رفع الصورة. يرجى المحاولة مرة أخرى.");
      setError(msg);
      toast.error(msg);
    } finally {
      setUploadingState(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    void handleFile(event.target.files?.[0]);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (uploading) return;
    void handleFile(event.dataTransfer.files?.[0]);
  };

  return (
    <div
      className={`r2-upload-box ${dragging ? "dragging" : ""} ${uploading ? "uploading" : ""}`}
      onDragOver={(event) => { event.preventDefault(); if (!uploading) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <div className="r2-upload-head">
        <strong>{label}</strong>
        {justUploaded && (
          <span className="r2-upload-badge" role="status">
            <CheckCircle2 aria-hidden="true" /> تم رفع الصورة بنجاح
          </span>
        )}
      </div>

      <div className="r2-upload-row">
        <div className={`r2-upload-preview shape-${previewShape}`}>
          {value ? (
            <img src={value} alt="معاينة الصورة" />
          ) : (
            <div className="r2-upload-empty">
              <ImageUp aria-hidden="true" />
              <span>لا توجد صورة</span>
            </div>
          )}
        </div>

        <div className="r2-upload-controls">
          <div className="r2-upload-actions">
            <label className={`r2-upload-trigger ${uploading ? "disabled" : ""}`}>
              {uploading ? <LoaderCircle className="spin-icon" aria-hidden="true" /> : <ImageUp aria-hidden="true" />}
              <span>{uploading ? "جارٍ رفع الصورة…" : value ? "تغيير الصورة" : "اختيار صورة HD"}</span>
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                disabled={uploading}
                onChange={onInputChange}
              />
            </label>

            {allowRemove && value && !uploading && (
              <button
                type="button"
                className="secondary small-button"
                onClick={() => {
                  cleanupUnsavedUpload(value);
                  setError("");
                  setJustUploaded(false);
                  onChange("");
                }}
              >
                <Trash2 aria-hidden="true" /> إزالة
              </button>
            )}
          </div>
          <small>{hint} — يمكنك السحب والإفلات هنا مباشرة.</small>
        </div>
      </div>

      {error && (
        <div className="form-error" role="alert">
          <AlertCircle aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
