import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { isIosSafari } from "../pwa";
import { PwaInstallPrompt } from "./PwaInstallPrompt";

describe("PwaInstallPrompt & iOS Safari detection", () => {
  it("renders nothing during SSR / before install prompt fires", () => {
    const html = renderToStaticMarkup(<PwaInstallPrompt language="ar" businessName="حلواني وليد" />);
    expect(html).toBe("");
  });

  it("detects iPhone/iPad Safari and excludes Chrome on iOS", () => {
    const iphoneSafari = {
      navigator: {
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        platform: "iPhone",
        maxTouchPoints: 5,
      },
    } as unknown as Window;
    const iphoneChrome = {
      navigator: {
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1",
        platform: "iPhone",
        maxTouchPoints: 5,
      },
    } as unknown as Window;

    expect(isIosSafari(iphoneSafari)).toBe(true);
    expect(isIosSafari(iphoneChrome)).toBe(false);
  });
});
