import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardLayout } from "../components/DashboardLayout";
import { OffersPage } from "./OffersPage";
import { OrderingSettingsPage } from "./OrderingSettingsPage";

describe("Phase C dashboard UI (offers)", () => {
  it("shows Offers navigation item for staff", () => {
    const client = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <DashboardLayout
          user={{ name: "Editor User", email: "editor@test.com", role: "editor" }}
          page="offers"
          onNavigate={() => {}}
        >
          <div />
        </DashboardLayout>
      </QueryClientProvider>,
    );
    expect(html).toContain("العروض");
  });

  it("renders offers list, customer cart preview panel, savings, and schedule", () => {
    const client = new QueryClient();
    client.setQueryData(["products"], [
      {
        _id: "p1",
        name: { ar: "بقلاوة مشكلة", en: "Mixed Baklava" },
        basePrice: 200,
        salesUnit: "kg",
        available: true,
      },
    ]);
    client.setQueryData(["offers"], {
      offers: [
        {
          _id: "o1",
          title: { ar: "بوكس السعادة", en: "Happiness Box" },
          description: { ar: "نصف كيلو بقلاوة بخصم خاص", en: "0.5 kg Baklava special" },
          badge: { ar: "وفر 20%", en: "Save 20%" },
          image: "/products/seasonal-offers.jpg",
          discount: { type: "percentage", value: 20 },
          validFrom: "2026-11-28T00:00:00.000Z",
          validTo: "2026-12-05T23:59:59.000Z",
          active: true,
          sortOrder: 0,
          status: "active",
          regularTotal: 100,
          discountAmount: 20,
          offerTotal: 80,
          items: [
            {
              productId: "p1",
              productName: { ar: "بقلاوة مشكلة", en: "Mixed Baklava" },
              salesUnit: "kg",
              available: true,
              quantity: 0.5,
              choices: [],
              choiceLabels: [],
              note: "فستق ولوز",
              unitPrice: 200,
              regularLineTotal: 100,
              discountAmount: 20,
              lineTotal: 80,
            },
          ],
        },
      ],
    });

    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <OffersPage />
      </QueryClientProvider>,
    );

    expect(html).toContain("معاينة ما سيُضاف إلى سلة العميل");
    expect(html).toContain("بوكس السعادة");
    expect(html).toContain("نشط الآن");
    expect(html).toContain("وفر 20 ج.م");
    expect(html).toContain("0.5 كجم");
    expect(html).toContain("فستق ولوز");
    expect(html).toContain("80 ج.م");
  });

  it("renders configurable social media links alongside WhatsApp ordering number", () => {
    const client = new QueryClient();
    client.setQueryData(["ordering-settings"], {
      orderingWhatsapp: "201280001553",
      socialLinks: {
        facebook: "https://facebook.com/waleedsweets",
        instagram: "https://instagram.com/waleedsweets",
        tiktok: "https://tiktok.com/@waleedsweets",
        whatsapp: "https://wa.me/201280001553",
      },
    });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <OrderingSettingsPage user={{ name: "Owner", email: "o@test.com", role: "owner" }} />
      </QueryClientProvider>,
    );
    expect(html).toContain("روابط التواصل الاجتماعي");
    expect(html).toContain("https://facebook.com/waleedsweets");
    expect(html).toContain("https://tiktok.com/@waleedsweets");
    expect(html).toContain("حفظ روابط التواصل");
  });
});
