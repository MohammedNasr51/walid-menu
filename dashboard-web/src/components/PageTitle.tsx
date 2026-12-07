import type { ReactNode } from "react";

export function PageTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return <div className="title"><div><small>{eyebrow}</small><h1>{title}</h1></div>{action}</div>;
}

export function Skeleton() {
  return (
    <div className="dashboard-skeleton" role="status" aria-busy="true" aria-label="جارٍ التحميل...">
      <div className="skeleton-page-head" aria-hidden="true">
        <div className="skeleton-page-titles">
          <div className="skeleton skeleton-title-eyebrow" />
          <div className="skeleton skeleton-title-main" />
        </div>
        <div className="skeleton skeleton-title-btn" />
      </div>
      <div className="skeleton-stat-row" aria-hidden="true">
        {[1, 2, 3, 4].map((item) => (
          <div className="skeleton-stat-card" key={item}>
            <div className="skeleton skeleton-icon-box" />
            <div className="skeleton skeleton-text-sm" />
            <div className="skeleton skeleton-text-lg" />
          </div>
        ))}
      </div>
      <div className="skeleton-panel" aria-hidden="true">
        {[1, 2, 3, 4].map((row) => (
          <div className="skeleton-row" key={row}>
            <div className="skeleton skeleton-row-icon" />
            <div className="skeleton-row-lines">
              <div className="skeleton skeleton-text-md" />
              <div className="skeleton skeleton-text-sm" />
            </div>
            <div className="skeleton skeleton-row-pill" />
          </div>
        ))}
      </div>
    </div>
  );
}
