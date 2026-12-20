import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Locations, resolveBranchMapUrl } from "./Locations";
import type { Location } from "../types";

const t = (value?: { ar?: string; en?: string }) => value?.ar || value?.en || "";

describe("Locations with Google Maps", () => {
  it("renders a Google Maps button using the configured mapUrl when provided", () => {
    const locations: Location[] = [
      {
        _id: "loc-1",
        label: { ar: "فرع المنزلة", en: "El Manzala Branch" },
        address: { ar: "شارع الجيش بجوار البنك الأهلي", en: "El Geish St" },
        openingHours: { ar: "يومياً 9 ص - 12 ص", en: "Daily 9 AM - 12 AM" },
        phone: "01280001553",
        mapUrl: "https://maps.app.goo.gl/exampleBranchPin",
      },
    ];

    const html = renderToStaticMarkup(<Locations locations={locations} language="ar" t={t} />);
    expect(html).toContain("https://maps.app.goo.gl/exampleBranchPin");
    expect(html).toContain("الموقع على خرائط جوجل");
    expect(html).toContain("tel:01280001553");
  });

  it("falls back to a Google Maps search URL from label and address when mapUrl is absent or unsafe", () => {
    const noMapLoc: Location = {
      _id: "loc-2",
      label: { ar: "فرع المنصورة", en: "Mansoura Branch" },
      address: { ar: "شارع الجمهورية", en: "Gomhoria St" },
      openingHours: { ar: "10 ص - 11 م", en: "10 AM - 11 PM" },
      phone: "01012345678",
      mapUrl: "javascript:alert(1)",
    };

    const resolved = resolveBranchMapUrl(noMapLoc, t);
    expect(resolved.startsWith("https://www.google.com/maps/search/?api=1&query=")).toBe(true);
    expect(decodeURIComponent(resolved)).toContain("فرع المنصورة");
    expect(decodeURIComponent(resolved)).toContain("شارع الجمهورية");
  });
});
