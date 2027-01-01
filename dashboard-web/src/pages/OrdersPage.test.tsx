import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { OrderDetailModal } from "../components/OrderDetailModal";
import { getTodayRange } from "../dateRange";
import { OrdersPage } from "./OrdersPage";

describe("orders dashboard table & detail modal", () => {
  it("renders orders in a scannable table with customer name, phone, address, and quick actions", () => {
    const client = new QueryClient();
    const today = getTodayRange();
    client.setQueryData(["orders", today.from, today.to], [{
      _id: "order-1",
      reference: "ORD-123",
      createdAt: "2026-11-28T12:00:00.000Z",
      status: "whatsapp_opened",
      total: 130,
      customer: {
        orderType: "delivery",
        name: "أحمد محمود",
        phone: "01012345678",
        address: "شارع الجيش عمارة 14",
      },
      items: [{
        name: { ar: "بقلاوة", en: "Baklava" },
        salesUnit: "kg",
        quantity: 0.5,
        lineTotal: 130,
      }],
    }]);
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}><OrdersPage /></QueryClientProvider>,
    );
    expect(html).toContain("<table");
    expect(html).toContain("#ORD-123");
    expect(html).toContain("أحمد محمود");
    expect(html).toContain("01012345678");
    expect(html).toContain("شارع الجيش عمارة 14");
    expect(html).toContain("بقلاوة");
    expect(html).toContain("عرض");
    expect(html).toContain("تأكيد الطلب #ORD-123");
  });

  it("renders OrderDetailModal with full customer verification info, weights, options, and notes", () => {
    const html = renderToStaticMarkup(
      <OrderDetailModal
        order={{
          _id: "order-1",
          reference: "ORD-123",
          createdAt: "2026-11-28T12:00:00.000Z",
          status: "whatsapp_opened",
          total: 155,
          deliveryFee: 25,
          orderNote: "تغليف هدية",
          customer: {
            orderType: "delivery",
            name: "أحمد محمود",
            phone: "01012345678",
            address: "شارع الجيش عمارة 14",
          },
          items: [{
            name: { ar: "بقلاوة", en: "Baklava" },
            salesUnit: "kg",
            quantity: 0.5,
            lineTotal: 130,
            note: "ربع فستق وربع سادة",
            choices: [{
              groupName: { ar: "الحجم", en: "Size" },
              choiceName: { ar: "كبير", en: "Large" },
              priceDelta: 20,
            }],
          }],
        }}
        canEdit={true}
        pending={false}
        onConfirmOrder={() => {}}
        onRequestCancel={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain("بيانات العميل والتحقق");
    expect(html).toContain("أحمد محمود");
    expect(html).toContain("01012345678");
    expect(html).toContain("شارع الجيش عمارة 14");
    expect(html).toContain("0.5 كجم");
    expect(html).toContain("ربع فستق وربع سادة");
    expect(html).toContain("الحجم: كبير");
    expect(html).toContain("تغليف هدية");
    expect(html).toContain("تأكيد الاستلام");
  });
});
