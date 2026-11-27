import type { ReactNode } from "react";

export function PageTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return <div className="title"><div><small>{eyebrow}</small><h1>{title}</h1></div>{action}</div>;
}

export function Skeleton() {
  return <div className="skeleton" />;
}
