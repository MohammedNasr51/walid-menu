import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { Branding, Category, Location, MenuPublication, Product, Tenant, User } from "./models.ts";
import { env } from "./config.ts";

const localized = (ar: string, en: string) => ({ ar, en });

const demoCategories = [
  { name: localized("حلويات شرقية", "Oriental Sweets"), image: "/products/oriental-sweets.jpg" },
  { name: localized("التورت والكيك", "Cakes"), image: "/products/cakes.jpg" },
  { name: localized("المخبوزات والفطائر", "Bakery & Pastries"), image: "/products/bakery.jpg" },
  { name: localized("الديزرت", "Desserts"), image: "/products/desserts.jpg" },
  { name: localized("المشروبات", "Drinks"), image: "/products/drinks.jpg" },
  { name: localized("عروض موسمية", "Seasonal Offers"), image: "/products/seasonal-offers.jpg" },
];

const productNames = [
  [localized("بقلاوة مشكلة", "Mixed Baklava"), localized("كنافة مانجو", "Mango Kunafa"), localized("بسبوسة مكسرات", "Nut Basbousa"), localized("أم علي", "Om Ali")],
  [localized("تورتة شوكولاتة", "Chocolate Cake"), localized("تورتة فواكه", "Fruit Cake"), localized("تورتة عجين سكر", "Custom Fondant Cake"), localized("ريد فيلفت", "Red Velvet Cake")],
  [localized("دانش", "Danish Pastry"), localized("كرواسون جبنة", "Cheese Croissant"), localized("فطير رول رومي شيدر", "Turkey Cheddar Roll"), localized("سينابون", "Cinnamon Roll")],
  [localized("مولتن كيك", "Molten Cake"), localized("زلابية صوصات", "Zalabya with Sauces"), localized("تشيز كيك", "Cheesecake"), localized("وافل فواكه", "Fruit Waffle")],
  [localized("لاتيه", "Latte"), localized("فراولة شيك", "Strawberry Shake"), localized("آيس ماتشا فراولة", "Iced Strawberry Matcha"), localized("قهوة تركي", "Turkish Coffee")],
  [localized("بوكس السعادة", "Happiness Box"), localized("عرض العيلة", "Family Offer"), localized("بوكس ميني تارت", "Mini Tart Box"), localized("كومبو القهوة", "Coffee Combo")],
];

export async function seed() {
  await mongoose.connect(env.mongoUri);
  await Promise.all([
    Tenant.deleteMany({}), User.deleteMany({}), Branding.deleteMany({}), Category.deleteMany({}),
    Product.deleteMany({}), Location.deleteMany({}), MenuPublication.deleteMany({}),
  ]);

  const tenant = await Tenant.create({
    name: localized("حلواني وليد الطنطاوي", "Waleed Eltantawy Patisserie"),
    slug: "waleed-eltantawy",
    currency: "EGP",
    socialLinks: {
      facebook: "https://www.facebook.com/WaleedELtantawySweet",
      instagram: "https://instagram.com/",
    },
  });

  await User.create({
    tenantId: tenant._id,
    name: "Demo Owner",
    email: "owner@waleed-menu.demo",
    passwordHash: await bcrypt.hash("WaleedDemo123!", 12),
    role: "owner",
  });

  await Branding.create({
    tenantId: tenant._id,
    businessName: tenant.name,
    slogan: localized("حليها علينا", "Leave the sweetness to us"),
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

  const categories = await Category.insertMany(demoCategories.map((category, index) => ({
    tenantId: tenant._id,
    name: category.name,
    description: localized("اختيارات طازجة محضّرة بعناية", "Fresh selections prepared with care"),
    image: category.image,
    sortOrder: index,
    visible: true,
  })));

  const products = categories.flatMap((category, categoryIndex) =>
    productNames[categoryIndex].map((name, productIndex) => {
      const regularPrice = 42 + categoryIndex * 16 + productIndex * 9;
      const oldPrice = productIndex === 0 ? 80 + categoryIndex * 20 : undefined;
      const basePrice = oldPrice ? Number((oldPrice * 0.85).toFixed(2)) : regularPrice;
      return {
        tenantId: tenant._id,
        categoryId: category._id,
        name,
        description: localized(
          "مذاق غني محضّر يومياً بمكونات مختارة وجودة تليق بكل مناسبة.",
          "A rich flavour, prepared daily with selected ingredients for every occasion.",
        ),
        image: demoCategories[categoryIndex].image,
        basePrice,
        oldPrice,
        discount: oldPrice ? { type: "percentage", value: 15 } : { type: "none", value: 0 },
        available: !(productIndex === 3 && categoryIndex < 3),
        featured: productIndex === 1 && categoryIndex < 4,
        tags: productIndex === 1
          ? [localized("الأكثر طلباً", "Bestseller")]
          : productIndex === 2 ? [localized("جديد", "New")] : [],
        variantGroups: productIndex === 0 ? [{
          name: localized("الحجم", "Size"), type: "single", required: true,
          choices: [
            { name: localized("صغير", "Small"), priceDelta: 0 },
            { name: localized("وسط", "Medium"), priceDelta: 20 },
            { name: localized("كبير", "Large"), priceDelta: 40 },
          ],
        }] : [],
        extraGroups: productIndex === 1 ? [{
          name: localized("إضافات", "Extras"), type: "multi", required: false,
          choices: [
            { name: localized("صوص شوكولاتة", "Chocolate sauce"), priceDelta: 10 },
            { name: localized("مكسرات", "Nuts"), priceDelta: 15 },
          ],
        }] : [],
        sortOrder: productIndex,
      };
    }),
  );
  await Product.insertMany(products);

  await Location.insertMany([
    {
      tenantId: tenant._id,
      label: localized("الفرع الأول", "Branch One"),
      address: localized("المنزلة - الطريق الزراعي بجوار كوبري العزيزة", "El-Manzala, Agricultural Road, beside Al-Aziza Bridge"),
      phone: "01280001553",
      openingHours: localized("يومياً من 9 ص إلى 12 م", "Daily, 9 AM–12 AM"),
      sortOrder: 0,
      visible: true,
    },
    {
      tenantId: tenant._id,
      label: localized("الفرع الثاني", "Branch Two"),
      address: localized("المنزلة - بجوار مجلس المدينة", "El-Manzala, beside City Council"),
      phone: "01210002680",
      openingHours: localized("يومياً من 9 ص إلى 12 م", "Daily, 9 AM–12 AM"),
      sortOrder: 1,
      visible: true,
    },
  ]);

  await MenuPublication.create({ tenantId: tenant._id, status: "published", publishedAt: new Date(), version: 1 });
  console.log("Demo seeded. Login: owner@waleed-menu.demo / WaleedDemo123!");
  await mongoose.disconnect();
}

if (process.argv[1]?.endsWith("seed.ts") || process.argv[1]?.endsWith("seed.js")) {
  seed().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
