import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { OrdersPage } from "./OrdersPage";

describe("orders dashboard", () => {
  it("shows the saved weight, selected option and preparation note", () => {
    const client = new QueryClient();
    client.setQueryData(["orders"], [{
      _id: "order-1", reference: "ORD-123", createdAt: "2026-11-28T12:00:00.000Z",
      status: "whatsapp_opened", total: 130,
      items: [{ name: { ar: "بقلاوة", en: "Baklava" }, salesUnit: "kg", quantity: 0.5, lineTotal: 130,
        note: "ربع فستق وربع سادة", choices: [{ groupName: { ar: "الحجم", en: "Size" }, choiceName: { ar: "كبير", en: "Large" }, priceDelta: 20 }] }],
    }]);
    const html = renderToStaticMarkup(<QueryClientProvider client={client}><OrdersPage /></QueryClientProvider>);
    expect(html).toContain("ORD-123");
    expect(html).toContain("0.5 كجم");
    expect(html).toContain("ربع فستق وربع سادة");
    expect(html).toContain("الحجم: كبير");
    expect(html).toContain("تأكيد الاستلام");
  });

  it("collapses multi-item orders to a balanced preview with a More Info button", () => {
    const client = new QueryClient();
    client.setQueryData(["orders"], [{
      _id: "order-2", reference: "ORD-456", createdAt: "2026-11-28T13:00:00.000Z",
      status: "confirmed", total: 420,
      items: [
        { name: { ar: "كنافة مانجو", en: "Mango Kunafa" }, salesUnit: "piece", quantity: 1, lineTotal: 120 },
        { name: { ar: "بسبوسة بالقشطة", en: "Basbousa" }, salesUnit: "kg", quantity: 1, lineTotal: 150 },
        { name: { ar: "جاتوه شوكولاتة", en: "Chocolate Gateau" }, salesUnit: "piece", quantity: 3, lineTotal: 150 },
      ],
    }]);
    const html = renderToStaticMarkup(<QueryClientProvider client={client}><OrdersPage /></QueryClientProvider>);
    expect(html).toContain("كنافة مانجو");
    expect(html).not.toContain("بسبوسة بالقشطة");
    expect(html).not.toContain("جاتوه شوكولاتة");
    expect(html).toContain("عرض المزيد (صنفان إضافيان)");
  });
});
