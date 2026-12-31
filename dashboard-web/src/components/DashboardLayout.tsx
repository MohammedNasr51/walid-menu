import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { IconType } from "react-icons";
import { FaWhatsapp as MessageCircle } from "react-icons/fa6";
import {
  LuChartColumn as BarChart3,
  LuCakeSlice as CakeSlice,
  LuChevronDown as ChevronDown,
  LuChevronRight as ChevronRight,
  LuClipboardList as ClipboardList,
  LuExternalLink as ExternalLink,
  LuLayers as Layers3,
  LuLayoutDashboard as LayoutDashboard,
  LuLogOut as LogOut,
  LuMapPin as MapPin,
  LuMenu as Menu,
  LuMessageSquareHeart as MessageSquareHeart,
  LuMoon as Moon,
  LuPalette as Palette,
  LuQrCode as QrCode,
  LuRotateCcw as RotateCcw,
  LuShieldCheck as ShieldCheck,
  LuShoppingBag as ShoppingBag,
  LuSparkles as Sparkles,
  LuSun as Sun,
  LuTag as Tag,
  LuUser as UserIcon,
  LuUsers as Users,
  LuX as X,
} from "react-icons/lu";
import { apiRequest, publicMenuUrl } from "../api/client";
import { exitDemoMode, isDemoMode, resetDemoData } from "../demo/demoSandbox";
import { canViewSection, getDisplayRoleLabel, isSuperAdmin } from "../permissions";
import type { PageId, SectionKey, User } from "../types";
import { ConfirmDialog } from "./ConfirmDialog";
import { NotificationCenter } from "./NotificationCenter";
import { ScrollToTop } from "./ScrollToTop";
import { readDesktopPreference, type NotificationSummary } from "../utils/notifications";

type SeenState = {
  orders?: string;
  feedback?: string;
  bell?: string;
  bellReadIds?: string[];
};

const SEEN_STORAGE_KEY = "dashboard-seen-v1";
const THEME_STORAGE_KEY = "dashboard-theme";
const SIDEBAR_COLLAPSED_KEY = "dashboard-sidebar-collapsed-v1";

function readSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function readSeenState(): SeenState {
  if (typeof window === "undefined") return {};
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_STORAGE_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function writeSeenState(next: SeenState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* Ignore storage quota errors */
  }
}

function readDashboardTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

type NavItem = {
  id: PageId;
  label: string;
  Icon: IconType;
  section?: SectionKey;
  superAdminOnly?: boolean;
};

type NavGroup = {
  id: string;
  title: string;
  defaultOpen?: boolean;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    id: "daily",
    title: "العمليات اليومية",
    defaultOpen: true,
    items: [
      { id: "overview", label: "نظرة عامة", Icon: LayoutDashboard, section: "overview" },
      { id: "orders", label: "الطلبات", Icon: ShoppingBag, section: "orders" },
    ],
  },
  {
    id: "menu",
    title: "إدارة المنيو",
    defaultOpen: true,
    items: [
      { id: "categories", label: "الأقسام", Icon: Layers3, section: "categories" },
      { id: "products", label: "المنتجات", Icon: CakeSlice, section: "products" },
      { id: "offers", label: "العروض", Icon: Tag, section: "offers" },
    ],
  },
  {
    id: "insights",
    title: "العملاء والأداء",
    defaultOpen: true,
    items: [
      { id: "feedback", label: "آراء العملاء", Icon: MessageSquareHeart, section: "feedback" },
      { id: "analytics", label: "التحليلات", Icon: BarChart3, section: "analytics" },
    ],
  },
  {
    id: "storefront",
    title: "المتجر والنشر",
    defaultOpen: false,
    items: [
      { id: "branding", label: "الهوية والتصميم", Icon: Palette, section: "branding" },
      { id: "locations", label: "الفروع والمواعيد", Icon: MapPin, section: "locations" },
      { id: "ordering-settings", label: "واتساب والسوشيال", Icon: MessageCircle, section: "ordering_settings" },
      { id: "qr", label: "رمز QR للمنيو", Icon: QrCode, section: "qr" },
    ],
  },
  {
    id: "system",
    title: "الفريق والنظام",
    defaultOpen: false,
    items: [
      { id: "staff", label: "الموظفون", Icon: Users, section: "staff" },
      { id: "roles", label: "الأدوار والصلاحيات", Icon: ShieldCheck, superAdminOnly: true },
      { id: "audit-logs", label: "سجل النشاط", Icon: ClipboardList, section: "audit_logs" },
      { id: "account", label: "حسابي", Icon: UserIcon },
    ],
  },
];

function getGreeting(): string {
  const hour = new Date().getHours();
  return hour >= 5 && hour < 12 ? "صباح الخير،" : "مساء الخير،";
}

const initialsFor = (name?: string) => {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "؟";
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase();
};

type Props = {
  user: User;
  page: PageId;
  onNavigate: (page: PageId, options?: { focusEntityId?: string }) => void;
  children: ReactNode;
};

export function DashboardLayout({ user, page, onNavigate, children }: Props) {
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(max-width: 900px)").matches,
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 900px)");
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);
  const [theme, setTheme] = useState<"light" | "dark">(readDashboardTheme);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [seenState, setSeenState] = useState<SeenState>(readSeenState);
  const asideRef = useRef<HTMLElement>(null);
  const hambRef = useRef<HTMLButtonElement>(null);
  const inDemo = isDemoMode();
  const canViewOrders = canViewSection(user, "orders");
  const canViewFeedback = canViewSection(user, "feedback");
  const canViewAudit = canViewSection(user, "audit_logs");
  const canViewBranding = canViewSection(user, "branding");
  const [desktopNotifEnabled, setDesktopNotifEnabled] = useState(readDesktopPreference);

  const brandingQuery = useQuery<{ businessName?: { ar?: string; en?: string }; logo?: string }>({
    queryKey: ["branding"],
    queryFn: () => apiRequest("/dashboard/branding"),
    staleTime: 5 * 60_000,
    enabled: canViewBranding,
  });

  const sidebarLogo = brandingQuery.data?.logo?.trim() || "/logo.png";
  const sidebarBrandName = brandingQuery.data?.businessName?.ar?.trim() || "وليد الطنطاوي";

  const notificationsQuery = useQuery<NotificationSummary>({
    queryKey: ["dashboard-notifications"],
    queryFn: () => apiRequest("/dashboard/notifications"),
    staleTime: 20_000,
    refetchInterval: 25_000,
    refetchIntervalInBackground: desktopNotifEnabled,
    enabled: canViewOrders || canViewFeedback || canViewAudit,
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      /* Ignore storage quota errors */
    }
  }, [theme]);

  useEffect(() => {
    const data = notificationsQuery.data;
    if (!data) return;
    if (page === "orders" && data.latestOrderAt) {
      setSeenState((prev) => {
        if (prev.orders === data.latestOrderAt) return prev;
        const next: SeenState = { ...prev, orders: data.latestOrderAt! };
        writeSeenState(next);
        return next;
      });
    }
    if (page === "feedback" && data.latestFeedbackAt) {
      setSeenState((prev) => {
        if (prev.feedback === data.latestFeedbackAt) return prev;
        const next: SeenState = { ...prev, feedback: data.latestFeedbackAt! };
        writeSeenState(next);
        return next;
      });
    }
  }, [page, notificationsQuery.data]);

  const notifications = notificationsQuery.data;
  const pendingOrdersCount = canViewOrders ? (notifications?.pendingOrdersCount ?? 0) : 0;
  const hasNewOrder = Boolean(
    canViewOrders &&
    notifications?.latestOrderAt &&
    page !== "orders" &&
    (!seenState.orders || new Date(notifications.latestOrderAt).getTime() > new Date(seenState.orders).getTime()),
  );
  const hasNewFeedback = Boolean(
    canViewFeedback &&
    notifications?.latestFeedbackAt &&
    page !== "feedback" &&
    (!seenState.feedback || new Date(notifications.latestFeedbackAt).getTime() > new Date(seenState.feedback).getTime()),
  );

  const hasBadgeForPage = (id: PageId): { count?: number; dot?: boolean; pulse?: boolean } | null => {
    if (id === "orders") {
      if (pendingOrdersCount > 0) return { count: pendingOrdersCount, pulse: hasNewOrder };
      if (hasNewOrder) return { dot: true, pulse: true };
    }
    if (id === "feedback" && hasNewFeedback) {
      return { dot: true, pulse: true };
    }
    return null;
  };

  const confirmLogout = async () => {
    setLoggingOut(true);
    try {
      await apiRequest("/auth/logout", { method: "POST" });
      window.location.reload();
    } catch {
      setLoggingOut(false);
      toast.error("تعذر تسجيل الخروج. حاول مرة أخرى.");
    }
  };

  const navigationGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (item.superAdminOnly) return isSuperAdmin(user);
      if (item.section) return canViewSection(user, item.section);
      return true;
    }),
  })).filter((group) => group.items.length > 0);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const group of NAV_GROUPS) {
      initial[group.id] = Boolean(group.defaultOpen) || group.items.some((item) => item.id === page);
    }
    return initial;
  });

  useEffect(() => {
    const activeGroup = NAV_GROUPS.find((group) => group.items.some((item) => item.id === page));
    if (!activeGroup) return;
    setOpenGroups((prev) => (prev[activeGroup.id] ? prev : { ...prev, [activeGroup.id]: true }));
  }, [page]);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    const onPointerDown = (event: PointerEvent | MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (asideRef.current?.contains(target)) return;
      if (hambRef.current?.contains(target)) return;
      setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [sidebarOpen]);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* Ignore storage quota errors */
      }
      return next;
    });
  };

  return <div className={`app${sidebarCollapsed && !isMobileViewport ? " sidebar-collapsed" : ""}`} dir="rtl">
    <a className="skip-link" href="#dashboard-main">تخطي إلى المحتوى</a>
    <div
      className={`sidebar-backdrop${sidebarOpen ? " open" : ""}`}
      aria-hidden="true"
      onPointerDown={(event) => { event.preventDefault(); setSidebarOpen(false); }}
      onClick={() => setSidebarOpen(false)}
    />
    <aside
      ref={asideRef}
      className={sidebarOpen ? "open" : ""}
      aria-hidden={isMobileViewport && !sidebarOpen ? "true" : undefined}
      inert={isMobileViewport && !sidebarOpen ? true : undefined}
    >
      <button
        type="button"
        className="sidebar-collapse-btn"
        onClick={toggleSidebarCollapsed}
        aria-label={sidebarCollapsed ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية"}
        aria-expanded={!sidebarCollapsed}
        title={sidebarCollapsed ? "توسيع القائمة" : "طي القائمة"}
      >
        <ChevronRight aria-hidden="true" />
      </button>
      <div className="brand"><img src={sidebarLogo} alt={sidebarBrandName} width={53} height={53} /><div><b>{sidebarBrandName}</b><small>إدارة المنيو</small></div><button type="button" onClick={() => setSidebarOpen(false)} aria-label="إغلاق"><X aria-hidden="true" /></button></div>
      <nav aria-label="أقسام لوحة التحكم">
        {navigationGroups.map((group) => {
          const isOpen = openGroups[group.id] ?? true;
          const hasActiveItem = group.items.some((item) => item.id === page);
          const groupHasAlert = group.items.some((item) => Boolean(hasBadgeForPage(item.id)));
          return (
            <div className={`nav-group${isOpen ? " is-open" : ""}${hasActiveItem ? " has-active" : ""}`} key={group.id}>
              <button
                type="button"
                className="nav-group-trigger"
                aria-expanded={isOpen}
                onClick={() => toggleGroup(group.id)}
              >
                <span className="nav-group-title">
                  {group.title}
                  {!isOpen && groupHasAlert && <span className="nav-group-dot" aria-label="تحديث جديد" />}
                </span>
                <ChevronDown className="nav-group-chevron" aria-hidden="true" />
              </button>
              <div className="nav-group-collapse" aria-hidden={!isOpen}>
                <div className="nav-group-items">
                  {group.items.map(({ id, label, Icon }) => {
                    const badge = hasBadgeForPage(id);
                    return (
                      <button
                        type="button"
                        className={`nav-item-btn${page === id ? " active" : ""}`}
                        aria-current={page === id ? "page" : undefined}
                        aria-label={sidebarCollapsed && !isMobileViewport ? label : undefined}
                        title={sidebarCollapsed && !isMobileViewport ? label : undefined}
                        tabIndex={isOpen || (sidebarCollapsed && !isMobileViewport) ? 0 : -1}
                        onClick={() => { onNavigate(id); setSidebarOpen(false); }}
                        key={id}
                      >
                        <Icon aria-hidden="true" />
                        <span>{label}</span>
                        {badge?.count ? (
                          <span className={`nav-badge-count${badge.pulse ? " is-pulsing" : ""}`} aria-label={`${badge.count} جديد`}>
                            {badge.count > 99 ? "99+" : badge.count}
                          </span>
                        ) : badge?.dot ? (
                          <span className={`nav-unread-dot${badge.pulse ? " is-pulsing" : ""}`} aria-label="جديد" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </nav>
      <div className="side-user"><span>{initialsFor(user.name)}</span><div><b>{user.name}</b><small>{getDisplayRoleLabel(user)}</small></div><button type="button" onClick={() => setLogoutConfirmOpen(true)} aria-label="تسجيل الخروج"><LogOut aria-hidden="true" /></button></div>
    </aside>
    <div className="content">
      <header>
        <button ref={hambRef} type="button" className="hamb" onClick={() => setSidebarOpen((open) => !open)} aria-label="فتح القائمة" aria-expanded={sidebarOpen}><Menu aria-hidden="true" /></button>
        <div><small>{getGreeting()}</small><b>{user.name}</b></div>
        <div className="header-actions">
          {(canViewOrders || canViewFeedback || canViewAudit) && (
            <NotificationCenter
              events={notifications?.events ?? []}
              isLoaded={Boolean(notificationsQuery.data)}
              lastReadAt={seenState.bell}
              readIds={seenState.bellReadIds}
              onMarkOneRead={(eventId) => {
                setSeenState((prev) => {
                  const existing = Array.isArray(prev.bellReadIds) ? prev.bellReadIds : [];
                  if (existing.includes(eventId)) return prev;
                  const next: SeenState = {
                    ...prev,
                    bellReadIds: [...existing.slice(-199), eventId],
                  };
                  writeSeenState(next);
                  return next;
                });
              }}
              onMarkAllRead={(latestIso) => {
                setSeenState((prev) => {
                  const next: SeenState = { ...prev, bell: latestIso, bellReadIds: [] };
                  writeSeenState(next);
                  return next;
                });
              }}
              onNavigate={onNavigate}
              onDesktopPrefChange={setDesktopNotifEnabled}
            />
          )}
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={() => setTheme((cur) => (cur === "dark" ? "light" : "dark"))}
            aria-label={theme === "dark" ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"}
            title={theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
          >
            {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </button>
          <a href={publicMenuUrl} target="_blank" rel="noreferrer" aria-label="معاينة المنيو" title="معاينة المنيو">معاينة المنيو <ExternalLink aria-hidden="true" /></a>
        </div>
      </header>
      {inDemo && (
        <div className="demo-sandbox-banner" role="status">
          <div className="demo-sandbox-text">
            <Sparkles aria-hidden="true" />
            <span>وضع التجربة التفاعلية — يمكنك تجربة كل الإضافات والتعديلات بحرية، ولن تتأثر قاعدة البيانات الفعلية.</span>
          </div>
          <div className="demo-sandbox-actions">
            <button
              type="button"
              className="secondary small-button"
              onClick={() => {
                resetDemoData();
                void queryClient.invalidateQueries();
                toast.info("تمت إعادة ضبط البيانات التجريبية إلى الحالة الافتراضية");
              }}
            >
              <RotateCcw aria-hidden="true" /> إعادة ضبط البيانات
            </button>
            <button
              type="button"
              className="secondary small-button"
              onClick={() => {
                exitDemoMode();
                window.location.reload();
              }}
            >
              <LogOut aria-hidden="true" /> خروج
            </button>
          </div>
        </div>
      )}
      <main id="dashboard-main" tabIndex={-1}>{children}</main>
    </div>
    <ScrollToTop label="العودة إلى الأعلى" />
    {logoutConfirmOpen && (
      <ConfirmDialog
        title="تسجيل الخروج"
        message="هل أنت متأكد من تسجيل الخروج من لوحة التحكم؟"
        confirmLabel="تأكيد الخروج"
        pendingLabel="جارٍ تسجيل الخروج…"
        pending={loggingOut}
        onConfirm={() => { void confirmLogout(); }}
        onCancel={() => { if (!loggingOut) setLogoutConfirmOpen(false); }}
      />
    )}
  </div>;
}
