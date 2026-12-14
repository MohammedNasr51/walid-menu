import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type Variant = "up" | "scale" | "fade";

type Props = {
  children: ReactNode;
  className?: string;
  variant?: Variant;
  delay?: number;
};

const revealObserverCallbacks = new WeakMap<Element, () => void>();
let sharedRevealObserver: IntersectionObserver | null = null;

function getSharedRevealObserver(): IntersectionObserver | null {
  if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return null;
  if (!sharedRevealObserver) {
    sharedRevealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const notify = revealObserverCallbacks.get(entry.target);
          revealObserverCallbacks.delete(entry.target);
          sharedRevealObserver?.unobserve(entry.target);
          notify?.();
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -32px 0px" },
    );
  }
  return sharedRevealObserver;
}

function canObserve(): boolean {
  if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return false;
  if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return false;
  }
  return true;
}

export function ScrollReveal({ children, className = "", variant = "up", delay = 0 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(() => !canObserve());

  useEffect(() => {
    if (visible || !canObserve()) return;
    const node = ref.current;
    const observer = getSharedRevealObserver();
    if (!node || !observer) return;

    revealObserverCallbacks.set(node, () => setVisible(true));
    observer.observe(node);
    return () => {
      revealObserverCallbacks.delete(node);
      observer.unobserve(node);
    };
  }, [visible]);

  const style = delay > 0 ? ({ "--reveal-delay": `${delay}ms` } as CSSProperties) : undefined;

  return (
    <div
      ref={ref}
      className={`scroll-reveal reveal-${variant}${visible ? " is-visible" : ""}${className ? ` ${className}` : ""}`}
      style={style}
    >
      {children}
    </div>
  );
}
