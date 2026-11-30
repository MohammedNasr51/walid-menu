import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "./api/client";
import { DashboardLayout } from "./components/DashboardLayout";
import { LoginPage } from "./pages/LoginPage";
import { ChangePasswordPage } from "./pages/ChangePasswordPage";
import { OverviewPage } from "./pages/OverviewPage";
import { BrandingPage } from "./pages/BrandingPage";
import { ResourcesPage } from "./pages/ResourcesPage";
import { QrPage } from "./pages/QrPage";
import { AccountPage } from "./pages/AccountPage";
import { OrdersPage } from "./pages/OrdersPage";
import { OrderingSettingsPage } from "./pages/OrderingSettingsPage";
import { OffersPage } from "./pages/OffersPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { FeedbackPage } from "./pages/FeedbackPage";
import { StaffPage } from "./pages/StaffPage";
import { AuditLogsPage } from "./pages/AuditLogsPage";
import type { PageId, User } from "./types";

export function App() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState<PageId>("overview");
  const session = useQuery<{ user: User }>({ queryKey: ["me"], queryFn: () => apiRequest("/auth/me"), retry: false });

  if (session.isLoading) return <div className="loader" dir="rtl">جاري تجهيز لوحة التحكم…</div>;
  if (session.isError || !session.data) return <LoginPage onSuccess={() => queryClient.invalidateQueries({ queryKey: ["me"] })} />;
  if (session.data.user.mustChangePassword) {
    return (
      <ChangePasswordPage
        user={session.data.user}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["me"] })}
      />
    );
  }

  return <DashboardLayout user={session.data.user} page={page} onNavigate={setPage}>
    {page === "overview" && <OverviewPage onNavigate={setPage} />}
    {page === "branding" && <BrandingPage />}
    {(page === "categories" || page === "products" || page === "locations") && <ResourcesPage type={page} />}
    {page === "qr" && <QrPage />}
    {page === "orders" && <OrdersPage />}
    {page === "ordering-settings" && <OrderingSettingsPage user={session.data.user} />}
    {page === "offers" && <OffersPage />}
    {page === "analytics" && <AnalyticsPage />}
    {page === "feedback" && <FeedbackPage />}
    {page === "staff" && <StaffPage user={session.data.user} />}
    {page === "audit-logs" && <AuditLogsPage user={session.data.user} />}
    {page === "account" && <AccountPage user={session.data.user} />}
  </DashboardLayout>;
}
