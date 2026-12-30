import { afterEach, describe, expect, it, vi } from "vitest";
import { dismissPwaSplash, isStandalonePwa, registerOfflineServiceWorker } from "./pwa";

describe("PWA standalone splash helpers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("detects standalone display-mode via matchMedia", () => {
    const fakeWin = {
      matchMedia: (query: string) => ({ matches: query === "(display-mode: standalone)" }),
      navigator: {},
    } as unknown as Window;
    expect(isStandalonePwa(fakeWin)).toBe(true);
  });

  it("detects iOS Safari navigator.standalone", () => {
    const fakeWin = {
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: true },
    } as unknown as Window;
    expect(isStandalonePwa(fakeWin)).toBe(true);
  });

  it("returns false in regular browser tabs", () => {
    const fakeWin = {
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: false },
    } as unknown as Window;
    expect(isStandalonePwa(fakeWin)).toBe(false);
  });

  it("dismisses and removes #pwa-splash smoothly", () => {
    vi.useFakeTimers();
    const classes = new Set<string>();
    const remove = vi.fn();
    const fakeEl = {
      classList: {
        add: (cls: string) => classes.add(cls),
      },
      remove,
    };
    const fakeDoc = {
      getElementById: (id: string) => (id === "pwa-splash" ? (fakeEl as unknown as HTMLElement) : null),
    };

    dismissPwaSplash(fakeDoc, 380);
    expect(classes.has("is-hidden")).toBe(true);
    expect(remove).not.toHaveBeenCalled();

    vi.advanceTimersByTime(400);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("registers /sw.js immediately when the document is already loaded", () => {
    const register = vi.fn().mockResolvedValue(undefined);
    const fakeWin = {
      document: { readyState: "complete" },
      navigator: { serviceWorker: { register } },
      addEventListener: vi.fn(),
    } as unknown as Window;

    registerOfflineServiceWorker(fakeWin);
    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
  });
});
