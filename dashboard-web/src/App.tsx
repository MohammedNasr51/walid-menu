import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "./api/client";
import { DashboardLayout } from "./components/DashboardLayout";
import { LoginPage } from "./pages/LoginPage";
import { OverviewPage } from "./pages/OverviewPage";
import { BrandingPage } from "./pages/BrandingPage";
import { ResourcesPage } from "./pages/ResourcesPage";
import { QrPage } from "./pages/QrPage";
import { AccountPage } from "./pages/AccountPage";
import type { PageId, User } from "./types";

export function App() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState<PageId>("overview");
  const session = useQuery<{ user: User }>({ queryKey: ["me"], queryFn: () => apiRequest("/auth/me"), retry: false });

  if (session.isLoading) return <div className="loader" dir="rtl">جاري تجهيز لوحة التحكم…</div>;
  if (session.isError || !session.data) return <LoginPage onSuccess={() => queryClient.invalidateQueries({ queryKey: ["me"] })} />;

  return <DashboardLayout user={session.data.user} page={page} onNavigate={setPage}>
    {page === "overview" && <OverviewPage onNavigate={setPage} />}
    {page === "branding" && <BrandingPage />}
    {(page === "categories" || page === "products" || page === "locations") && <ResourcesPage type={page} />}
    {page === "qr" && <QrPage />}
    {page === "account" && <AccountPage user={session.data.user} />}
  </DashboardLayout>;
}
