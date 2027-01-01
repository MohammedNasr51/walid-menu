import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  LuChevronDown as ChevronDown,
  LuDownload as Download,
  LuFileSpreadsheet as FileSpreadsheet,
  LuFileText as FileText,
} from "react-icons/lu";
import {
  exportReportToExcel,
  exportReportToPdf,
  type ReportDocument,
} from "../utils/exportReports";

type Props = {
  getReport: () => ReportDocument;
  disabled?: boolean;
  label?: string;
};

export function ExportReportMenu({ getReport, disabled = false, label = "تصدير تقرير" }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleExport = (format: "pdf" | "excel") => {
    setOpen(false);
    try {
      const report = getReport();
      if (format === "pdf") {
        exportReportToPdf(report);
        toast.success("تم تجهيز تقرير PDF للطباعة والحفظ");
      } else {
        exportReportToExcel(report);
        toast.success("تم تنزيل ملف Excel المنسّق بنجاح");
      }
    } catch {
      toast.error("تعذر تصدير التقرير، يرجى المحاولة مرة أخرى.");
    }
  };

  return (
    <div className="export-report-wrap" ref={wrapRef}>
      <button
        type="button"
        className="secondary export-report-trigger"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Download aria-hidden="true" />
        <span>{label}</span>
        <ChevronDown aria-hidden="true" style={{ width: 15, height: 15 }} />
      </button>

      {open && (
        <div className="export-report-menu" role="menu" aria-label="خيارات تصدير التقرير">
          <button
            type="button"
            role="menuitem"
            className="export-report-item"
            onClick={() => handleExport("pdf")}
          >
            <span className="export-report-icon pdf" aria-hidden="true">
              <FileText />
            </span>
            <span>
              تصدير PDF منسّق
              <small>جاهز للطباعة والحفظ بالهوية</small>
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="export-report-item"
            onClick={() => handleExport("excel")}
          >
            <span className="export-report-icon excel" aria-hidden="true">
              <FileSpreadsheet />
            </span>
            <span>
              تصدير ملف Excel
              <small>جدول منسّق RTL جاهز للتحليل</small>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
