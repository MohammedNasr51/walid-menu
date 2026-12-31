import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  LuBell as Bell,
  LuBellRing as BellRing,
  LuCheckCheck as CheckCheck,
  LuHistory as HistoryIcon,
  LuMessageSquareHeart as FeedbackIcon,
  LuShoppingBag as ShoppingBag,
  LuVolume2 as Volume2,
  LuVolumeX as VolumeX,
} from "react-icons/lu";
import type { PageId } from "../types";
import {
  formatRelativeArabicTime,
  getBrowserNotificationPermission,
  playNotificationChime,
  readDesktopPreference,
  readSoundPreference,
  requestBrowserNotificationPermission,
  showBrowserNotification,
  writeDesktopPreference,
  writeSoundPreference,
  type DashboardNotificationEvent,
} from "../utils/notifications";

type NavigateOptions = { focusEntityId?: string };

type Props = {
  events: DashboardNotificationEvent[];
  isLoaded: boolean;
  lastReadAt?: string;
  readIds?: string[];
  onMarkOneRead: (eventId: string) => void;
  onMarkAllRead: (latestIso: string) => void;
  onNavigate: (page: PageId, options?: NavigateOptions) => void;
  onDesktopPrefChange?: (enabled: boolean) => void;
};

export function NotificationCenter({
  events,
  isLoaded,
  lastReadAt,
  readIds = [],
  onMarkOneRead,
  onMarkAllRead,
  onNavigate,
  onDesktopPrefChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(readSoundPreference);
  const [desktopEnabled, setDesktopEnabled] = useState(readDesktopPreference);
  const [permission, setPermission] = useState(getBrowserNotificationPermission);
  const containerRef = useRef<HTMLDivElement>(null);
  const knownIdsRef = useRef<Set<string> | null>(null);
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const onMarkOneReadRef = useRef(onMarkOneRead);
  onMarkOneReadRef.current = onMarkOneRead;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const desktopEnabledRef = useRef(desktopEnabled);
  desktopEnabledRef.current = desktopEnabled;

  const latestEventAt = events[0]?.createdAt || "";
  const readIdSet = useMemo(() => new Set(readIds), [readIds]);

  const isUnread = (event: DashboardNotificationEvent) => {
    if (readIdSet.has(event.id)) return false;
    if (!lastReadAt) return true;
    const cutoff = new Date(lastReadAt).getTime();
    return Number.isFinite(cutoff) ? new Date(event.createdAt).getTime() > cutoff : true;
  };

  const unreadCount = useMemo(
    () => events.filter((event) => isUnread(event)).length,
    [events, lastReadAt, readIdSet],
  );

  // Detect brand-new incoming events after initial server load -> toast + chime + OS notification
  useEffect(() => {
    if (!isLoaded) return;

    if (knownIdsRef.current === null) {
      knownIdsRef.current = new Set(events.map((e) => e.id));
      return;
    }

    const unseenNew = events.filter((e) => !knownIdsRef.current!.has(e.id));
    for (const e of events) knownIdsRef.current.add(e.id);
    if (!unseenNew.length) return;

    const top = unseenNew[0];
    if (soundEnabledRef.current) {
      playNotificationChime(top.type);
    }

    const openFromAlert = (ev: DashboardNotificationEvent) => {
      onMarkOneReadRef.current(ev.id);
      onNavigateRef.current(
        ev.targetPage,
        ev.entityId ? { focusEntityId: ev.entityId } : undefined,
      );
    };

    if (unseenNew.length === 1) {
      toast.info(top.title, {
        description: top.body,
        duration: 6000,
        action: {
          label: "عرض",
          onClick: () => openFromAlert(top),
        },
      });
    } else {
      toast.info(`وصلت ${unseenNew.length} إشعارات جديدة`, {
        description: top.title,
        duration: 6000,
        action: {
          label: "عرض",
          onClick: () => openFromAlert(top),
        },
      });
    }

    // Real Browser Desktop Notification (OS-level alert)
    if (desktopEnabledRef.current && getBrowserNotificationPermission() === "granted") {
      unseenNew.slice(0, 3).forEach((event) => {
        showBrowserNotification(event, () => openFromAlert(event));
      });
    }
  }, [isLoaded, events]);

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = (event: PointerEvent | MouseEvent) => {
      const target = event.target as Node | null;
      if (!target || containerRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [open]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    writeSoundPreference(next);
    if (next) playNotificationChime("order");
  };

  const toggleDesktopNotifications = async () => {
    if (permission === "unsupported") {
      toast.error("هذا المتصفح لا يدعم إشعارات سطح المكتب.");
      return;
    }

    if (desktopEnabled) {
      setDesktopEnabled(false);
      writeDesktopPreference(false);
      onDesktopPrefChange?.(false);
      toast.info("تم إيقاف إشعارات المتصفح.");
      return;
    }

    const result = await requestBrowserNotificationPermission();
    setPermission(result);
    if (result === "granted") {
      setDesktopEnabled(true);
      writeDesktopPreference(true);
      onDesktopPrefChange?.(true);
      toast.success("تم تفعيل إشعارات المتصفح بنجاح — ستصلك تنبيهات فورية للطلبات الجديدة.");
      if (soundEnabled) playNotificationChime("order");
    } else if (result === "denied") {
      toast.error("تم حظر الإشعارات في إعدادات المتصفح. يرجى السماح بها من أيقونة القفل بجانب الرابط.");
    }
  };

  const handleOpenEvent = (event: DashboardNotificationEvent) => {
    onMarkOneRead(event.id);
    setOpen(false);
    onNavigate(
      event.targetPage,
      event.entityId ? { focusEntityId: event.entityId } : undefined,
    );
  };

  const IconForType = (type: DashboardNotificationEvent["type"]) => {
    if (type === "order") return <ShoppingBag aria-hidden="true" />;
    if (type === "feedback") return <FeedbackIcon aria-hidden="true" />;
    return <HistoryIcon aria-hidden="true" />;
  };

  return (
    <div className="notif-center" ref={containerRef}>
      <button
        type="button"
        className={`theme-toggle-btn notif-bell-btn${unreadCount > 0 ? " has-unread" : ""}`}
        aria-label={unreadCount > 0 ? `الإشعارات (${unreadCount} غير مقروء)` : "الإشعارات"}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="الإشعارات"
        onClick={() => setOpen((cur) => !cur)}
      >
        {unreadCount > 0 ? <BellRing aria-hidden="true" /> : <Bell aria-hidden="true" />}
        {unreadCount > 0 && (
          <span className="notif-bell-badge" aria-hidden="true">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="notif-popover" role="dialog" aria-label="مركز الإشعارات">
          <div className="notif-popover-head">
            <strong>الإشعارات</strong>
            {unreadCount > 0 && latestEventAt && (
              <button
                type="button"
                className="notif-mark-read"
                onClick={() => onMarkAllRead(latestEventAt)}
              >
                <CheckCheck aria-hidden="true" />
                <span>تحديد الكل كمقروء</span>
              </button>
            )}
          </div>

          <div className="notif-prefs-bar">
            <button
              type="button"
              className={`notif-pref-pill${soundEnabled ? " is-on" : ""}`}
              aria-pressed={soundEnabled}
              onClick={toggleSound}
            >
              {soundEnabled ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
              <span>{soundEnabled ? "الصوت مفعّل" : "الصوت صامت"}</span>
            </button>
            <button
              type="button"
              className={`notif-pref-pill${desktopEnabled && permission === "granted" ? " is-on" : ""}`}
              aria-pressed={desktopEnabled && permission === "granted"}
              onClick={() => { void toggleDesktopNotifications(); }}
            >
              <BellRing aria-hidden="true" />
              <span>
                {desktopEnabled && permission === "granted"
                  ? "إشعارات المتصفح مفعّلة"
                  : permission === "denied"
                    ? "الإشعارات محظورة"
                    : "تفعيل إشعارات المتصفح"}
              </span>
            </button>
          </div>

          <div className="notif-list">
            {events.length === 0 ? (
              <div className="notif-empty">
                <Bell aria-hidden="true" />
                <span>لا توجد إشعارات جديدة حتى الآن</span>
              </div>
            ) : (
              events.map((event) => {
                const unread = isUnread(event);
                return (
                  <button
                    key={event.id}
                    type="button"
                    className={`notif-item tone-${event.type}${unread ? " is-unread" : ""}`}
                    onClick={() => handleOpenEvent(event)}
                  >
                    <span className="notif-item-icon">{IconForType(event.type)}</span>
                    <span className="notif-item-copy">
                      <b>{event.title}</b>
                      <small>{event.body}</small>
                      <time dateTime={event.createdAt}>{formatRelativeArabicTime(event.createdAt)}</time>
                    </span>
                    {unread && <span className="notif-item-dot" aria-label="غير مقروء" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
