import { useEffect, useRef, useState, type ReactNode } from "react";
import { FaWhatsapp as MessageCircle } from "react-icons/fa6";
import {
  LuChartColumn as BarChart3,
  LuCakeSlice as CakeSlice,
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
  LuShoppingBag as ShoppingBag,
  LuTag as Tag,
  LuUser as UserIcon,
  LuUsers as Users,
  LuX as X,
} from "react-icons/lu";
import { apiRequest, publicMenuUrl } from "../api/client";
import type { PageId, User } from "../types";

const baseNavigation = [
  ["overview", "نظرة عامة", LayoutDashboard],
  ["branding", "الهوية", Palette],
  ["categories", "الأقسام", Layers3],
  ["products", "المنتجات", CakeSlice],
  ["offers", "العروض", Tag],
  ["orders", "الطلبات", ShoppingBag],
  ["ordering-settings", "واتساب والتواصل", MessageCircle],
  ["analytics", "التحليلات", BarChart3],
  ["feedback", "آراء العملاء", MessageSquareHeart],
  ["locations", "الفروع والتواصل", MapPin],
  ["qr", "رمز QR", QrCode],
] as const;

const ownerNavigation = [
  ["staff", "الموظفون", Users],
  ["audit-logs", "سجل النشاط", ClipboardList],
] as const;

const accountNavigation = [
  ["account", "الحساب", UserIcon],
] as const;

const roleLabel = (role: string) => {
  if (role === "owner") return "المدير";
  if (role === "editor") return "محرر";
  return role;
};

const initialsFor = (name?: string) => {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "؟";
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase();
};

type Props = { user: User; page: PageId; onNavigate: (page: PageId) => void; children: ReactNode };

export function DashboardLayout({ user, page, onNavigate, children }: Props) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const hambRef = useRef<HTMLButtonElement>(null);
  const logout = () => apiRequest("/auth/logout", { method: "POST" }).then(() => window.location.reload());
  const navigation = [
    ...baseNavigation,
    ...(user.role === "owner" ? ownerNavigation : []),
    ...accountNavigation,
  ];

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
      <nav>{navigation.map(([id, label, Icon]) => <button type="button" className={page === id ? "active" : ""} onClick={() => { onNavigate(id); setSidebarOpen(false); }} key={id}><Icon />{label}</button>)}</nav>
      <div className="side-user"><span>{initialsFor(user.name)}</span><div><b>{user.name}</b><small>{roleLabel(user.role)}</small></div><button type="button" onClick={logout} aria-label="تسجيل الخروج"><LogOut /></button></div>
    </aside>
    <div className="content">
      <header><button ref={hambRef} type="button" className="hamb" onClick={() => setSidebarOpen((open) => !open)} aria-label="فتح القائمة" aria-expanded={sidebarOpen}><Menu /></button><div><small>مساء الخير،</small><b>{user.name}</b></div><a href={publicMenuUrl} target="_blank" rel="noreferrer">معاينة المنيو <ExternalLink /></a></header>
      <main>{children}</main>
    </div>
  </div>;
}
