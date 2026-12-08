import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { apiRequest } from "./api/client";
import { BrandLoader } from "./components/BrandLoader";
import { DashboardLayout } from "./components/DashboardLayout";
import { Skeleton } from "./components/PageTitle";
import { canViewSection, getFirstAllowedPage, isSuperAdmin } from "./permissions";
import { dismissPwaSplash, isStandalonePwa } from "./pwa";
import { LoginPage } from "./pages/LoginPage";
import type { PageId, SectionKey, User } from "./types";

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
const RolesPage = lazy(() => import("./pages/RolesPage").then((m) => ({ default: m.RolesPage })));
const AuditLogsPage = lazy(() => import("./pages/AuditLogsPage").then((m) => ({ default: m.AuditLogsPage })));

const PAGE_SECTION_MAP: Partial<Record<PageId, SectionKey>> = {
  overview: "overview",
  branding: "branding",
  categories: "categories",
  products: "products",
  locations: "locations",
  orders: "orders",
  "ordering-settings": "ordering_settings",
  offers: "offers",
  analytics: "analytics",
  feedback: "feedback",
  staff: "staff",
  "audit-logs": "audit_logs",
  qr: "qr",
};

function canAccessPage(user: User, pageId: PageId): boolean {
  if (pageId === "account") return true;
  if (pageId === "roles") return isSuperAdmin(user);
  const section = PAGE_SECTION_MAP[pageId];
  return section ? canViewSection(user, section) : true;
}

export function App() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState<PageId>("overview");
  const pwaMountedAtRef = useRef<number>(Date.now());
  const isPwaRef = useRef<boolean>(isStandalonePwa());
  const session = useQuery<{ user: User }>({ queryKey: ["me"], queryFn: () => apiRequest("/auth/me"), retry: false });

  useEffect(() => {
    if (!isPwaRef.current) {
      dismissPwaSplash(document, 0);
      return;
    }
    document.documentElement.classList.add("pwa-standalone");
    const safetyTimer = window.setTimeout(() => {
      dismissPwaSplash(document);
    }, 4000);
    return () => window.clearTimeout(safetyTimer);
  }, []);

  useEffect(() => {
    if (!isPwaRef.current || session.isLoading) return;
    const elapsed = Date.now() - pwaMountedAtRef.current;
    const remaining = Math.max(0, 450 - elapsed);
    const timer = window.setTimeout(() => {
      dismissPwaSplash(document);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [session.isLoading]);

  let content: ReactNode;
  if (session.isLoading) {
    content = <BrandLoader label="جاري تجهيز لوحة التحكم" />;
  } else if (session.isError || !session.data) {
    content = <LoginPage onSuccess={() => queryClient.invalidateQueries({ queryKey: ["me"] })} />;
  } else if (session.data.user.mustChangePassword) {
    const currentUser = session.data.user;
    content = (
      <Suspense fallback={<BrandLoader label="جاري فتح صفحة تغيير كلمة المرور" />}>
        <ChangePasswordPage
          user={currentUser}
          onSuccess={() => queryClient.invalidateQueries({ queryKey: ["me"] })}
        />
      </Suspense>
    );
  } else {
    const currentUser = session.data.user;
    const activePage = canAccessPage(currentUser, page) ? page : getFirstAllowedPage(currentUser);
    content = (
      <DashboardLayout user={currentUser} page={activePage} onNavigate={setPage}>
        <Suspense fallback={<Skeleton />}>
          {activePage === "overview" && <OverviewPage user={currentUser} onNavigate={setPage} />}
          {activePage === "branding" && <BrandingPage user={currentUser} />}
          {(activePage === "categories" || activePage === "products" || activePage === "locations") && (
            <ResourcesPage type={activePage} user={currentUser} />
          )}
          {activePage === "qr" && <QrPage />}
          {activePage === "orders" && <OrdersPage user={currentUser} />}
          {activePage === "ordering-settings" && <OrderingSettingsPage user={currentUser} />}
          {activePage === "offers" && <OffersPage user={currentUser} />}
          {activePage === "analytics" && <AnalyticsPage />}
          {activePage === "feedback" && <FeedbackPage user={currentUser} />}
          {activePage === "staff" && <StaffPage user={currentUser} />}
          {activePage === "roles" && <RolesPage user={currentUser} />}
          {activePage === "audit-logs" && <AuditLogsPage user={currentUser} />}
          {activePage === "account" && <AccountPage user={currentUser} />}
        </Suspense>
      </DashboardLayout>
    );
  }

  return (
    <>
      {content}
      <Toaster
        position="top-center"
        dir="rtl"
        richColors
        closeButton
        toastOptions={{ className: "brand-sonner-toast" }}
      />
    </>
  );
}
