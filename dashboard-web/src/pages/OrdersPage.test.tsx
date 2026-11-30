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
});
