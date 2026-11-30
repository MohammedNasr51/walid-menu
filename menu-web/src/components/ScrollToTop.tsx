import { useEffect, useState } from "react";
import { LuArrowUp as ArrowUp } from "react-icons/lu";

export function ScrollToTop({ label }: { label: string }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const updateProgress = () => {
      const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
      const nextProgress = scrollableHeight > 0
        ? Math.min(100, Math.max(0, (window.scrollY / scrollableHeight) * 100))
        : 0;
      setProgress(nextProgress);
    };

    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);
    return () => {
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
    };
  }, []);

  return (
    <button
      className={`scroll-to-top ${progress > 3 ? "visible" : ""}`}
      style={{ "--scroll-progress": `${progress}%` } as React.CSSProperties}
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label={label}
      title={`${label} · ${Math.round(progress)}%`}
    >
      <span><ArrowUp aria-hidden="true" /></span>
    </button>
  );
}
