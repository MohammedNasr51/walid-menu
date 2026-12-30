import { useEffect, useState } from "react";
import { LuDownload as Download, LuShare as ShareIcon, LuX as X } from "react-icons/lu";
import { isIosSafari, isStandalonePwa } from "../pwa";
import type { Language } from "../types";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const SESSION_DISMISS_KEY = "waleed-pwa-install-dismissed";

function wasDismissedThisSession(): boolean {
  try {
    return sessionStorage.getItem(SESSION_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function markDismissedThisSession(): void {
  try {
    sessionStorage.setItem(SESSION_DISMISS_KEY, "1");
  } catch {
    /* Ignore storage errors. */
  }
}

type Props = {
  language: Language;
  logo?: string;
  businessName?: string;
};

export function PwaInstallPrompt({ language, logo, businessName }: Props) {
  const ar = language === "ar";
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosGuide, setIosGuide] = useState(false);
  const [visible, setVisible] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isStandalonePwa(window) || wasDismissedThisSession()) return;

    let showTimer: number | undefined;
    const scheduleShow = () => {
      if (showTimer !== undefined) window.clearTimeout(showTimer);
      showTimer = window.setTimeout(() => setVisible(true), 2200);
    };

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      if (wasDismissedThisSession()) return;
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setIosGuide(false);
      scheduleShow();
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIosGuide(false);
      setVisible(false);
      markDismissedThisSession();
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    if (isIosSafari(window)) {
      setIosGuide(true);
      scheduleShow();
    }

    return () => {
      if (showTimer !== undefined) window.clearTimeout(showTimer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (!visible || (!deferredPrompt && !iosGuide)) return null;

  const dismiss = () => {
    markDismissedThisSession();
    setVisible(false);
  };

  const handleInstall = async () => {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        markDismissedThisSession();
        setVisible(false);
      }
      setDeferredPrompt(null);
    } catch {
      /* Ignore prompt errors. */
    } finally {
      setInstalling(false);
    }
  };

  return (
    <aside
      className="pwa-install-banner"
      role="region"
      aria-label={ar ? "تثبيت تطبيق المنيو" : "Install menu app"}
      dir={ar ? "rtl" : "ltr"}
    >
      <div className="pwa-install-inner">
        <button
          type="button"
          className="pwa-install-close"
          onClick={dismiss}
          aria-label={ar ? "إغلاق" : "Dismiss"}
        >
          <X aria-hidden="true" />
        </button>
        <img className="pwa-install-logo" src={logo || "/logo.png"} alt="" width={46} height={46} />
        <div className="pwa-install-copy">
          <em className="pwa-install-kicker">{ar ? "تطبيق المنيو" : "Menu App"}</em>
          <strong>
            {ar
              ? `ثبّت تطبيق ${businessName || "المنيو"}`
              : `Install ${businessName || "Menu"} App`}
          </strong>
          {iosGuide ? (
            <span>
              <ShareIcon className="pwa-install-inline-icon" aria-hidden="true" />
              {ar
                ? "اضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية»"
                : "Tap Share, then “Add to Home Screen”"}
            </span>
          ) : (
            <span>
              {ar
                ? "وصول أسرع ويعمل حتى بدون إنترنت"
                : "Faster access — works offline too"}
            </span>
          )}
        </div>
        {!iosGuide && (
          <button
            type="button"
            className="pwa-install-btn"
            onClick={handleInstall}
            disabled={installing}
          >
            <Download aria-hidden="true" />
            <span>{ar ? "تثبيت" : "Install"}</span>
          </button>
        )}
      </div>
    </aside>
  );
}
