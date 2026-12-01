import { useEffect, useRef } from "react";
import { LuCircleAlert as AlertCircle, LuTriangleAlert as AlertTriangle, LuX as X } from "react-icons/lu";
import { friendlyError } from "../api/errors";

type Props = {
  title: string;
  message: string;
  confirmLabel?: string;
  pendingLabel?: string;
  pending?: boolean;
  error?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "حذف",
  pendingLabel = "جاري الحذف…",
  pending,
  error,
  onConfirm,
  onCancel,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const handleEscape = (event: KeyboardEvent) => event.key === "Escape" && !pending && onCancel();
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [onCancel, pending]);

  return <div className="overlay" onMouseDown={() => !pending && onCancel()}>
    <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onMouseDown={(event) => event.stopPropagation()}>
      <button className="dialog-x" onClick={onCancel} disabled={pending} aria-label="إغلاق"><X /></button>
      <div className="confirm-icon"><AlertTriangle /></div>
      <h2 id="confirm-title">{title}</h2><p>{message}</p>
      {error && <div className="form-error" role="alert"><AlertCircle aria-hidden="true" /><span>{friendlyError(error, "تعذر تنفيذ العملية.")}</span></div>}
      <div className="confirm-actions"><button ref={cancelRef} className="secondary" onClick={onCancel} disabled={pending}>إلغاء</button><button className="danger" onClick={onConfirm} disabled={pending}>{pending ? pendingLabel : confirmLabel}</button></div>
    </section>
  </div>;
}
