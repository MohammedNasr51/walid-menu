import { Suspense, lazy, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "./api/client";
import { BrandLoader } from "./components/BrandLoader";
import { DashboardLayout } from "./components/DashboardLayout";
import { Skeleton } from "./components/PageTitle";
import { LoginPage } from "./pages/LoginPage";
import type { PageId, User } from "./types";

const ChangePasswordPage = lazy(() => import("./pages/ChangePasswordPage").then((m) => ({ default: m.ChangePasswordPage })));
const OverviewPage = lazy(() => import("./pages/OverviewPage").then((m) => ({ default: m.OverviewPage })));
const BrandingPage = lazy(() => import("./pages/BrandingPage").then((m) => ({ default: m.BrandingPage })));
const ResourcesPage = lazy(() => import("./pages/ResourcesPage").then((m) => ({ default: m.ResourcesPage })));
const QrPage = lazy(() => import("./pages/QrPage").then((m) => ({ default: m.QrPage })));
const AccountPage = lazy(() => import("./pages/AccountPage").then((m) => ({ default: m.AccountPage })));
const OrdersPage = lazy(() => import("./pages/OrdersPage").then((m) => ({ default: m.OrdersPage })));
const OrderingSettingsPage = lazy(() => import("./pages/OrderingSettingsPage").then((m) => ({ default: m.OrderingSettingsPage })));
const OffersPage = lazy(() => import("./pages/OffersPage").then((m) => ({ default: m.OffersPage })));
const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage").then((m) => ({ default: m.AnalyticsPage })));
const FeedbackPage = lazy(() => import("./pages/FeedbackPage").then((m) => ({ default: m.FeedbackPage })));
const StaffPage = lazy(() => import("./pages/StaffPage").then((m) => ({ default: m.StaffPage })));
const AuditLogsPage = lazy(() => import("./pages/AuditLogsPage").then((m) => ({ default: m.AuditLogsPage })));

export function App() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState<PageId>("overview");
  const session = useQuery<{ user: User }>({ queryKey: ["me"], queryFn: () => apiRequest("/auth/me"), retry: false });

  if (session.isLoading) return <BrandLoader label="جاري تجهيز لوحة التحكم" />;
  if (session.isError || !session.data) return <LoginPage onSuccess={() => queryClient.invalidateQueries({ queryKey: ["me"] })} />;
  if (session.data.user.mustChangePassword) {
    return (
      <Suspense fallback={<BrandLoader label="جاري فتح صفحة تغيير كلمة المرور" />}>
        <ChangePasswordPage
          user={session.data.user}
          onSuccess={() => queryClient.invalidateQueries({ queryKey: ["me"] })}
        />
      </Suspense>
    );
  }

  return <DashboardLayout user={session.data.user} page={page} onNavigate={setPage}>
    <Suspense fallback={<Skeleton />}>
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
    </Suspense>
  </DashboardLayout>;
}
