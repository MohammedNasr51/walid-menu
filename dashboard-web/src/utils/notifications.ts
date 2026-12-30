export type DashboardNotificationType = "order" | "feedback" | "audit";

export interface DashboardNotificationEvent {
  id: string;
  type: DashboardNotificationType;
  title: string;
  body: string;
  targetPage: "orders" | "feedback" | "audit-logs";
  entityId?: string;
  createdAt: string;
}

export interface NotificationSummary {
  pendingOrdersCount: number;
  latestOrderAt: string | null;
  totalFeedbackCount: number;
  latestFeedbackAt: string | null;
  latestAuditAt?: string | null;
  events?: DashboardNotificationEvent[];
}

const SOUND_PREF_KEY = "dashboard-notif-sound-v1";
const DESKTOP_PREF_KEY = "dashboard-notif-desktop-v1";

export function readSoundPreference(): boolean {
  try {
    const val = localStorage.getItem(SOUND_PREF_KEY);
    return val === null ? true : val === "1";
  } catch {
    return true;
  }
}

export function writeSoundPreference(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? "1" : "0");
  } catch {
    /* Ignore storage errors. */
  }
}

export function readDesktopPreference(): boolean {
  try {
    return localStorage.getItem(DESKTOP_PREF_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeDesktopPreference(enabled: boolean): void {
  try {
    localStorage.setItem(DESKTOP_PREF_KEY, enabled ? "1" : "0");
  } catch {
    /* Ignore storage errors. */
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return "unsupported";
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return "unsupported";
  }
  if (Notification.permission === "granted") return "granted";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function showBrowserNotification(
  event: DashboardNotificationEvent,
  onClick?: () => void,
): boolean {
  if (typeof window === "undefined" || typeof Notification === "undefined") return false;
  if (Notification.permission !== "granted") return false;
  try {
    const notif = new Notification(event.title, {
      body: event.body,
      icon: "/logo.png",
      badge: "/logo.png",
      tag: event.id,
      dir: "rtl",
      lang: "ar",
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        /* Ignore focus errors. */
      }
      onClick?.();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

let sharedAudioCtx: AudioContext | null = null;

/**
 * Plays a gentle, zero-asset Web Audio chime.
 * Orders play a bright 2-note chime; feedback & team edits play a soft single bell tone.
 */
export function playNotificationChime(type: DashboardNotificationType): void {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = sharedAudioCtx || new AudioCtx();
    sharedAudioCtx = ctx;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = type === "order" ? [659.25, 880] : [587.33]; // E5 -> A5 for orders, D5 for feedback/audit

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.12;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.34);
    });
  } catch {
    /* Ignore audio autoplay blocks until user interacts. */
  }
}

export function formatRelativeArabicTime(iso: string, nowMs = Date.now()): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 45) return "الآن";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin === 1) return "منذ دقيقة";
  if (diffMin === 2) return "منذ دقيقتين";
  if (diffMin < 11) return `منذ ${diffMin} دقائق`;
  if (diffMin < 60) return `منذ ${diffMin} دقيقة`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs === 1) return "منذ ساعة";
  if (diffHrs === 2) return "منذ ساعتين";
  if (diffHrs < 11) return `منذ ${diffHrs} ساعات`;
  if (diffHrs < 24) return `منذ ${diffHrs} ساعة`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays === 1) return "أمس";
  if (diffDays === 2) return "منذ يومين";
  if (diffDays < 11) return `منذ ${diffDays} أيام`;
  return new Date(ts).toLocaleDateString("ar-EG", { month: "short", day: "numeric" });
}
