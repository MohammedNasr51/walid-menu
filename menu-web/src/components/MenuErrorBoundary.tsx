import { Component, type ErrorInfo, type ReactNode } from "react";
import { LuRotateCcw as RotateCcw } from "react-icons/lu";
import { dismissPwaSplash } from "../pwa";

type Props = {
  children: ReactNode;
};

type State = {
  hasError: boolean;
};

function clearStaleMenuCaches(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith("waleed-menu-cache-")) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    /* Ignore storage access errors. */
  }
}

export class MenuErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    clearStaleMenuCaches();
    if (typeof document !== "undefined") {
      dismissPwaSplash(document, 0);
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isEn = typeof document !== "undefined" && document.documentElement.lang === "en";
    const theme = typeof document !== "undefined" ? document.documentElement.dataset.theme || "light" : "light";

    return (
      <main className="center" dir={isEn ? "ltr" : "rtl"} data-theme={theme}>
        <div className="menu-error-card" role="alert">
          <img src="/logo.png" alt="" width={96} height={96} />
          <h1>{isEn ? "Something went wrong" : "تعذر عرض المنيو حاليًا"}</h1>
          <p>
            {isEn
              ? "The menu may have just been updated. Reload the page to continue."
              : "ربما تم تحديث المنيو مؤخرًا. أعد تحميل الصفحة للمتابعة."}
          </p>
          <button
            type="button"
            onClick={() => {
              clearStaleMenuCaches();
              if (typeof window !== "undefined") window.location.reload();
            }}
          >
            <RotateCcw aria-hidden="true" />
            <span>{isEn ? "Reload page" : "إعادة تحميل الصفحة"}</span>
          </button>
        </div>
      </main>
    );
  }
}
