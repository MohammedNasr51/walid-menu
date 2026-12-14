import { expect, test } from "@playwright/test";

const menuOrigin = "http://127.0.0.1:5173";
const dashboardOrigin = "http://127.0.0.1:4174";
const productId = "64b000000000000000000001";

test("customer can add a product, save an order, and reach the WhatsApp handoff", async ({ page }) => {
  let savedOrder: Record<string, any> | null = null;
  await page.route("**/api/public/waleed-eltantawy/menu", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      tenant: { orderingWhatsapp: "201234567890" },
      branding: {
        businessName: { ar: "مقهى الاختبار", en: "Test Cafe" },
        slogan: { ar: "منيو الاختبار", en: "Test menu" },
        primaryColor: "#186462",
        secondaryColor: "#cd914d",
        backgroundColor: "#f7f3ec",
        showProductImages: false,
      },
      categories: [{ _id: "64b000000000000000000002", name: { ar: "حلويات", en: "Desserts" }, description: { ar: "", en: "" } }],
      products: [{
        _id: productId,
        categoryId: "64b000000000000000000002",
        name: { ar: "كنافة اختبار", en: "Test Kunafa" },
        description: { ar: "منتج تجريبي", en: "Test product" },
        basePrice: 120,
        salesUnit: "piece",
        available: true,
        featured: false,
        tags: [],
        variantGroups: [],
        extraGroups: [],
      }],
      locations: [],
      offers: [],
      publicReviews: [],
    }),
  }));
  await page.route("**/api/public/waleed-eltantawy/events", (route) => route.fulfill({ status: 202, body: "{}" }));
  await page.route("**/api/public/waleed-eltantawy/orders", async (route) => {
    savedOrder = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ whatsappUrl: "https://wa.me/201234567890?text=Test%20order" }),
    });
  });
  await page.route("https://wa.me/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "WhatsApp handoff" }));

  await page.goto(`${menuOrigin}/waleed-eltantawy`);
  await page.getByRole("button", { name: "إضافة كنافة اختبار إلى السلة", exact: true }).click();
  await page.getByRole("button", { name: /السلة: 1 أصناف/ }).click();
  await page.getByLabel("الاسم").fill("أحمد علي");
  await page.getByLabel("رقم الهاتف").fill("01012345678");
  await page.getByLabel("العنوان بالتفصيل").fill("شارع الجمهورية، المنصورة");
  await page.getByRole("button", { name: "اطلب عبر واتساب" }).click();

  await expect.poll(() => savedOrder).not.toBeNull();
  expect(savedOrder?.items).toEqual([{ productId, quantity: 1, choices: [], note: "" }]);
  expect(savedOrder?.customer).toEqual({
    orderType: "delivery",
    name: "أحمد علي",
    phone: "01012345678",
    address: "شارع الجمهورية، المنصورة",
    branch: "",
  });
  expect(savedOrder?.attemptId).toEqual(expect.any(String));
  await expect(page).toHaveURL(/^https:\/\/wa\.me\//);
  await page.goto(`${menuOrigin}/waleed-eltantawy`);
  await expect(page.getByRole("button", { name: /السلة: 0 أصناف/ })).toBeVisible();
});

test("dashboard login uses its own origin and keeps the session after reload", async ({ page }) => {
  const authRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/auth/")) authRequests.push(request.url());
  });

  await page.goto(dashboardOrigin);
  await page.locator('input[type="email"]').fill("owner@test.example");
  await page.locator('input[type="password"]').fill("test-password");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await expect(page.getByRole("banner").getByText("Owner E2E")).toBeVisible();
  expect(authRequests.every((url) => new URL(url).origin === dashboardOrigin)).toBe(true);
  expect((await page.context().cookies(dashboardOrigin)).some((cookie) => cookie.name === "menu_session")).toBe(true);

  await page.reload();
  await expect(page.getByRole("banner").getByText("Owner E2E")).toBeVisible();
});
