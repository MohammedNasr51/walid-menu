import { LogOut } from "lucide-react";
import { apiRequest } from "../api/client";
import { PageTitle } from "../components/PageTitle";
import type { User } from "../types";

export function AccountPage({ user }: { user: User }) {
  return <><PageTitle eyebrow="إعداداتك" title="الحساب" /><div className="account"><div className="avatar">DE</div><h2>{user.name}</h2><p>{user.email}</p><span>{user.role}</span><button className="secondary" onClick={() => apiRequest("/auth/logout", { method: "POST" }).then(() => window.location.reload())}><LogOut /> تسجيل الخروج</button></div></>;
}
