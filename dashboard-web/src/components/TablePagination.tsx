type PageToken = number | "ellipsis-start" | "ellipsis-end";

export function buildPaginationTokens(currentPage: number, totalPages: number): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const safeCurrent = Math.max(1, Math.min(totalPages, currentPage));
  const tokens: PageToken[] = [1];

  let windowStart = Math.max(2, safeCurrent - 1);
  let windowEnd = Math.min(totalPages - 1, safeCurrent + 1);

  if (safeCurrent <= 3) {
    windowStart = 2;
    windowEnd = 4;
  } else if (safeCurrent >= totalPages - 2) {
    windowStart = totalPages - 3;
    windowEnd = totalPages - 1;
  }

  if (windowStart > 2) {
    tokens.push("ellipsis-start");
  }
  for (let p = windowStart; p <= windowEnd; p += 1) {
    tokens.push(p);
  }
  if (windowEnd < totalPages - 1) {
    tokens.push("ellipsis-end");
  }

  tokens.push(totalPages);
  return tokens;
}

type TablePaginationProps = {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemLabel?: string;
  disabled?: boolean;
  onPageChange: (page: number) => void;
};

export function TablePagination({
  currentPage,
  totalPages,
  totalItems,
  itemLabel = "عنصر",
  disabled = false,
  onPageChange,
}: TablePaginationProps) {
  if (totalPages <= 1) return null;

  const safeCurrent = Math.max(1, Math.min(totalPages, currentPage));
  const tokens = buildPaginationTokens(safeCurrent, totalPages);

  return (
    <div className="table-pagination">
      <span className="table-pagination-info">
        صفحة {safeCurrent} من {totalPages} · إجمالي {totalItems} {itemLabel}
      </span>
      <div className="table-pagination-controls" role="navigation" aria-label="التنقل بين الصفحات">
        <button
          type="button"
          className="secondary small-button"
          disabled={safeCurrent <= 1 || disabled}
          onClick={() => onPageChange(Math.max(1, safeCurrent - 1))}
        >
          السابق
        </button>

        <div className="table-pagination-pages">
          {tokens.map((token) =>
            typeof token === "number" ? (
              <button
                key={token}
                type="button"
                className={`table-pagination-page${token === safeCurrent ? " is-active" : ""}`}
                aria-current={token === safeCurrent ? "page" : undefined}
                aria-label={`صفحة ${token}`}
                disabled={disabled}
                onClick={() => {
                  if (token !== safeCurrent) onPageChange(token);
                }}
              >
                {token}
              </button>
            ) : (
              <span key={token} className="table-pagination-ellipsis" aria-hidden="true">
                …
              </span>
            ),
          )}
        </div>

        <button
          type="button"
          className="secondary small-button"
          disabled={safeCurrent >= totalPages || disabled}
          onClick={() => onPageChange(Math.min(totalPages, safeCurrent + 1))}
        >
          التالي
        </button>
      </div>
    </div>
  );
}
