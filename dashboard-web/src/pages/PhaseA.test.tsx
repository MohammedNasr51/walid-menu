import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardLayout } from "../components/DashboardLayout";
import { BrandingPage } from "./BrandingPage";
import { RolesPage } from "./RolesPage";
import { StaffPage } from "./StaffPage";
import { AuditLogsPage } from "./AuditLogsPage";
import { ChangePasswordPage } from "./ChangePasswordPage";

const ownerUser = { name: "Demo Owner", email: "owner@waleed-menu.demo", role: "owner" };
const editorUser = { name: "Sara Editor", email: "sara@waleed.test", role: "editor" };
const cashierUser = {
  name: "Ahmed Cashier",
  email: "cashier@waleed.test",
  role: "editor",
  customRoleId: "r1",
  customRoleName: "كاشير الطلبات",
  permissions: {
    overview: "none" as const,
    branding: "none" as const,
    categories: "none" as const,
    products: "view" as const,
    offers: "none" as const,
    orders: "edit" as const,
    ordering_settings: "none" as const,
    analytics: "none" as const,
    feedback: "none" as const,
    locations: "none" as const,
    qr: "none" as const,
    staff: "none" as const,
    audit_logs: "none" as const,
  },
};

describe("Phase A dashboard UI", () => {
  it("shows staff and audit-logs navigation to owners only and hides them from editors", () => {
    const client = new QueryClient();
    const ownerHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <DashboardLayout user={ownerUser} page="overview" onNavigate={() => {}}>
          <div />
        </DashboardLayout>
      </QueryClientProvider>,
    );
    expect(ownerHtml).toContain("الموظفون");
    expect(ownerHtml).toContain("سجل النشاط");

    const editorHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <DashboardLayout user={editorUser} page="overview" onNavigate={() => {}}>
          <div />
        </DashboardLayout>
      </QueryClientProvider>,
    );
    expect(editorHtml).not.toContain("الموظفون");
    expect(editorHtml).not.toContain("سجل النشاط");
  });

  it("renders staff accounts and editor actions for owner, and blocks editor access", () => {
    const client = new QueryClient();
    client.setQueryData(["staff"], {
      users: [
        {
          _id: "u1",
          name: "Demo Owner",
          email: "owner@waleed-menu.demo",
          role: "owner",
          active: true,
          mustChangePassword: false,
          createdAt: "2026-11-20T10:00:00.000Z",
          disabledAt: null,
        },
        {
          _id: "u2",
          name: "Sara Cashier",
          email: "sara@waleed.test",
          role: "editor",
          active: true,
          mustChangePassword: true,
          createdAt: "2026-11-28T01:00:00.000Z",
          disabledAt: null,
        },
      ],
    });

    const ownerHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <StaffPage user={ownerUser} />
      </QueryClientProvider>,
    );
    expect(ownerHtml).toContain("Sara Cashier");
    expect(ownerHtml).toContain("بانتظار تغيير كلمة المرور");
    expect(ownerHtml).toContain("إعادة تعيين كلمة المرور");
    expect(ownerHtml).toContain("تعطيل الحساب");

    const editorHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <StaffPage user={editorUser} />
      </QueryClientProvider>,
    );
    expect(editorHtml).toContain("هذه الصفحة متاحة لمدير الحساب فقط.");
    expect(editorHtml).not.toContain("إنشاء حساب محرر");
  });

  it("renders structured before/after audit entries, legacy badge, and blocks editors", () => {
    const client = new QueryClient();
    client.setQueryData(["audit-logs", "", "", "", ""], {
      pages: [
        {
          logs: [
            {
              _id: "a1",
              createdAt: "2026-11-28T03:00:00.000Z",
              actor: { userId: "u1", name: "Demo Owner", email: "owner@waleed-menu.demo", role: "owner" },
              action: "update",
              entity: "product",
              entityId: "p1",
              summary: "Updated product: بقلاوة",
              before: { basePrice: 120 },
              after: { basePrice: 150 },
              isLegacy: false,
            },
            {
              _id: "a2",
              createdAt: "2026-11-25T10:00:00.000Z",
              actor: { userId: "u1", name: "Demo Owner", email: "owner@waleed-menu.demo", role: "owner" },
              action: "create",
              entity: "product",
              entityId: "p1",
              summary: "",
              before: null,
              after: null,
              isLegacy: true,
            },
          ],
          hasMore: true,
          nextSkip: 2,
        },
      ],
      pageParams: [0],
    });

    const ownerHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <AuditLogsPage user={ownerUser} />
      </QueryClientProvider>,
    );
    expect(ownerHtml).toContain("Demo Owner");
    expect(ownerHtml).toContain("قبل التغيير");
    expect(ownerHtml).toContain("بعد التغيير");
    expect(ownerHtml).toContain("120");
    expect(ownerHtml).toContain("150");
    expect(ownerHtml).toContain("سجل قديم");
    expect(ownerHtml).toContain("كل التواريخ");
    expect(ownerHtml).toContain("تحميل المزيد من السجلات");

    const editorHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <AuditLogsPage user={editorUser} />
      </QueryClientProvider>,
    );
    expect(editorHtml).toContain("سجل النشاط متاح لمدير الحساب فقط.");
    expect(editorHtml).not.toContain("قبل التغيير");
  });

  it("renders forced password change page for first-time editor login", () => {
    const html = renderToStaticMarkup(
      <ChangePasswordPage
        user={{ ...editorUser, mustChangePassword: true }}
        onSuccess={() => {}}
      />,
    );
    expect(html).toContain("تغيير كلمة المرور المؤقتة");
    expect(html).toContain("Sara Editor");
    expect(html).toContain("حفظ كلمة المرور والدخول");
  });

  it("filters navigation by custom permissions and shows RolesPage only to super-admin", () => {
    const client = new QueryClient();
    const ownerHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <DashboardLayout user={ownerUser} page="overview" onNavigate={() => {}}>
          <div />
        </DashboardLayout>
      </QueryClientProvider>,
    );
    expect(ownerHtml).toContain("الأدوار والصلاحيات");

    const cashierHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <DashboardLayout user={cashierUser} page="orders" onNavigate={() => {}}>
          <div />
        </DashboardLayout>
      </QueryClientProvider>,
    );
    expect(cashierHtml).toContain("الطلبات");
    expect(cashierHtml).toContain("المنتجات");
    expect(cashierHtml).toContain("كاشير الطلبات");
    expect(cashierHtml).not.toContain("الأدوار والصلاحيات");
    expect(cashierHtml).not.toContain("الهوية");
    expect(cashierHtml).not.toContain("الموظفون");

    client.setQueryData(["roles"], { roles: [] });
    const rolesHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <RolesPage user={ownerUser} />
      </QueryClientProvider>,
    );
    expect(rolesHtml).toContain("إنشاء دور جديد");

    const blockedRolesHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <RolesPage user={editorUser} />
      </QueryClientProvider>,
    );
    expect(blockedRolesHtml).toContain("متاحة للمشرف العام");
  });

  it("displays actor role prominently in audit logs and supports configurable footer + defaults in BrandingPage", () => {
    const client = new QueryClient();
    client.setQueryData(["audit-logs", "", "", "", ""], {
      pages: [
        {
          logs: [
            {
              _id: "a10",
              createdAt: "2026-12-04T12:00:00.000Z",
              actor: {
                userId: "u5",
                name: "أحمد كاشير",
                email: "cashier@waleed.test",
                role: "editor",
                roleName: "كاشير الطلبات",
              },
              action: "status_change",
              entity: "order",
              entityId: "o1",
              summary: "Order #ORD-1 status changed from whatsapp_opened to confirmed",
              before: { status: "whatsapp_opened" },
              after: { status: "confirmed" },
              isLegacy: false,
            },
          ],
          hasMore: false,
          nextSkip: null,
        },
      ],
      pageParams: [0],
    });

    const auditHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <AuditLogsPage user={ownerUser} />
      </QueryClientProvider>,
    );
    expect(auditHtml).toContain("الدور: كاشير الطلبات");
    expect(auditHtml).toContain("تصفية حسب الدور");

    client.setQueryData(["branding"], {
      businessName: { ar: "حلواني وليد", en: "Waleed" },
      slogan: { ar: "حليها", en: "Sweet" },
      logo: "/logo.png",
      primaryColor: "#186462",
      secondaryColor: "#cd914d",
      backgroundColor: "#fbf7ef",
      arabicFont: "Cairo",
      englishFont: "Inter",
      cardStyle: "soft",
      layout: "grid",
      showProductImages: true,
    });
    const brandingHtml = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <BrandingPage user={ownerUser} />
      </QueryClientProvider>,
    );
    expect(brandingHtml).toContain("استعادة البيانات الافتراضية");
    expect(brandingHtml).toContain("إعدادات تذييل الصفحة");
    expect(brandingHtml).toContain("واتساب والسوشيال");
  });
});
