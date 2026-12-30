export function isStandalonePwa(win: Window | undefined = typeof window !== "undefined" ? window : undefined): boolean {
  if (!win) return false;
  try {
    const matchMedia = typeof win.matchMedia === "function" ? win.matchMedia.bind(win) : null;
    if (
      matchMedia &&
      (matchMedia("(display-mode: standalone)").matches ||
        matchMedia("(display-mode: fullscreen)").matches ||
        matchMedia("(display-mode: minimal-ui)").matches)
    ) {
      return true;
    }
    const nav = win.navigator as (Navigator & { standalone?: boolean }) | undefined;
    return Boolean(nav?.standalone);
  } catch {
    return false;
  }
}

export function dismissPwaSplash(doc: Pick<Document, "getElementById"> | undefined = typeof document !== "undefined" ? document : undefined, delayMs = 380): void {
  const el = doc?.getElementById("pwa-splash");
  if (!el) return;
  if (delayMs <= 0) {
    el.remove();
    return;
  }
  el.classList.add("is-hidden");
  globalThis.setTimeout(() => {
    el.remove();
  }, delayMs);
}

export function registerOfflineServiceWorker(
  win: Window | undefined = typeof window !== "undefined" ? window : undefined,
): void {
  if (!win || !("serviceWorker" in win.navigator)) return;
  const register = () => {
    win.navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      /* Ignore registration failures in unsupported or private browsing modes. */
    });
  };
  if (win.document.readyState === "complete") {
    register();
  } else {
    win.addEventListener("load", register, { once: true });
  }
}

export function isIosSafari(
  win: Window | undefined = typeof window !== "undefined" ? window : undefined,
): boolean {
  if (!win) return false;
  const ua = win.navigator?.userAgent || "";
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (win.navigator?.platform === "MacIntel" && (win.navigator?.maxTouchPoints ?? 0) > 1);
  if (!isIosDevice) return false;
  const isOtherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return !isOtherIosBrowser && /Safari/i.test(ua);
}
