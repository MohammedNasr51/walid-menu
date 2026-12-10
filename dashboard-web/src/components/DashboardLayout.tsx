import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { IconType } from "react-icons";
import { FaWhatsapp as MessageCircle } from "react-icons/fa6";
import {
  LuChartColumn as BarChart3,
  LuCakeSlice as CakeSlice,
  LuChevronDown as ChevronDown,
  LuClipboardList as ClipboardList,
  LuExternalLink as ExternalLink,
  LuLayers as Layers3,
  LuLayoutDashboard as LayoutDashboard,
  LuLogOut as LogOut,
  LuMapPin as MapPin,
  LuMenu as Menu,
  LuMessageSquareHeart as MessageSquareHeart,
  LuPalette as Palette,
  LuQrCode as QrCode,
  LuRotateCcw as RotateCcw,
  LuShieldCheck as ShieldCheck,
  LuShoppingBag as ShoppingBag,
  LuSparkles as Sparkles,
  LuTag as Tag,
  LuUser as UserIcon,
  LuUsers as Users,
  LuX as X,
} from "react-icons/lu";
import { apiRequest, publicMenuUrl } from "../api/client";
import { exitDemoMode, isDemoMode, resetDemoData } from "../demo/demoSandbox";
import { canViewSection, getDisplayRoleLabel, isSuperAdmin } from "../permissions";
import type { PageId, SectionKey, User } from "../types";
import { ScrollToTop } from "./ScrollToTop";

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

type Props = { user: User; page: PageId; onNavigate: (page: PageId) => void; children: ReactNode };

export function DashboardLayout({ user, page, onNavigate, children }: Props) {
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const hambRef = useRef<HTMLButtonElement>(null);
  const inDemo = isDemoMode();
  const logout = () => apiRequest("/auth/logout", { method: "POST" }).then(() => window.location.reload());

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

  return <div className="app" dir="rtl">
    <div
      className={`sidebar-backdrop${sidebarOpen ? " open" : ""}`}
      aria-hidden="true"
      onPointerDown={(event) => { event.preventDefault(); setSidebarOpen(false); }}
      onClick={() => setSidebarOpen(false)}
    />
    <aside ref={asideRef} className={sidebarOpen ? "open" : ""}>
      <div className="brand"><img src="/logo.png" alt="وليد الطنطاوي" /><div><b>وليد الطنطاوي</b><small>إدارة المنيو</small></div><button type="button" onClick={() => setSidebarOpen(false)} aria-label="إغلاق"><X /></button></div>
      <nav aria-label="أقسام لوحة التحكم">
        {navigationGroups.map((group) => {
          const isOpen = openGroups[group.id] ?? true;
          const hasActiveItem = group.items.some((item) => item.id === page);
          return (
            <div className={`nav-group${isOpen ? " is-open" : ""}${hasActiveItem ? " has-active" : ""}`} key={group.id}>
              <button
                type="button"
                className="nav-group-trigger"
                aria-expanded={isOpen}
                onClick={() => toggleGroup(group.id)}
              >
                <span className="nav-group-title">{group.title}</span>
                <ChevronDown className="nav-group-chevron" aria-hidden="true" />
              </button>
              <div className="nav-group-collapse" aria-hidden={!isOpen}>
                <div className="nav-group-items">
                  {group.items.map(({ id, label, Icon }) => (
                    <button
                      type="button"
                      className={`nav-item-btn${page === id ? " active" : ""}`}
                      aria-current={page === id ? "page" : undefined}
                      tabIndex={isOpen ? 0 : -1}
                      onClick={() => { onNavigate(id); setSidebarOpen(false); }}
                      key={id}
                    >
                      <Icon aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </nav>
      <div className="side-user"><span>{initialsFor(user.name)}</span><div><b>{user.name}</b><small>{getDisplayRoleLabel(user)}</small></div><button type="button" onClick={logout} aria-label="تسجيل الخروج"><LogOut /></button></div>
    </aside>
    <div className="content">
      <header><button ref={hambRef} type="button" className="hamb" onClick={() => setSidebarOpen((open) => !open)} aria-label="فتح القائمة" aria-expanded={sidebarOpen}><Menu /></button><div><small>{getGreeting()}</small><b>{user.name}</b></div><a href={publicMenuUrl} target="_blank" rel="noreferrer">معاينة المنيو <ExternalLink /></a></header>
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
      <main>{children}</main>
    </div>
    <ScrollToTop label="العودة إلى الأعلى" />
  </div>;
}
