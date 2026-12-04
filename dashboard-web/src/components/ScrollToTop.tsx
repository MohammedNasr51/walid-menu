import { useEffect, useState, type CSSProperties } from "react";
import { LuArrowUp as ArrowUp } from "react-icons/lu";

export function ScrollToTop({ label = "العودة إلى الأعلى" }: { label?: string }) {
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const updateProgress = () => {
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
      const nextProgress =
        scrollableHeight > 0
          ? Math.min(100, Math.max(0, (scrollY / scrollableHeight) * 100))
          : 0;
      setProgress(nextProgress);
      setVisible(scrollY > 220);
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
      type="button"
      className={`scroll-to-top${visible ? " visible" : ""}`}
      style={{ "--scroll-progress": `${progress}%` } as CSSProperties}
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label={label}
      title={label}
    >
      <span>
        <ArrowUp aria-hidden="true" />
      </span>
    </button>
  );
}
