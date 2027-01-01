import type { ReactNode } from "react";
import type { IconType } from "react-icons";

export type EmptyStateTone = "teal" | "indigo" | "violet" | "amber" | "sky" | "emerald" | "rose" | "slate";

type Props = {
  icon: IconType;
  title: string;
  description?: string;
  tone?: EmptyStateTone;
  compact?: boolean;
  action?: ReactNode;
};

export function EmptyState({
  icon: Icon,
  title,
  description,
  tone = "teal",
  compact = false,
  action,
}: Props) {
  return (
    <div className={`empty-state-box${compact ? " is-compact" : ""}`} role="status">
      <span className={`empty-state-icon tone-${tone}`} aria-hidden="true">
        <Icon />
      </span>
      <strong className="empty-state-title">{title}</strong>
      {description && <p className="empty-state-desc">{description}</p>}
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  );
}
