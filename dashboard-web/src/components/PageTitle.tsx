import type { ReactNode } from "react";

export type SkeletonVariant =
  | "default"
  | "overview"
  | "table"
  | "orders"
  | "analytics"
  | "feedback"
  | "branding"
  | "settings"
  | "offers"
  | "staff"
  | "roles"
  | "audit"
  | "qr";

export function PageTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return <div className="title"><div><small>{eyebrow}</small><h1>{title}</h1></div>{action}</div>;
}

export function Skeleton({
  variant = "default",
  withHeader = false,
}: {
  variant?: SkeletonVariant;
  withHeader?: boolean;
}) {
  const headerBlock = withHeader ? (
    <div className="skeleton-page-head" aria-hidden="true">
      <div className="skeleton-page-titles">
        <div className="skeleton skeleton-title-eyebrow" />
        <div className="skeleton skeleton-title-main" />
      </div>
      <div className="skeleton skeleton-title-btn" />
    </div>
  ) : null;

  if (variant === "table") {
    return (
      <div className="skeleton-table-rows" role="status" aria-busy="true" aria-label="جارٍ تحميل العناصر...">
        {[1, 2, 3, 4, 5].map((row) => (
          <div className="tr skeleton-tr" key={row} aria-hidden="true">
            <span className="item">
              <div className="skeleton skeleton-row-icon" />
              <div className="skeleton-row-lines">
                <div className="skeleton skeleton-text-md" />
                <div className="skeleton skeleton-text-sm" />
              </div>
            </span>
            <span><div className="skeleton skeleton-cell-md" /></span>
            <span><div className="skeleton skeleton-row-pill" /></span>
            <span className="skeleton-actions-cell">
              <div className="skeleton skeleton-action-dot" />
              <div className="skeleton skeleton-action-dot" />
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`dashboard-skeleton skeleton-variant-${variant}`} role="status" aria-busy="true" aria-label="جارٍ التحميل...">
      {headerBlock}

      {variant === "overview" && (
        <>
          <div className="skeleton-stat-row" aria-hidden="true">
            {[1, 2, 3, 4].map((item) => (
              <div className="skeleton-stat-card" key={item}>
                <div className="skeleton skeleton-icon-box" />
                <div className="skeleton skeleton-text-sm" />
                <div className="skeleton skeleton-text-lg" />
              </div>
            ))}
          </div>
          <div className="skeleton-two-col" aria-hidden="true">
            <div className="skeleton-panel skeleton-chart-box">
              <div className="skeleton-row-head">
                <div className="skeleton skeleton-text-md" />
                <div className="skeleton skeleton-row-pill" />
              </div>
              <div className="skeleton-bars">
                {[38, 66, 52, 84, 60, 74, 46].map((h, i) => (
                  <div className="skeleton" key={i} style={{ height: `${h}%` }} />
                ))}
              </div>
            </div>
            <div className="skeleton-panel skeleton-donut-box">
              <div className="skeleton skeleton-text-md" />
              <div className="skeleton skeleton-donut-ring" />
              <div className="skeleton-chip-row">
                <div className="skeleton skeleton-chip" />
                <div className="skeleton skeleton-chip" />
              </div>
            </div>
          </div>
        </>
      )}

      {variant === "orders" && (
        <>
          <div className="skeleton-stat-row" aria-hidden="true">
            {[1, 2, 3, 4].map((item) => (
              <div className="skeleton-stat-card" key={item}>
                <div className="skeleton skeleton-icon-box" />
                <div className="skeleton skeleton-text-sm" />
                <div className="skeleton skeleton-text-lg" />
              </div>
            ))}
          </div>
          <div className="skeleton-toolbar-bar" aria-hidden="true">
            <div className="skeleton skeleton-search-slot" />
            <div className="skeleton-chip-row">
              <div className="skeleton skeleton-chip" />
              <div className="skeleton skeleton-chip" />
              <div className="skeleton skeleton-chip" />
            </div>
          </div>
          <div className="skeleton-card-stack" aria-hidden="true">
            {[1, 2, 3].map((ticket) => (
              <div className="skeleton-panel skeleton-ticket" key={ticket}>
                <div className="skeleton-row-head">
                  <div className="skeleton-actor-stub">
                    <div className="skeleton skeleton-row-icon" />
                    <div className="skeleton-row-lines">
                      <div className="skeleton skeleton-text-md" />
                      <div className="skeleton skeleton-text-sm" />
                    </div>
                  </div>
                  <div className="skeleton skeleton-row-pill" />
                </div>
                <div className="skeleton-row">
                  <div className="skeleton skeleton-chip" />
                  <div className="skeleton-row-lines">
                    <div className="skeleton skeleton-text-md" />
                  </div>
                  <div className="skeleton skeleton-cell-sm" />
                </div>
                <div className="skeleton-row-head">
                  <div className="skeleton skeleton-text-lg" style={{ width: 96 }} />
                  <div className="skeleton-chip-row">
                    <div className="skeleton skeleton-btn-sm" />
                    <div className="skeleton skeleton-btn-sm" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {variant === "analytics" && (
        <>
          <div className="skeleton-panel skeleton-health-banner" aria-hidden="true">
            <div className="skeleton skeleton-row-icon" />
            <div className="skeleton-row-lines">
              <div className="skeleton skeleton-text-md" />
              <div className="skeleton skeleton-text-sm" style={{ width: "68%" }} />
            </div>
            <div className="skeleton skeleton-row-pill" />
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
          <div className="skeleton-panel skeleton-chart-box" aria-hidden="true">
            <div className="skeleton-row-head">
              <div className="skeleton skeleton-text-md" />
              <div className="skeleton-chip-row">
                <div className="skeleton skeleton-chip" />
                <div className="skeleton skeleton-chip" />
              </div>
            </div>
            <div className="skeleton-bars">
              {[42, 70, 56, 90, 62, 78, 48, 82, 54].map((h, i) => (
                <div className="skeleton" key={i} style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
          <div className="skeleton-two-col equal" aria-hidden="true">
            {[1, 2].map((col) => (
              <div className="skeleton-panel" key={col}>
                <div className="skeleton skeleton-text-md" />
                {[1, 2, 3].map((row) => (
                  <div className="skeleton-row" key={row}>
                    <div className="skeleton-row-lines">
                      <div className="skeleton skeleton-text-md" />
                    </div>
                    <div className="skeleton skeleton-row-pill" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      {variant === "feedback" && (
        <>
          <div className="skeleton-stat-row cols-3" aria-hidden="true">
            {[1, 2, 3].map((item) => (
              <div className="skeleton-stat-card" key={item}>
                <div className="skeleton skeleton-icon-box" />
                <div className="skeleton skeleton-text-sm" />
                <div className="skeleton skeleton-text-lg" />
              </div>
            ))}
          </div>
          <div className="skeleton-panel skeleton-chart-box compact" aria-hidden="true">
            <div className="skeleton skeleton-text-md" />
            <div className="skeleton-bars">
              {[82, 46, 28].map((h, i) => (
                <div className="skeleton" key={i} style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
          <div className="skeleton-card-stack" aria-hidden="true">
            {[1, 2, 3].map((card) => (
              <div className="skeleton-panel skeleton-ticket" key={card}>
                <div className="skeleton-row-head">
                  <div className="skeleton skeleton-row-pill" />
                  <div className="skeleton skeleton-btn-sm" />
                </div>
                <div className="skeleton skeleton-text-md" style={{ width: "86%" }} />
                <div className="skeleton skeleton-text-sm" style={{ width: "44%" }} />
              </div>
            ))}
          </div>
        </>
      )}

      {variant === "branding" && (
        <div className="skeleton-two-col branding-split" aria-hidden="true">
          <div className="skeleton-panel skeleton-form-panel">
            <div className="skeleton skeleton-text-md" />
            <div className="skeleton-field-pair">
              <div className="skeleton skeleton-input-box" />
              <div className="skeleton skeleton-input-box" />
            </div>
            <div className="skeleton-field-pair">
              <div className="skeleton skeleton-input-box" />
              <div className="skeleton skeleton-input-box" />
            </div>
            <div className="skeleton skeleton-upload-box" />
            <div className="skeleton-swatch-row">
              {[1, 2, 3, 4].map((s) => (
                <div className="skeleton skeleton-swatch" key={s} />
              ))}
            </div>
            <div className="skeleton skeleton-btn-wide" />
          </div>
          <div className="skeleton-panel skeleton-phone-preview">
            <div className="skeleton skeleton-phone-hero" />
            <div className="skeleton skeleton-text-md" />
            <div className="skeleton skeleton-text-sm" />
            <div className="skeleton-phone-cards">
              <div className="skeleton skeleton-phone-card" />
              <div className="skeleton skeleton-phone-card" />
            </div>
          </div>
        </div>
      )}

      {variant === "settings" && (
        <div className="skeleton-two-col equal" aria-hidden="true">
          <div className="skeleton-card-stack">
            {[1, 2].map((panel) => (
              <div className="skeleton-panel skeleton-form-panel" key={panel}>
                <div className="skeleton-row-head">
                  <div className="skeleton-actor-stub">
                    <div className="skeleton skeleton-row-icon" />
                    <div className="skeleton-row-lines">
                      <div className="skeleton skeleton-text-md" />
                      <div className="skeleton skeleton-text-sm" />
                    </div>
                  </div>
                  <div className="skeleton skeleton-row-pill" />
                </div>
                <div className="skeleton skeleton-input-box" />
                <div className="skeleton skeleton-input-box" />
                <div className="skeleton skeleton-btn-sm" />
              </div>
            ))}
          </div>
          <div className="skeleton-panel skeleton-form-panel">
            <div className="skeleton-actor-stub">
              <div className="skeleton skeleton-row-icon" />
              <div className="skeleton-row-lines">
                <div className="skeleton skeleton-text-md" />
                <div className="skeleton skeleton-text-sm" />
              </div>
            </div>
            <div className="skeleton-chip-row">
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <div className="skeleton skeleton-day-chip" key={d} />
              ))}
            </div>
            <div className="skeleton-field-pair">
              <div className="skeleton skeleton-input-box" />
              <div className="skeleton skeleton-input-box" />
            </div>
            <div className="skeleton skeleton-input-box" />
            <div className="skeleton skeleton-btn-wide" />
          </div>
        </div>
      )}

      {variant === "offers" && (
        <div className="skeleton-card-stack" aria-hidden="true">
          {[1, 2, 3].map((card) => (
            <div className="skeleton-panel skeleton-ticket" key={card}>
              <div className="skeleton-row-head">
                <div className="skeleton-row-lines">
                  <div className="skeleton skeleton-text-md" />
                  <div className="skeleton skeleton-text-sm" style={{ width: "54%" }} />
                </div>
                <div className="skeleton-chip-row">
                  <div className="skeleton skeleton-row-pill" />
                  <div className="skeleton skeleton-chip" />
                </div>
              </div>
              <div className="skeleton-chip-row">
                <div className="skeleton skeleton-chip" />
                <div className="skeleton skeleton-chip" />
              </div>
              <div className="skeleton-row-head">
                <div className="skeleton skeleton-text-lg" style={{ width: 92 }} />
                <div className="skeleton-chip-row">
                  <div className="skeleton skeleton-action-dot" />
                  <div className="skeleton skeleton-action-dot" />
                  <div className="skeleton skeleton-action-dot" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {variant === "staff" && (
        <div className="skeleton-card-stack" aria-hidden="true">
          {[1, 2, 3].map((member) => (
            <div className="skeleton-panel skeleton-ticket" key={member}>
              <div className="skeleton-row-head">
                <div className="skeleton-actor-stub">
                  <div className="skeleton skeleton-avatar-circle" />
                  <div className="skeleton-row-lines">
                    <div className="skeleton skeleton-text-md" />
                    <div className="skeleton skeleton-text-sm" />
                  </div>
                </div>
                <div className="skeleton-chip-row">
                  <div className="skeleton skeleton-row-pill" />
                  <div className="skeleton skeleton-chip" />
                </div>
              </div>
              <div className="skeleton-chip-row">
                <div className="skeleton skeleton-btn-sm" />
                <div className="skeleton skeleton-btn-sm" />
              </div>
            </div>
          ))}
        </div>
      )}

      {variant === "roles" && (
        <div className="skeleton-card-stack" aria-hidden="true">
          {[1, 2, 3].map((role) => (
            <div className="skeleton-panel skeleton-ticket" key={role}>
              <div className="skeleton-row-head">
                <div className="skeleton-actor-stub">
                  <div className="skeleton skeleton-row-icon" />
                  <div className="skeleton-row-lines">
                    <div className="skeleton skeleton-text-md" />
                    <div className="skeleton skeleton-text-sm" />
                  </div>
                </div>
                <div className="skeleton skeleton-row-pill" />
              </div>
              <div className="skeleton-chip-row">
                <div className="skeleton skeleton-chip" />
                <div className="skeleton skeleton-chip" />
                <div className="skeleton skeleton-chip" />
                <div className="skeleton skeleton-chip" />
              </div>
            </div>
          ))}
        </div>
      )}

      {variant === "audit" && (
        <div className="skeleton-card-stack" aria-hidden="true">
          {[1, 2, 3, 4].map((entry) => (
            <div className="skeleton-panel skeleton-ticket" key={entry}>
              <div className="skeleton-row-head">
                <div className="skeleton-actor-stub">
                  <div className="skeleton skeleton-row-icon" />
                  <div className="skeleton-row-lines">
                    <div className="skeleton skeleton-text-md" style={{ width: "62%" }} />
                    <div className="skeleton-chip-row">
                      <div className="skeleton skeleton-chip" />
                      <div className="skeleton skeleton-text-sm" style={{ width: 96 }} />
                    </div>
                  </div>
                </div>
                <div className="skeleton skeleton-row-pill" />
              </div>
            </div>
          ))}
        </div>
      )}

      {variant === "qr" && (
        <div className="qr skeleton-qr-grid" aria-hidden="true">
          <section>
            <div className="skeleton skeleton-qr-square" />
            <h2>امسح لعرض المنيو</h2>
            <p>ضع الرمز على الطاولات والمطبوعات.</p>
          </section>
          <article>
            <h3>رابط المنيو العامة</h3>
            <div className="skeleton skeleton-input-box" />
            <div className="skeleton skeleton-btn-wide" />
            <div className="skeleton skeleton-btn-wide" />
          </article>
        </div>
      )}

      {variant === "default" && (
        <>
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
        </>
      )}
    </div>
  );
}
