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
