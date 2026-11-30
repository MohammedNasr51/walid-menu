import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardLayout } from "../components/DashboardLayout";
import { StaffPage } from "./StaffPage";
import { AuditLogsPage } from "./AuditLogsPage";
import { ChangePasswordPage } from "./ChangePasswordPage";

const ownerUser = { name: "Demo Owner", email: "owner@waleed-menu.demo", role: "owner" };
const editorUser = { name: "Sara Editor", email: "sara@waleed.test", role: "editor" };

describe("Phase A dashboard UI", () => {
  it("shows staff and audit-logs navigation to owners only and hides them from editors", () => {
    const ownerHtml = renderToStaticMarkup(
      <DashboardLayout user={ownerUser} page="overview" onNavigate={() => {}}>
        <div />
      </DashboardLayout>,
    );
    expect(ownerHtml).toContain("الموظفون");
    expect(ownerHtml).toContain("سجل النشاط");

    const editorHtml = renderToStaticMarkup(
      <DashboardLayout user={editorUser} page="overview" onNavigate={() => {}}>
        <div />
      </DashboardLayout>,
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
    client.setQueryData(["audit-logs", ""], {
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
});
