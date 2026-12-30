import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import { apiRequest, subscribeUnauthorized } from "./api/client";
import { BrandLoader } from "./components/BrandLoader";
import { DashboardErrorBoundary } from "./components/DashboardErrorBoundary";
import { DashboardLayout } from "./components/DashboardLayout";
import { Skeleton, type SkeletonVariant } from "./components/PageTitle";
import { canViewSection, getFirstAllowedPage, isSuperAdmin } from "./permissions";
import { dismissPwaSplash, isStandalonePwa } from "./pwa";
import { PAGE_TITLES, readCurrentRoutePage, syncBrowserUrl } from "./routing";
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
  const [page, setPage] = useState<PageId>(readCurrentRoutePage);
  const [focusedEntity, setFocusedEntity] = useState<{ page: PageId; id: string } | null>(null);
  const pwaMountedAtRef = useRef<number>(Date.now());
  const isPwaRef = useRef<boolean>(isStandalonePwa());
  const [pwaSplashHidden, setPwaSplashHidden] = useState<boolean>(() => !isPwaRef.current);
  const wasAuthenticatedRef = useRef<boolean>(false);
  const session = useQuery<{ user: User } | null>({
    queryKey: ["me"],
    queryFn: () => apiRequest<{ user: User }>("/auth/me"),
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });

  const navigate = useCallback((nextPage: PageId, options?: { focusEntityId?: string }) => {
    setPage(nextPage);
    if (options?.focusEntityId) {
      setFocusedEntity({ page: nextPage, id: options.focusEntityId });
    } else {
      setFocusedEntity(null);
    }
    syncBrowserUrl(nextPage, "push");
    if (typeof window !== "undefined" && !options?.focusEntityId) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPage(readCurrentRoutePage());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const currentUser = session.data?.user;

  useEffect(() => {
    if (currentUser) {
      wasAuthenticatedRef.current = true;
    }
  }, [currentUser]);

  useEffect(() => {
    return subscribeUnauthorized(() => {
      const hadActiveSession = wasAuthenticatedRef.current;
      wasAuthenticatedRef.current = false;
      void queryClient.cancelQueries();
      queryClient.setQueryData(["me"], null);
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
      if (hadActiveSession) {
        toast.info("انتهت جلستك، يرجى تسجيل الدخول مرة أخرى.", { id: "session-expired" });
      }
    });
  }, [queryClient]);

  const resolvedPage =
    currentUser && !currentUser.mustChangePassword
      ? (canAccessPage(currentUser, page) ? page : getFirstAllowedPage(currentUser))
      : null;

  useEffect(() => {
    if (!resolvedPage) return;
    syncBrowserUrl(resolvedPage, "replace");
    document.title = `${PAGE_TITLES[resolvedPage]} · إدارة منيو وليد الطنطاوي`;
  }, [resolvedPage]);

  useEffect(() => {
    if (!isPwaRef.current) {
      dismissPwaSplash(document, 0);
      setPwaSplashHidden(true);
      return;
    }
    document.documentElement.classList.add("pwa-standalone");
    const safetyTimer = window.setTimeout(() => {
      dismissPwaSplash(document);
      setPwaSplashHidden(true);
    }, 4000);
    return () => window.clearTimeout(safetyTimer);
  }, []);

  useEffect(() => {
    if (!isPwaRef.current || session.isLoading) return;
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    const elapsed = Date.now() - pwaMountedAtRef.current;
    const remaining = Math.max(0, 450 - elapsed);
    const timer = window.setTimeout(() => {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          if (!cancelled) {
            dismissPwaSplash(document);
            setPwaSplashHidden(true);
          }
        });
      });
    }, remaining);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [session.isLoading]);

  let content: ReactNode;
  if (session.isLoading) {
    content = isPwaRef.current && !pwaSplashHidden
      ? <div className="loader" role="status" aria-busy="true" aria-label="جاري تجهيز لوحة التحكم" />
      : <BrandLoader label="جاري تجهيز لوحة التحكم" />;
  } else if (session.isError || !currentUser) {
    content = <LoginPage onSuccess={() => queryClient.invalidateQueries({ queryKey: ["me"] })} />;
  } else if (currentUser.mustChangePassword) {
    content = (
      <Suspense fallback={<BrandLoader label="جاري فتح صفحة تغيير كلمة المرور" />}>
        <ChangePasswordPage
          user={currentUser}
          onSuccess={() => queryClient.invalidateQueries({ queryKey: ["me"] })}
        />
      </Suspense>
    );
  } else {
    const loggedInUser = currentUser;
    const activePage = resolvedPage ?? getFirstAllowedPage(loggedInUser);
    const suspenseVariant: SkeletonVariant =
      activePage === "categories" || activePage === "products" || activePage === "locations"
        ? "table"
        : activePage === "ordering-settings"
          ? "settings"
          : activePage === "audit-logs"
            ? "audit"
            : activePage === "account"
              ? "default"
              : activePage;
    content = (
      <DashboardLayout user={loggedInUser} page={activePage} onNavigate={navigate}>
        <DashboardErrorBoundary resetKey={activePage}>
          <Suspense fallback={<Skeleton variant={suspenseVariant} withHeader />}>
            {activePage === "overview" && <OverviewPage user={loggedInUser} onNavigate={navigate} />}
            {activePage === "branding" && <BrandingPage user={loggedInUser} />}
            {(activePage === "categories" || activePage === "products" || activePage === "locations") && (
              <ResourcesPage type={activePage} user={loggedInUser} />
            )}
            {activePage === "qr" && <QrPage />}
            {activePage === "orders" && (
              <OrdersPage
                user={loggedInUser}
                focusOrderId={focusedEntity?.page === "orders" ? focusedEntity.id : null}
                onFocusOrderHandled={() => setFocusedEntity(null)}
              />
            )}
            {activePage === "ordering-settings" && <OrderingSettingsPage user={loggedInUser} />}
            {activePage === "offers" && <OffersPage user={loggedInUser} />}
            {activePage === "analytics" && <AnalyticsPage />}
            {activePage === "feedback" && (
              <FeedbackPage
                user={loggedInUser}
                focusFeedbackId={focusedEntity?.page === "feedback" ? focusedEntity.id : null}
                onFocusFeedbackHandled={() => setFocusedEntity(null)}
              />
            )}
            {activePage === "staff" && <StaffPage user={loggedInUser} />}
            {activePage === "roles" && <RolesPage user={loggedInUser} />}
            {activePage === "audit-logs" && (
              <AuditLogsPage
                user={loggedInUser}
                focusAuditId={focusedEntity?.page === "audit-logs" ? focusedEntity.id : null}
                onFocusAuditHandled={() => setFocusedEntity(null)}
              />
            )}
            {activePage === "account" && <AccountPage user={loggedInUser} />}
          </Suspense>
        </DashboardErrorBoundary>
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
