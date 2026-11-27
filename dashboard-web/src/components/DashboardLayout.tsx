import { useState, type ReactNode } from "react";
import { CakeSlice, ExternalLink, Layers3, LayoutDashboard, LogOut, MapPin, Menu, Palette, QrCode, User as UserIcon, X } from "lucide-react";
import { apiRequest, publicMenuUrl } from "../api/client";
import type { PageId, User } from "../types";

const navigation = [
  ["overview", "نظرة عامة", LayoutDashboard], ["branding", "الهوية", Palette],
  ["categories", "الأقسام", Layers3], ["products", "المنتجات", CakeSlice],
  ["locations", "الفروع والتواصل", MapPin], ["qr", "رمز QR", QrCode], ["account", "الحساب", UserIcon],
] as const;

type Props = { user: User; page: PageId; onNavigate: (page: PageId) => void; children: ReactNode };

export function DashboardLayout({ user, page, onNavigate, children }: Props) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const logout = () => apiRequest("/auth/logout", { method: "POST" }).then(() => window.location.reload());

  return <div className="app" dir="rtl">
    <aside className={sidebarOpen ? "open" : ""}>
      <div className="brand"><img src="/logo.png" alt="وليد الطنطاوي" /><div><b>وليد الطنطاوي</b><small>إدارة المنيو</small></div><button onClick={() => setSidebarOpen(false)} aria-label="إغلاق"><X /></button></div>
      <nav>{navigation.map(([id, label, Icon]) => <button className={page === id ? "active" : ""} onClick={() => { onNavigate(id); setSidebarOpen(false); }} key={id}><Icon />{label}</button>)}</nav>
      <div className="side-user"><span>DE</span><div><b>{user.name}</b><small>{user.role}</small></div><button onClick={logout} aria-label="تسجيل الخروج"><LogOut /></button></div>
    </aside>
    <div className="content">
      <header><button className="hamb" onClick={() => setSidebarOpen(true)} aria-label="فتح القائمة"><Menu /></button><div><small>مساء الخير،</small><b>{user.name}</b></div><a href={publicMenuUrl} target="_blank" rel="noreferrer">معاينة المنيو <ExternalLink /></a></header>
      <main>{children}</main>
    </div>
  </div>;
}
