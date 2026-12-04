import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardLayout } from "../components/DashboardLayout";
import { AnalyticsPage } from "./AnalyticsPage";
import { FeedbackPage } from "./FeedbackPage";

function utcTodayOffset(daysBack: number): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysBack));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

describe("Phase B dashboard UI (analytics and feedback)", () => {
  it("shows Analytics and Feedback links in sidebar navigation", () => {
    const client = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <DashboardLayout
          user={{ name: "Editor User", email: "editor@test.com", role: "editor" }}
          page="analytics"
          onNavigate={() => {}}
        >
          <div />
        </DashboardLayout>
      </QueryClientProvider>,
    );
    expect(html).toContain("التحليلات");
    expect(html).toContain("آراء العملاء");
  });

  it("renders analytics metrics, clicks-not-sales distinction, and most requested products from saved orders", () => {
    const from = utcTodayOffset(29);
    const to = utcTodayOffset(0);
    const client = new QueryClient();
    client.setQueryData(["analytics", from, to], {
      range: { from, to },
      summary: {
        menuViews: 140,
        productViews: 82,
        addToCart: 35,
        checkoutClicks: 19,
        orderStarts: 15,
        confirmedOrders: 9,
        cancelledOrders: 2,
        pendingOrders: 4,
      },
      mostRequestedProducts: [
        {
          productId: "p1",
          name: { ar: "بقلاوة مشكلة", en: "Mixed Baklava" },
          salesUnit: "kg",
          orderCount: 6,
          confirmedOrderCount: 4,
          totalQuantity: 3.5,
          confirmedQuantity: 2,
        },
      ],
      productInterest: [
        {
          productId: "p2",
          name: { ar: "كنافة مانجو", en: "Mango Kunafa" },
          productViews: 40,
          addToCart: 12,
        },
      ],
      dailySeries: [],
    });

    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <AnalyticsPage />
      </QueryClientProvider>,
    );

    expect(html).toContain("زيارات المنيو");
    expect(html).toContain("الاهتمام بالمنتجات");
    expect(html).toContain("إضافات السلة");
    expect(html).toContain("ليست مبيعات مؤكدة");
    expect(html).toContain("بدايات الطلب المحفوظة");
    expect(html).toContain("الطلبات المؤكدة من الموظف");
    expect(html).toContain("الأصناف الأكثر طلبًا (من الطلبات المحفوظة)");
    expect(html).toContain("بقلاوة مشكلة");
    expect(html).toContain("3.5 كجم");
    expect(html).toContain("كنافة مانجو");
    expect(html).toContain("اليوم");
    expect(html).toContain("هذا الأسبوع");
    expect(html).toContain("هذا الشهر");
    expect(html).toContain("هذه السنة");
    expect(html).toContain("فترة محددة");
  });

  it("renders feedback counts, percentages, anonymity notice, and recent comments", () => {
    const client = new QueryClient();
    client.setQueryData(["feedback"], {
      total: 20,
      counts: { better: 14, same: 4, worse: 2 },
      percentages: { better: 70, same: 20, worse: 10 },
      recentComments: [
        {
          _id: "f1",
          rating: "better",
          comment: "المنيو الرقمي أسرع وأوضح بكثير",
          locale: "ar",
          createdAt: "2026-11-28T05:00:00.000Z",
        },
      ],
    });

    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <FeedbackPage />
      </QueryClientProvider>,
    );

    expect(html).toContain("70%");
    expect(html).toContain("20%");
    expect(html).toContain("10%");
    expect(html).toContain("المنيو الرقمي أسرع وأوضح بكثير");
    expect(html).toContain("مجهول بالكامل");
    expect(html).toContain("كل الفترات");
    expect(html).toContain("هذا الشهر");
    expect(html).toContain("هذه السنة");
  });
});
