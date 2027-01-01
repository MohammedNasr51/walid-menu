export type ReportKpi = {
  label: string;
  value: string;
  note?: string;
  tone?: "teal" | "emerald" | "amber" | "rose" | "indigo";
};

export type ReportColumn = {
  header: string;
  align?: "right" | "center" | "left";
  width?: string;
};

export type ReportTable = {
  title?: string;
  columns: ReportColumn[];
  rows: Array<Array<string | number | null | undefined>>;
  emptyText?: string;
};

export type ReportDocument = {
  fileName: string;
  title: string;
  subtitle?: string;
  periodLabel?: string;
  brandName?: string;
  kpis?: ReportKpi[];
  tables: ReportTable[];
  notes?: string[];
};

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeFileName(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "dashboard-report"
  );
}

function formatGeneratedAt(now = new Date()): string {
  return now.toLocaleString("ar-EG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

const KPI_TONE_BORDER: Record<NonNullable<ReportKpi["tone"]>, string> = {
  teal: "#186462",
  emerald: "#1b8c55",
  amber: "#cd914d",
  rose: "#c93b44",
  indigo: "#4c5fd5",
};

/**
 * Builds a complete, self-contained Arabic RTL HTML document styled for
 * high-craft A4 PDF export via the browser's print engine.
 */
export function buildPrintableReportHtml(doc: ReportDocument, now = new Date()): string {
  const brandName = doc.brandName?.trim() || "حلواني وليد الطنطاوي";
  const generatedAt = formatGeneratedAt(now);
  const logoUrl =
    typeof window !== "undefined" && window.location?.origin
      ? `${window.location.origin}/logo.png`
      : "/logo.png";

  const kpisHtml =
    doc.kpis && doc.kpis.length > 0
      ? `
        <section class="kpi-grid">
          ${doc.kpis
            .map((kpi) => {
              const border = KPI_TONE_BORDER[kpi.tone ?? "teal"];
              return `
                <div class="kpi-card" style="border-top-color:${border}">
                  <span class="kpi-label">${escapeHtml(kpi.label)}</span>
                  <strong class="kpi-value">${escapeHtml(kpi.value)}</strong>
                  ${kpi.note ? `<small class="kpi-note">${escapeHtml(kpi.note)}</small>` : ""}
                </div>
              `;
            })
            .join("")}
        </section>
      `
      : "";

  const tablesHtml = doc.tables
    .map((table) => {
      const colHead = table.columns
        .map(
          (col) =>
            `<th style="text-align:${col.align ?? "right"};${col.width ? `width:${col.width};` : ""}">${escapeHtml(col.header)}</th>`,
        )
        .join("");

      const bodyHtml =
        table.rows.length > 0
          ? table.rows
              .map(
                (row) => `
                  <tr>
                    ${table.columns
                      .map((col, idx) => {
                        const cell = row[idx];
                        return `<td style="text-align:${col.align ?? "right"};">${escapeHtml(cell ?? "—")}</td>`;
                      })
                      .join("")}
                  </tr>
                `,
              )
              .join("")
          : `<tr><td colspan="${Math.max(1, table.columns.length)}" class="empty-row">${escapeHtml(table.emptyText || "لا توجد بيانات مسجلة في هذه الفترة.")}</td></tr>`;

      return `
        <section class="report-section">
          ${table.title ? `<h2 class="section-title">${escapeHtml(table.title)}</h2>` : ""}
          <table class="data-table">
            <thead><tr>${colHead}</tr></thead>
            <tbody>${bodyHtml}</tbody>
          </table>
        </section>
      `;
    })
    .join("");

  const notesHtml =
    doc.notes && doc.notes.length > 0
      ? `
        <section class="notes-box">
          <h3>ملاحظات التقرير</h3>
          <ul>
            ${doc.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}
          </ul>
        </section>
      `
      : "";

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.title)} — ${escapeHtml(brandName)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4;
      margin: 13mm 12mm 15mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      margin: 0;
      font-family: 'Cairo', 'Segoe UI', Tahoma, sans-serif;
      color: #102524;
      background: #ffffff;
      font-size: 12px;
      line-height: 1.55;
    }
    .report-header {
      background: linear-gradient(125deg, #0d3635 0%, #165e5b 100%);
      color: #ffffff;
      border-radius: 14px;
      padding: 18px 22px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      border-bottom: 4px solid #cd914d;
      margin-bottom: 18px;
    }
    .brand-block {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-block img {
      width: 48px;
      height: 48px;
      object-fit: contain;
      background: #ffffff;
      border-radius: 12px;
      padding: 4px;
    }
    .brand-eyebrow {
      font-size: 11px;
      font-weight: 700;
      color: #f3ce92;
      margin: 0 0 2px;
    }
    .report-header h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
      color: #ffffff;
    }
    .report-subtitle {
      margin: 2px 0 0;
      font-size: 11.5px;
      color: #d6ebe7;
    }
    .meta-block {
      text-align: left;
      font-size: 11px;
      color: #e4f3f0;
      line-height: 1.7;
      white-space: nowrap;
    }
    .meta-pill {
      display: inline-block;
      background: rgba(255, 255, 255, 0.14);
      border: 1px solid rgba(243, 206, 146, 0.45);
      color: #fff6e6;
      border-radius: 999px;
      padding: 2px 10px;
      font-weight: 700;
      margin-bottom: 4px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi-card {
      background: #f6faf9;
      border: 1px solid #d0dfda;
      border-top: 3px solid #186462;
      border-radius: 10px;
      padding: 10px 12px;
      break-inside: avoid;
    }
    .kpi-label {
      display: block;
      font-size: 11px;
      font-weight: 700;
      color: #425a57;
    }
    .kpi-value {
      display: block;
      font-size: 18px;
      font-weight: 800;
      color: #0e2423;
      margin-top: 2px;
      font-variant-numeric: tabular-nums;
    }
    .kpi-note {
      display: block;
      font-size: 10px;
      color: #556d6a;
      margin-top: 2px;
    }
    .report-section {
      margin-bottom: 18px;
    }
    .section-title {
      margin: 0 0 8px;
      font-size: 14px;
      font-weight: 800;
      color: #103f3e;
      padding-right: 10px;
      border-right: 3px solid #cd914d;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #c9d8d3;
      border-radius: 8px;
      overflow: hidden;
      font-size: 11px;
    }
    .data-table thead {
      display: table-header-group;
    }
    .data-table thead th {
      background: #103f3e;
      color: #ffffff;
      font-weight: 700;
      padding: 8px 9px;
      border-bottom: 2px solid #cd914d;
      white-space: nowrap;
    }
    .data-table tbody td {
      padding: 7px 9px;
      border-bottom: 1px solid #dce6e3;
      color: #152b2a;
      vertical-align: top;
      word-break: break-word;
    }
    .data-table tbody tr:nth-child(even) {
      background: #f7fbfa;
    }
    .data-table tbody tr {
      break-inside: avoid;
    }
    .empty-row {
      text-align: center !important;
      color: #5c726f !important;
      padding: 18px !important;
      font-weight: 600;
    }
    .notes-box {
      margin-top: 14px;
      padding: 10px 14px;
      border-radius: 10px;
      border: 1px solid #d5e2de;
      background: #f9fbfa;
      break-inside: avoid;
    }
    .notes-box h3 {
      margin: 0 0 6px;
      font-size: 12px;
      color: #103f3e;
    }
    .notes-box ul {
      margin: 0;
      padding-right: 18px;
      color: #3f5754;
      font-size: 11px;
    }
    .report-footer {
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px solid #d3e0dc;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #586f6c;
    }
  </style>
</head>
<body>
  <header class="report-header">
    <div class="brand-block">
      <img src="${escapeHtml(logoUrl)}" alt="" onerror="this.style.display='none'" />
      <div>
        <p class="brand-eyebrow">${escapeHtml(brandName)} · لوحة التحكم</p>
        <h1>${escapeHtml(doc.title)}</h1>
        ${doc.subtitle ? `<p class="report-subtitle">${escapeHtml(doc.subtitle)}</p>` : ""}
      </div>
    </div>
    <div class="meta-block">
      ${doc.periodLabel ? `<div class="meta-pill">${escapeHtml(doc.periodLabel)}</div><br/>` : ""}
      <span>تاريخ الإصدار: ${escapeHtml(generatedAt)}</span>
    </div>
  </header>

  ${kpisHtml}
  ${tablesHtml}
  ${notesHtml}

  <footer class="report-footer">
    <span>${escapeHtml(brandName)} — تقرير رسمي من لوحة التحكم</span>
    <span>تم التوليد في ${escapeHtml(generatedAt)}</span>
  </footer>
</body>
</html>`;
}

/**
 * Opens a hidden iframe with the print-styled report and triggers the browser's
 * native Print / Save as PDF dialog (preserving 100% Arabic shaping & styling).
 */
export function exportReportToPdf(doc: ReportDocument): void {
  const html = buildPrintableReportHtml(doc);
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const docEl = win?.document;
  if (!win || !docEl) {
    document.body.removeChild(iframe);
    return;
  }

  docEl.open();
  docEl.write(html);
  docEl.close();

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 600);
  };

  const triggerPrint = () => {
    try {
      win.focus();
      win.print();
    } finally {
      cleanup();
    }
  };

  // Wait briefly for Cairo font & logo to settle before printing
  const fontsReady = (docEl as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready;
  if (fontsReady) {
    Promise.race([fontsReady, new Promise((resolve) => window.setTimeout(resolve, 1200))])
      .then(() => window.setTimeout(triggerPrint, 120))
      .catch(() => triggerPrint());
  } else {
    window.setTimeout(triggerPrint, 350);
  }
}

/**
 * Builds a rich, styled Arabic-RTL Excel workbook (.xls HTML-Excel format)
 * with branded title banner, KPI summary cards, styled teal headers, zebra rows,
 * crisp borders, and UTF-8 BOM for flawless Arabic opening in Microsoft Excel.
 */
export function buildExcelWorkbookHtml(doc: ReportDocument, now = new Date()): string {
  const brandName = doc.brandName?.trim() || "حلواني وليد الطنطاوي";
  const generatedAt = formatGeneratedAt(now);
  const maxCols = Math.max(
    4,
    ...doc.tables.map((t) => t.columns.length),
  );

  const kpiRowsHtml =
    doc.kpis && doc.kpis.length > 0
      ? `
        <tr><td colspan="${maxCols}" style="height:8px;border:none;"></td></tr>
        <tr>
          <td colspan="${maxCols}" style="background:#edf5f3;color:#103f3e;font-weight:bold;font-size:13pt;padding:8px;border:1px solid #bfd3ce;">
            ملخص المؤشرات الرئيسية
          </td>
        </tr>
        ${doc.kpis
          .map(
            (kpi) => `
              <tr>
                <td colspan="2" style="background:#f7fbfa;font-weight:bold;color:#274442;padding:6px 10px;border:1px solid #cfe0db;">${escapeHtml(kpi.label)}</td>
                <td style="background:#ffffff;font-weight:bold;color:#103f3e;font-size:12pt;padding:6px 10px;border:1px solid #cfe0db;text-align:center;">${escapeHtml(kpi.value)}</td>
                <td colspan="${Math.max(1, maxCols - 3)}" style="background:#ffffff;color:#4f6865;padding:6px 10px;border:1px solid #cfe0db;">${escapeHtml(kpi.note ?? "")}</td>
              </tr>
            `,
          )
          .join("")}
      `
      : "";

  const tablesHtml = doc.tables
    .map((table) => {
      const colSpan = Math.max(1, table.columns.length);
      const titleRow = table.title
        ? `
          <tr><td colspan="${maxCols}" style="height:10px;border:none;"></td></tr>
          <tr>
            <td colspan="${colSpan}" style="background:#f4ece0;color:#7a4b14;font-weight:bold;font-size:12.5pt;padding:8px 10px;border:1px solid #dfc59e;">
              ${escapeHtml(table.title)}
            </td>
          </tr>
        `
        : `<tr><td colspan="${maxCols}" style="height:10px;border:none;"></td></tr>`;

      const headerRow = `
        <tr>
          ${table.columns
            .map(
              (col) =>
                `<th style="background:#103f3e;color:#ffffff;font-weight:bold;padding:9px 10px;border:1px solid #0b2d2c;text-align:${col.align ?? "right"};">${escapeHtml(col.header)}</th>`,
            )
            .join("")}
        </tr>
      `;

      const bodyRows =
        table.rows.length > 0
          ? table.rows
              .map(
                (row, rIdx) => `
                  <tr>
                    ${table.columns
                      .map((col, cIdx) => {
                        const bg = rIdx % 2 === 1 ? "#f5faf8" : "#ffffff";
                        const raw = row[cIdx];
                        const isNumeric = typeof raw === "number";
                        return `<td style="background:${bg};color:#102524;padding:7px 10px;border:1px solid #d2e0dc;text-align:${col.align ?? "right"};${isNumeric ? "mso-number-format:'#,##0.##';" : "mso-number-format:'\\@';"}">${escapeHtml(raw ?? "—")}</td>`;
                      })
                      .join("")}
                  </tr>
                `,
              )
              .join("")
          : `<tr><td colspan="${colSpan}" style="text-align:center;color:#5a706d;padding:12px;border:1px solid #d2e0dc;">${escapeHtml(table.emptyText || "لا توجد بيانات")}</td></tr>`;

      return `${titleRow}${headerRow}${bodyRows}`;
    })
    .join("");

  return `\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40" dir="rtl" lang="ar">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <!--[if gte mso 9]>
  <xml>
    <x:ExcelWorkbook>
      <x:ExcelWorksheets>
        <x:ExcelWorksheet>
          <x:Name>${escapeHtml(doc.title.slice(0, 30))}</x:Name>
          <x:WorksheetOptions>
            <x:DisplayRightToLeft/>
            <x:DisplayGridlines/>
          </x:WorksheetOptions>
        </x:ExcelWorksheet>
      </x:ExcelWorksheets>
    </x:ExcelWorkbook>
  </xml>
  <![endif]-->
  <style>
    body, table, td, th {
      font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif;
      font-size: 11pt;
    }
    table {
      border-collapse: collapse;
    }
  </style>
</head>
<body>
  <table>
    <tr>
      <td colspan="${maxCols}" style="background:#103f3e;color:#ffffff;font-size:16pt;font-weight:bold;padding:14px 12px;border:1px solid #103f3e;">
        ${escapeHtml(brandName)} — ${escapeHtml(doc.title)}
      </td>
    </tr>
    <tr>
      <td colspan="${maxCols}" style="background:#cd914d;color:#102524;font-size:10.5pt;font-weight:bold;padding:6px 12px;border:1px solid #b87e3c;">
        ${doc.periodLabel ? `الفترة: ${escapeHtml(doc.periodLabel)}  |  ` : ""}تاريخ التصدير: ${escapeHtml(generatedAt)}${doc.subtitle ? `  |  ${escapeHtml(doc.subtitle)}` : ""}
      </td>
    </tr>
    ${kpiRowsHtml}
    ${tablesHtml}
  </table>
</body>
</html>`;
}

export function exportReportToExcel(doc: ReportDocument): void {
  const html = buildExcelWorkbookHtml(doc);
  const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const todayStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `${sanitizeFileName(doc.fileName)}-${todayStamp}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
