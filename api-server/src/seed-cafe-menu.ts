import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { buildDefaultBranding } from "./branding-defaults.ts";
import { Branding, Category, Location, MenuPublication, Product, Tenant, User } from "./models.ts";
import { attachUniqueProductSlugs } from "./slug.ts";

const localized = (ar: string, en: string) => ({ ar, en });

type ChoiceInput = { name: { ar: string; en: string }; priceDelta: number };
type OptionGroupInput = {
  name: { ar: string; en: string };
  type: "single" | "multi";
  required: boolean;
  choices: ChoiceInput[];
};
type ProductInput = {
  name: { ar: string; en: string };
  basePrice: number;
  description?: { ar: string; en: string };
  variantGroups?: OptionGroupInput[];
  extraGroups?: OptionGroupInput[];
  featured?: boolean;
};
type CategoryInput = {
  name: { ar: string; en: string };
  description: { ar: string; en: string };
  image: string;
  items: ProductInput[];
};

const DESSERT_EXTRAS: OptionGroupInput[] = [
  {
    name: localized("إضافات", "Extras"),
    type: "multi",
    required: false,
    choices: [
      { name: localized("مكسرات", "Nuts"), priceDelta: 50 },
      { name: localized("فواكه", "Fruits"), priceDelta: 40 },
      { name: localized("آيس كريم 1 بولة", "Ice Cream (1 Scoop)"), priceDelta: 15 },
      { name: localized("مارشميلو", "Marshmallow"), priceDelta: 20 },
    ],
  },
];

const SINGLE_DOUBLE_COFFEE_GROUPS: OptionGroupInput[] = [
  {
    name: localized("الحجم", "Size"),
    type: "single",
    required: true,
    choices: [
      { name: localized("سنجل", "Single"), priceDelta: 0 },
      { name: localized("دبل", "Double"), priceDelta: 5 },
    ],
  },
  {
    name: localized("درجة التحميص", "Roast Level"),
    type: "single",
    required: true,
    choices: [
      { name: localized("فاتح", "Light"), priceDelta: 0 },
      { name: localized("وسط", "Medium"), priceDelta: 0 },
      { name: localized("غامق", "Dark"), priceDelta: 0 },
    ],
  },
];

const MILKSHAKE_YOGURT_GROUP: OptionGroupInput[] = [
  {
    name: localized("النوع", "Style"),
    type: "single",
    required: true,
    choices: [
      { name: localized("ميلك شيك", "Milkshake"), priceDelta: 0 },
      { name: localized("زبادي", "Yogurt"), priceDelta: 0 },
    ],
  },
];

const PANCAKE_STYLE_GROUP: OptionGroupInput[] = [
  {
    name: localized("النوع", "Style"),
    type: "single",
    required: true,
    choices: [
      { name: localized("بان كيك", "Pancake"), priceDelta: 0 },
      { name: localized("ميني بان كيك", "Mini Pancake"), priceDelta: 0 },
    ],
  },
];

export const CAFE_MENU_CATEGORIES: CategoryInput[] = [
  {
    name: localized("مشروبات ساخنة", "Hot Drinks"),
    description: localized("تشكيلة شاي ساخنة محضّرة بعناية", "Carefully brewed hot tea selections"),
    image: "/products/drinks.jpg",
    items: [
      {
        name: localized("شاي أحمد", "Ahmad Tea"),
        basePrice: 25,
        variantGroups: [
          {
            name: localized("النكهة", "Flavor"),
            type: "single",
            required: true,
            choices: [
              { name: localized("كلاسيك", "Classic"), priceDelta: 0 },
              { name: localized("أخضر", "Green"), priceDelta: 0 },
              { name: localized("فواكه", "Fruits"), priceDelta: 0 },
              { name: localized("إيرل جراي", "Earl Grey"), priceDelta: 0 },
            ],
          },
        ],
      },
      { name: localized("شاي براد", "Teapot Tea"), basePrice: 45 },
      { name: localized("شاي حليب", "Milk Tea"), basePrice: 40 },
      { name: localized("شاي كرك", "Karak Tea"), basePrice: 50 },
      { name: localized("شاي عدني", "Adani Tea"), basePrice: 50 },
      { name: localized("شاي ماتشا", "Matcha Tea"), basePrice: 50 },
    ],
  },
  {
    name: localized("أعشاب", "Herbal Drinks"),
    description: localized("مشروبات أعشاب دافئة وطبيعية", "Warm natural herbal infusions"),
    image: "/products/drinks.jpg",
    items: [
      { name: localized("قرفة", "Cinnamon"), basePrice: 40 },
      { name: localized("قرفة حليب", "Cinnamon Milk"), basePrice: 50 },
      { name: localized("زنجبيل", "Ginger"), basePrice: 40 },
      { name: localized("زنجبيل حليب", "Ginger Milk"), basePrice: 50 },
      { name: localized("كركديه", "Hibiscus"), basePrice: 25 },
      { name: localized("نعناع", "Mint"), basePrice: 25 },
      { name: localized("ينسون", "Anise"), basePrice: 25 },
      { name: localized("هوت سيدر", "Hot Cider"), basePrice: 45 },
      { name: localized("هوت بينابل سيدر", "Hot Pineapple Cider"), basePrice: 45 },
      { name: localized("كوكتيل أعشاب", "Herbal Cocktail"), basePrice: 45 },
    ],
  },
  {
    name: localized("قهوة باردة", "Iced Coffee"),
    description: localized(
      "تقدم بدون سكر ويضاف السكر حسب الرغبة",
      "Served unsweetened; sugar added upon request",
    ),
    image: "/products/drinks.jpg",
    items: [
      { name: localized("كريم بروليه آيس لاتيه", "Crème Brûlée Iced Latte"), basePrice: 100, featured: true },
      { name: localized("آيس كوكيز آند كريم لاتيه", "Iced Cookies & Cream Latte"), basePrice: 110 },
      { name: localized("آيس بستاشيو روز", "Iced Pistachio Rose"), basePrice: 110, featured: true },
      { name: localized("آيس بوبا لاتيه", "Iced Boba Latte"), basePrice: 90 },
      { name: localized("آيس سولتد كراميل", "Iced Salted Caramel"), basePrice: 85 },
      { name: localized("آيس ماتشا لاتيه", "Iced Matcha Latte"), basePrice: 95 },
      { name: localized("آيس بستاشيو لاتيه", "Iced Pistachio Latte"), basePrice: 100 },
      {
        name: localized("آيس فرابتشينو", "Iced Frappuccino"),
        basePrice: 115,
        variantGroups: [
          {
            name: localized("النكهة", "Flavor"),
            type: "single",
            required: true,
            choices: [
              { name: localized("فانيلا", "Vanilla"), priceDelta: 0 },
              { name: localized("كراميل", "Caramel"), priceDelta: 0 },
              { name: localized("شوكليت", "Chocolate"), priceDelta: 0 },
            ],
          },
        ],
      },
      { name: localized("آيس موكا", "Iced Mocha"), basePrice: 90 },
      { name: localized("آيس وايت موكا", "Iced White Mocha"), basePrice: 90 },
      { name: localized("آيس كراميل لاتيه", "Iced Caramel Latte"), basePrice: 90 },
      { name: localized("آيس سبانش لاتيه", "Iced Spanish Latte"), basePrice: 100, featured: true },
      { name: localized("آيس كراميل ميكاتو", "Iced Caramel Macchiato"), basePrice: 95 },
      { name: localized("آيس أمريكانو", "Iced Americano"), basePrice: 70 },
      { name: localized("آيس لاتيه", "Iced Latte"), basePrice: 85 },
    ],
  },
  {
    name: localized("مشروبات ساخنة كلاسيكية", "Classic Hot Drinks"),
    description: localized("هوت شوكليت وسحلب بنكهات غنية", "Rich hot chocolate and sahlab varieties"),
    image: "/products/drinks.jpg",
    items: [
      { name: localized("هوت شوكليت", "Hot Chocolate"), basePrice: 60 },
      { name: localized("هوت مارشميلو", "Hot Marshmallow"), basePrice: 65 },
      { name: localized("هوت لوتس", "Hot Lotus"), basePrice: 70 },
      { name: localized("هوت فستق", "Hot Pistachio"), basePrice: 90, featured: true },
      { name: localized("هوت أوريو", "Hot Oreo"), basePrice: 70 },
      { name: localized("هوت كيندر", "Hot Kinder"), basePrice: 80 },
      { name: localized("سحلب سادة", "Plain Sahlab"), basePrice: 45 },
      { name: localized("سحلب مكسرات", "Nuts Sahlab"), basePrice: 80 },
      { name: localized("سحلب فواكه", "Fruits Sahlab"), basePrice: 60 },
      { name: localized("سحلب نوتيلا", "Nutella Sahlab"), basePrice: 70 },
    ],
  },
  {
    name: localized("اسبريسو", "Espresso"),
    description: localized("قهوة اسبريسو ومشروبات القهوة المختصة الساخنة", "Freshly pulled espresso and hot specialty coffee"),
    image: "/products/drinks.jpg",
    items: [
      {
        name: localized("اسبريسو", "Espresso"),
        basePrice: 45,
        variantGroups: [
          {
            name: localized("الحجم", "Size"),
            type: "single",
            required: true,
            choices: [
              { name: localized("سنجل", "Single"), priceDelta: 0 },
              { name: localized("دبل", "Double"), priceDelta: 5 },
            ],
          },
        ],
      },
      { name: localized("أفوجاتو", "Affogato"), basePrice: 65 },
      { name: localized("كومبانا", "Espresso Con Panna"), basePrice: 60 },
      { name: localized("أمريكانو", "Americano"), basePrice: 55 },
      { name: localized("كابتشينو كلاسيك", "Classic Cappuccino"), basePrice: 65 },
      { name: localized("كابتشينو فليفر", "Flavored Cappuccino"), basePrice: 70 },
      { name: localized("لاتيه", "Latte"), basePrice: 60 },
      { name: localized("ميكاتو", "Macchiato"), basePrice: 55 },
      { name: localized("كورتادو", "Cortado"), basePrice: 60 },
      { name: localized("فلات وايت", "Flat White"), basePrice: 55 },
      { name: localized("سينابون لاتيه", "Cinnabon Latte"), basePrice: 70 },
      { name: localized("سبانش لاتيه", "Spanish Latte"), basePrice: 80, featured: true },
      { name: localized("موكا كلاسيك", "Classic Mocha"), basePrice: 70 },
      { name: localized("ماتشا لاتيه", "Matcha Latte"), basePrice: 85 },
      { name: localized("موكا لوتس", "Lotus Mocha"), basePrice: 75 },
      { name: localized("وايت موكا", "White Mocha"), basePrice: 70 },
      { name: localized("موكا فستق", "Pistachio Mocha"), basePrice: 85 },
    ],
  },
  {
    name: localized("القهوة", "Turkish & Colombian Coffee"),
    description: localized("قهوة تركي وكولومبي بتحميص فاتح أو وسط أو غامق", "Turkish and Colombian coffee in light, medium, or dark roast"),
    image: "/products/drinks.jpg",
    items: [
      {
        name: localized("قهوة تركي سادة", "Plain Turkish Coffee"),
        basePrice: 35,
        variantGroups: SINGLE_DOUBLE_COFFEE_GROUPS,
      },
      {
        name: localized("قهوة تركي محوج", "Spiced Turkish Coffee"),
        basePrice: 35,
        variantGroups: SINGLE_DOUBLE_COFFEE_GROUPS,
      },
      {
        name: localized("قهوة كولومبي", "Colombian Coffee"),
        basePrice: 35,
        variantGroups: SINGLE_DOUBLE_COFFEE_GROUPS,
      },
    ],
  },
  {
    name: localized("قهوة فرنسية", "French Coffee"),
    description: localized("قهوة فرنسية كريمية بنكهات متنوعة", "Creamy French coffee in classic and specialty flavors"),
    image: "/products/drinks.jpg",
    items: [
      { name: localized("فرنسي كلاسيك", "Classic French Coffee"), basePrice: 60 },
      { name: localized("فرنسي بندق", "Hazelnut French Coffee"), basePrice: 70 },
      { name: localized("فرنسي شوكولاتة", "Chocolate French Coffee"), basePrice: 60 },
      { name: localized("فرنسي فستق", "Pistachio French Coffee"), basePrice: 80 },
      { name: localized("فرنسي كراميل", "Caramel French Coffee"), basePrice: 60 },
    ],
  },
  {
    name: localized("شاي مثلج", "Iced Tea"),
    description: localized("بوبا تي وشاي مثلج منعش بنكهات الفواكه", "Refreshing iced teas and boba tea flavors"),
    image: "/products/drinks.jpg",
    items: [
      {
        name: localized("بوبا تي", "Boba Tea"),
        basePrice: 50,
        featured: true,
        variantGroups: [
          {
            name: localized("النكهة", "Flavor"),
            type: "single",
            required: true,
            choices: [
              { name: localized("كوفي", "Coffee"), priceDelta: 0 },
              { name: localized("بلوبيري", "Blueberry"), priceDelta: 0 },
              { name: localized("فراولة", "Strawberry"), priceDelta: 0 },
              { name: localized("باشون فروت", "Passion Fruit"), priceDelta: 0 },
              { name: localized("بطيخ", "Watermelon"), priceDelta: 0 },
              { name: localized("تفاح أخضر", "Green Apple"), priceDelta: 0 },
              { name: localized("لبان", "Bubblegum"), priceDelta: 0 },
              { name: localized("كولا", "Cola"), priceDelta: 0 },
            ],
          },
        ],
      },
      { name: localized("آيس تي بندق", "Hazelnut Iced Tea"), basePrice: 45 },
      { name: localized("آيس بلاك تي", "Iced Black Tea"), basePrice: 40 },
      { name: localized("آيس تي فانيلا", "Vanilla Iced Tea"), basePrice: 45 },
      { name: localized("آيس تي ليمون", "Lemon Iced Tea"), basePrice: 45 },
      { name: localized("آيس تي خوخ", "Peach Iced Tea"), basePrice: 45 },
      { name: localized("آيس تي باشون فروت", "Passion Fruit Iced Tea"), basePrice: 45 },
      { name: localized("آيس تي فراولة", "Strawberry Iced Tea"), basePrice: 45 },
      { name: localized("آيس تي بلوبيري", "Blueberry Iced Tea"), basePrice: 45 },
      { name: localized("آيس تي ميكس بيري", "Mix Berry Iced Tea"), basePrice: 45 },
    ],
  },
  {
    name: localized("عصائر فريش", "Fresh Juices"),
    description: localized("عصائر فواكه طازجة 100%", "Freshly squeezed natural fruit juices"),
    image: "/products/drinks.jpg",
    items: [
      { name: localized("أفوكادو عسل", "Avocado Honey"), basePrice: 90 },
      { name: localized("أفوكادو عسل ومكسرات", "Avocado Honey & Nuts"), basePrice: 130, featured: true },
      { name: localized("كيوي", "Kiwi"), basePrice: 85 },
      { name: localized("فراولة", "Strawberry"), basePrice: 60 },
      { name: localized("بطيخ", "Watermelon"), basePrice: 65 },
      { name: localized("مانجو", "Mango"), basePrice: 70 },
      { name: localized("موز حليب", "Banana Milk"), basePrice: 60 },
      { name: localized("بلح حليب", "Dates Milk"), basePrice: 60 },
      { name: localized("خوخ", "Peach"), basePrice: 60 },
      { name: localized("رمان", "Pomegranate"), basePrice: 60 },
      { name: localized("ليمون نعناع", "Lemon Mint"), basePrice: 50 },
      { name: localized("برتقال", "Orange"), basePrice: 60 },
      { name: localized("برتقال بيور", "Pure Orange"), basePrice: 80 },
    ],
  },
  {
    name: localized("سموزي", "Smoothies"),
    description: localized("سموزي بارد ومنعش حسب اختيارك", "Chilled refreshing smoothies made to order"),
    image: "/products/drinks.jpg",
    items: [
      {
        name: localized("سموزي (أي طعم تريد)", "Smoothie (Any Flavor)"),
        basePrice: 65,
        description: localized("اختر نكهتك المفضلة واكتبها في ملاحظات الطلب", "Choose any flavor you like and note it at checkout"),
      },
    ],
  },
  {
    name: localized("كوكتيلات", "Cocktails"),
    description: localized("خلطات فواكه طبيعية ومكسرات غنية", "Signature fresh fruit and nut blends"),
    image: "/products/drinks.jpg",
    items: [
      {
        name: localized("فياجرا", "Viagra Cocktail"),
        basePrice: 180,
        featured: true,
        description: localized("أفوكادو - كيوي - بلح - عسل - مكسرات", "Avocado, kiwi, dates, honey & nuts"),
      },
      {
        name: localized("الكينج", "The King"),
        basePrice: 160,
        description: localized("أفوكادو - موز - خوخ - مانجو - مكسرات", "Avocado, banana, peach, mango & nuts"),
      },
      {
        name: localized("هليث", "Health Cocktail"),
        basePrice: 155,
        description: localized("كيوي - موز - عسل - مكسرات", "Kiwi, banana, honey & nuts"),
      },
      {
        name: localized("بيمبو", "Bimbo"),
        basePrice: 150,
        description: localized("أناناس - موز - كيوي", "Pineapple, banana & kiwi"),
      },
      {
        name: localized("دابومبا", "Dabomba"),
        basePrice: 150,
        description: localized("فراولة - برتقال - كيوي", "Strawberry, orange & kiwi"),
      },
      {
        name: localized("بومب", "Bomb"),
        basePrice: 130,
        description: localized("مانجو - فراولة - بلوبيري - موز - تفاح", "Mango, strawberry, blueberry, banana & apple"),
      },
      {
        name: localized("SMP", "SMP"),
        basePrice: 90,
        description: localized("فراولة - مانجو - أناناس", "Strawberry, mango & pineapple"),
      },
    ],
  },
  {
    name: localized("ميلك شيك & زبادي", "Milkshake & Yogurt"),
    description: localized("ميلك شيك كريمي أو زبادي خلاط بنكهاتك المفضلة", "Creamy milkshakes or blended yogurt in your favorite flavors"),
    image: "/products/drinks.jpg",
    items: [
      { name: localized("لبان", "Bubblegum"), basePrice: 70, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("فانيلا", "Vanilla"), basePrice: 80, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("فستق", "Pistachio"), basePrice: 100, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("شوكليت", "Chocolate"), basePrice: 90, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("سنيكرز", "Snickers"), basePrice: 100, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("ميكس فواكه", "Mix Fruits"), basePrice: 90, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("باشون فروت", "Passion Fruit"), basePrice: 80, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("فراولة", "Strawberry"), basePrice: 80, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("أناناس", "Pineapple"), basePrice: 80, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("بلوبيري", "Blueberry"), basePrice: 80, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("ميكس بيري", "Mix Berry"), basePrice: 80, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("راسبيري", "Raspberry"), basePrice: 80, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("كراميل", "Caramel"), basePrice: 90, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("أوريو", "Oreo"), basePrice: 90, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("مانجو", "Mango"), basePrice: 80, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("كيوي", "Kiwi"), basePrice: 80, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("تفاح أخضر", "Green Apple"), basePrice: 80, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("أفوجاتو", "Affogato"), basePrice: 90, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("لوتس", "Lotus"), basePrice: 100, variantGroups: MILKSHAKE_YOGURT_GROUP },
      { name: localized("كيندر", "Kinder"), basePrice: 100, variantGroups: MILKSHAKE_YOGURT_GROUP },
    ],
  },
  {
    name: localized("ميكسات صودا", "Soda Mixes"),
    description: localized("موهيتو وميكسات صودا منعشة بالنعناع الفريش", "Refreshing mojitos and signature soda mixes with fresh mint"),
    image: "/products/drinks.jpg",
    items: [
      {
        name: localized("إيطاليانو", "Italiano"),
        basePrice: 80,
        description: localized("رمان - تفاح - ليمون - نعناع فريش", "Pomegranate, apple, lemon & fresh mint"),
      },
      {
        name: localized("ريد كلاود", "Red Cloud"),
        basePrice: 80,
        description: localized("بطيخ - فراولة - ليمون - نعناع فريش", "Watermelon, strawberry, lemon & fresh mint"),
      },
      {
        name: localized("كلاسيك موهيتو", "Classic Mojito"),
        basePrice: 70,
        description: localized("موهيتو مينت - ليمون - نعناع فريش", "Mojito mint, lemon & fresh mint"),
      },
      {
        name: localized("سكوتش مينت", "Scotch Mint"),
        basePrice: 75,
        description: localized("نعناع سيرب - ليمون - نعناع فريش", "Mint syrup, lemon & fresh mint"),
      },
      {
        name: localized("BSP", "BSP"),
        basePrice: 85,
        description: localized("بلوبيري - فراولة - أناناس - ليمون - نعناع فريش", "Blueberry, strawberry, pineapple, lemon & fresh mint"),
      },
      {
        name: localized("بيري سبرايز", "Berry Surprise"),
        basePrice: 80,
        description: localized("بلوبيري - عصير ليمون - نعناع فريش", "Blueberry, lemon juice & fresh mint"),
      },
      {
        name: localized("ريد بانيش", "Red Punish"),
        basePrice: 85,
        description: localized("فراولة - رمان - راسبيري - فانيلا - نعناع فريش", "Strawberry, pomegranate, raspberry, vanilla & fresh mint"),
      },
      {
        name: localized("كراش", "Crush"),
        basePrice: 85,
        description: localized("فراولة - رمان - تفاح - ليمون - نعناع فريش", "Strawberry, pomegranate, apple, lemon & fresh mint"),
      },
      {
        name: localized("بلو سكاي", "Blue Sky"),
        basePrice: 85,
        description: localized("بلوكروساو - أناناس - ليمون - نعناع فريش", "Blue Curaçao, pineapple, lemon & fresh mint"),
      },
      {
        name: localized("مانجو باشون فليكس", "Mango Passion Flex"),
        basePrice: 80,
        description: localized("مانجو - باشون فروت - ليمون", "Mango, passion fruit & lemon"),
      },
      {
        name: localized("هايبسكاس لايم", "Hibiscus Lime"),
        basePrice: 80,
        description: localized("كركديه - ليمون - فانيلا", "Hibiscus, lemon & vanilla"),
      },
    ],
  },
  {
    name: localized("ميكسات ريدبول", "Red Bull Mixes"),
    description: localized("ميكسات ريدبول باردة بنكهات الفواكه المنعشة", "Chilled Red Bull fruit infusions"),
    image: "/products/drinks.jpg",
    items: [
      {
        name: localized("باور ريد", "Power Red"),
        basePrice: 115,
        description: localized("فراولة - بطيخ - راسبيري - ليمون - نعناع فريش", "Strawberry, watermelon, raspberry, lemon & fresh mint"),
      },
      {
        name: localized("بلو باور", "Blue Power"),
        basePrice: 110,
        description: localized("بلوبيري - فراولة - ليمون - نعناع فريش", "Blueberry, strawberry, lemon & fresh mint"),
      },
      {
        name: localized("باور أورانج", "Power Orange"),
        basePrice: 110,
        description: localized("برتقال - فراولة - ليمون - نعناع فريش", "Orange, strawberry, lemon & fresh mint"),
      },
      {
        name: localized("بلو بول", "Blue Bull"),
        basePrice: 110,
        description: localized("بلوكروساو - بلوبيري - ليمون - نعناع فريش", "Blue Curaçao, blueberry, lemon & fresh mint"),
      },
      {
        name: localized("رمان بلو", "Pomegranate Blue"),
        basePrice: 110,
        description: localized("رمان سيرب - بلوكروساو - ليمون - نعناع فريش", "Pomegranate syrup, Blue Curaçao, lemon & fresh mint"),
      },
      {
        name: localized("مانجو باشون", "Mango Passion"),
        basePrice: 115,
        description: localized("باشون فروت - مانجو - أناناس - ليمون - نعناع فريش", "Passion fruit, mango, pineapple, lemon & fresh mint"),
      },
      {
        name: localized("تايجر بوست", "Tiger Boost"),
        basePrice: 100,
        description: localized("فراولة - قرفة - عصير ليمون - نعناع فريش", "Strawberry, cinnamon, lemon juice & fresh mint"),
      },
      {
        name: localized("دارك بيري", "Dark Berry"),
        basePrice: 110,
        description: localized("ميكس بيري - كرز - ليمون - نعناع فريش", "Mix berry, cherry, lemon & fresh mint"),
      },
    ],
  },
  {
    name: localized("وافل", "Waffles"),
    description: localized("وافل طازج ومقرمش بصوصات غنية", "Fresh crispy waffles with rich toppings"),
    image: "/products/desserts.jpg",
    items: [
      { name: localized("وافل سنيكرز", "Snickers Waffle"), basePrice: 140, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل بنانا نوتيلا", "Banana Nutella Waffle"), basePrice: 120, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل ميكس اسبشيال", "Special Mix Waffle"), basePrice: 120, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل نوتيلا", "Nutella Waffle"), basePrice: 100, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل وايت شوكليت", "White Chocolate Waffle"), basePrice: 100, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل كراميل", "Caramel Waffle"), basePrice: 95, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل أوريو", "Oreo Waffle"), basePrice: 120, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل ميكس شوكليت", "Mix Chocolate Waffle"), basePrice: 115, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل فواكه", "Fruits Waffle"), basePrice: 140, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل كيندر", "Kinder Waffle"), basePrice: 130, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل فستق", "Pistachio Waffle"), basePrice: 140, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل لوتس", "Lotus Waffle"), basePrice: 120, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل ميكس فستق ولوتس", "Pistachio & Lotus Mix Waffle"), basePrice: 150, featured: true, extraGroups: DESSERT_EXTRAS },
      { name: localized("وافل دارك شوكليت", "Dark Chocolate Waffle"), basePrice: 95, extraGroups: DESSERT_EXTRAS },
    ],
  },
  {
    name: localized("بان كيك & ميني بان كيك", "Pancakes & Mini Pancakes"),
    description: localized("بان كيك وميني بان كيك طازج بأشهى الصوصات", "Fluffy pancakes & mini pancakes with signature toppings"),
    image: "/products/desserts.jpg",
    items: [
      { name: localized("نوتيلا", "Nutella"), basePrice: 110, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("وايت شوكليت", "White Chocolate"), basePrice: 110, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("فستق", "Pistachio"), basePrice: 145, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("لوتس", "Lotus"), basePrice: 125, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("كيندر", "Kinder"), basePrice: 135, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("سنيكرز", "Snickers"), basePrice: 145, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("أوريو", "Oreo"), basePrice: 125, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("ميكس شوكليت", "Mix Chocolate"), basePrice: 120, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("فواكه", "Fruits"), basePrice: 145, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("كراميل", "Caramel"), basePrice: 100, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("ميكس اسبشيال", "Special Mix"), basePrice: 125, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("ميكس فستق ولوتس", "Pistachio & Lotus Mix"), basePrice: 150, featured: true, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
      { name: localized("دارك شوكليت", "Dark Chocolate"), basePrice: 100, variantGroups: PANCAKE_STYLE_GROUP, extraGroups: DESSERT_EXTRAS },
    ],
  },
  {
    name: localized("كريب حلو", "Sweet Crepes"),
    description: localized("كريب حلو محشو كيك وكريمة وأفخم الشوكولاتات", "Sweet crepes stuffed with cake, cream, and premium chocolates"),
    image: "/products/desserts.jpg",
    items: [
      { name: localized("كريب دبي", "Dubai Crepe"), basePrice: 130, featured: true, extraGroups: DESSERT_EXTRAS },
      {
        name: localized("كريب لوتس", "Lotus Crepe"),
        basePrice: 100,
        description: localized("محشو كيك وكريمة ولوتس", "Stuffed with cake, cream & Lotus"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("كريب أوريو", "Oreo Crepe"),
        basePrice: 100,
        description: localized("محشو كيك وكريمة وأوريو", "Stuffed with cake, cream & Oreo"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("كريب كيندر", "Kinder Crepe"),
        basePrice: 100,
        description: localized("محشو كيك وكريمة وكيندر", "Stuffed with cake, cream & Kinder"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("كريب سنيكرز", "Snickers Crepe"),
        basePrice: 100,
        description: localized("محشو كيك وكريمة وسنيكرز", "Stuffed with cake, cream & Snickers"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("كريب فواكه", "Fruits Crepe"),
        basePrice: 100,
        description: localized("محشو كيك وكريمة وفواكه", "Stuffed with cake, cream & fresh fruits"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("كريب فستق", "Pistachio Crepe"),
        basePrice: 120,
        description: localized("محشو كيك وفستق ومكسرات", "Stuffed with cake, pistachio & nuts"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("كريب نوتيلا", "Nutella Crepe"),
        basePrice: 100,
        description: localized("محشو كيك ونوتيلا ومكسرات", "Stuffed with cake, Nutella & nuts"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("كريب وايت شوكليت", "White Chocolate Crepe"),
        basePrice: 100,
        description: localized("محشو كيك ووايت شوكليت ومكسرات", "Stuffed with cake, white chocolate & nuts"),
        extraGroups: DESSERT_EXTRAS,
      },
      { name: localized("بنانا رول نوتيلا", "Banana Nutella Roll"), basePrice: 100, extraGroups: DESSERT_EXTRAS },
      { name: localized("براونيز رول", "Brownies Roll"), basePrice: 100, extraGroups: DESSERT_EXTRAS },
      { name: localized("فادج رول", "Fudge Roll"), basePrice: 100, extraGroups: DESSERT_EXTRAS },
      { name: localized("ريد فيلفت رول نوتيلا وفراولة", "Red Velvet Nutella & Strawberry Roll"), basePrice: 100, extraGroups: DESSERT_EXTRAS },
      {
        name: localized("هوهوز / توينكيز رول", "Hohos / Twinkies Roll"),
        basePrice: 100,
        variantGroups: [
          {
            name: localized("الاختيار", "Choice"),
            type: "single",
            required: true,
            choices: [
              { name: localized("هوهوز رول", "Hohos Roll"), priceDelta: 0 },
              { name: localized("توينكيز رول", "Twinkies Roll"), priceDelta: 0 },
            ],
          },
        ],
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("كريب من اختيارك", "Build Your Own Crepe"),
        basePrice: 100,
        description: localized("أي طعم تريد — اكتب اختيارك في ملاحظات الطلب", "Any flavor you want — write your choice in the order notes"),
        extraGroups: DESSERT_EXTRAS,
      },
    ],
  },
  {
    name: localized("إضافات", "Add-ons"),
    description: localized("إضافات لذيذة للحلويات والمشروبات", "Delicious add-ons for desserts and drinks"),
    image: "/products/desserts.jpg",
    items: [
      { name: localized("مكسرات", "Nuts"), basePrice: 50 },
      { name: localized("فواكه", "Fruits"), basePrice: 40 },
      { name: localized("آيس كريم 1 بولة", "Ice Cream (1 Scoop)"), basePrice: 15 },
      { name: localized("مارشميلو", "Marshmallow"), basePrice: 20 },
    ],
  },
  {
    name: localized("فروت سلاد", "Fruit Salad"),
    description: localized("أطباق فواكه طازجة وفروت سلاد", "Fresh seasonal fruit platters and fruit salads"),
    image: "/products/desserts.jpg",
    items: [
      { name: localized("طبق فواكه M", "Fruit Platter M"), basePrice: 150 },
      { name: localized("طبق فواكه L", "Fruit Platter L"), basePrice: 200 },
      { name: localized("طبق فواكه XL", "Fruit Platter XL"), basePrice: 280 },
      { name: localized("فروت سلاد", "Fruit Salad"), basePrice: 70 },
      { name: localized("فروت سلاد آيس", "Fruit Salad with Ice Cream"), basePrice: 85 },
    ],
  },
  {
    name: localized("مادنس", "Madness"),
    description: localized("حلويات مادنس غنية بالصوصات والشوكولاتة", "Rich Madness desserts loaded with premium sauces"),
    image: "/products/desserts.jpg",
    items: [
      { name: localized("مادنس أوريو", "Oreo Madness"), basePrice: 110, extraGroups: DESSERT_EXTRAS },
      { name: localized("مادنس نوتيلا", "Nutella Madness"), basePrice: 100, extraGroups: DESSERT_EXTRAS },
      { name: localized("مادنس لوتس", "Lotus Madness"), basePrice: 120, extraGroups: DESSERT_EXTRAS },
      { name: localized("مادنس فستق", "Pistachio Madness"), basePrice: 140, featured: true, extraGroups: DESSERT_EXTRAS },
      { name: localized("مادنس فراولة", "Strawberry Madness"), basePrice: 110, extraGroups: DESSERT_EXTRAS },
      { name: localized("مادنس فواكه", "Fruits Madness"), basePrice: 130, extraGroups: DESSERT_EXTRAS },
      { name: localized("مادنس ميكس شوكليت", "Mix Chocolate Madness"), basePrice: 125, extraGroups: DESSERT_EXTRAS },
      { name: localized("مادنس كيندر", "Kinder Madness"), basePrice: 130, extraGroups: DESSERT_EXTRAS },
      { name: localized("مادنس كراميل", "Caramel Madness"), basePrice: 100, extraGroups: DESSERT_EXTRAS },
    ],
  },
];

export async function seedCafeMenu() {
  const targetUri = (process.env.TARGET_MONGODB_URI || process.env.MONGODB_URI || "").trim();
  if (!targetUri) {
    throw new Error("Missing TARGET_MONGODB_URI (or MONGODB_URI).");
  }

  const allowReset = process.env.ALLOW_RESET === "true";
  const tenantSlug = (process.env.TENANT_SLUG || "waleed-eltantawy").trim().toLowerCase();
  const tenantName = localized(
    (process.env.TENANT_NAME_AR || "حلواني وليد الطنطاوي").trim(),
    (process.env.TENANT_NAME_EN || "Waleed Eltantawy").trim(),
  );
  const ownerEmail = (process.env.OWNER_EMAIL || "owner@waleed-eltantawy.com").trim().toLowerCase();
  const ownerPassword = (process.env.OWNER_PASSWORD || "WaleedLive123!").trim();

  await mongoose.connect(targetUri);

  const dbName = mongoose.connection.name;
  const existingTenants = await Tenant.countDocuments({});
  if (existingTenants > 0 && !allowReset) {
    await mongoose.disconnect();
    throw new Error(
      `Refusing to seed non-empty database "${dbName}" (${existingTenants} existing tenant(s)). ` +
        `Point TARGET_MONGODB_URI to a NEW database (e.g. .../waleed_cafe) so your demo database stays untouched, ` +
        `or pass ALLOW_RESET=true if you explicitly intend to replace this database.`,
    );
  }

  if (allowReset) {
    await Promise.all([
      Tenant.deleteMany({}),
      User.deleteMany({}),
      Branding.deleteMany({}),
      Category.deleteMany({}),
      Product.deleteMany({}),
      Location.deleteMany({}),
      MenuPublication.deleteMany({}),
    ]);
  }

  const tenant = await Tenant.create({
    name: tenantName,
    slug: tenantSlug,
    currency: "EGP",
    socialLinks: {
      facebook: "https://www.facebook.com/WaleedELtantawySweet",
      instagram: "",
      tiktok: "",
      whatsapp: "",
    },
  });

  await User.create({
    tenantId: tenant._id,
    name: "Owner",
    email: ownerEmail,
    passwordHash: await bcrypt.hash(ownerPassword, 12),
    role: "owner",
    active: true,
    mustChangePassword: false,
  });

  await Branding.create({
    tenantId: tenant._id,
    ...buildDefaultBranding(tenantName),
  });

  const categories = await Category.insertMany(
    CAFE_MENU_CATEGORIES.map((category, index) => ({
      tenantId: tenant._id,
      name: category.name,
      description: category.description,
      image: category.image,
      sortOrder: index,
      visible: true,
    })),
  );

  const rawProducts = categories.flatMap((category, categoryIndex) =>
    CAFE_MENU_CATEGORIES[categoryIndex].items.map((item, productIndex) => ({
      _id: new mongoose.Types.ObjectId(),
      tenantId: tenant._id,
      categoryId: category._id,
      name: item.name,
      description: item.description ?? localized("", ""),
      image: CAFE_MENU_CATEGORIES[categoryIndex].image,
      salesUnit: "piece" as const,
      basePrice: item.basePrice,
      discount: { type: "none" as const, value: 0 },
      available: true,
      featured: Boolean(item.featured),
      tags: [],
      variantGroups: item.variantGroups ?? [],
      extraGroups: item.extraGroups ?? [],
      sortOrder: productIndex,
    })),
  );

  const productsWithSlugs = attachUniqueProductSlugs(rawProducts);
  await Product.insertMany(productsWithSlugs);

  await Location.insertMany([
    {
      tenantId: tenant._id,
      label: localized("الفرع الرئيسي", "Main Branch"),
      address: localized("", ""),
      phone: "",
      openingHours: localized("يومياً من 9 ص إلى 12 م", "Daily, 9 AM–12 AM"),
      sortOrder: 0,
      visible: true,
    },
  ]);

  await MenuPublication.create({
    tenantId: tenant._id,
    status: "published",
    publishedAt: new Date(),
    version: 1,
    cacheVersion: 1,
  });

  console.log(
    `Cafe menu seeded successfully into database "${dbName}"! ` +
      `Categories: ${categories.length}, Products: ${productsWithSlugs.length}, Slug: "${tenantSlug}".`,
  );
  console.log(`Dashboard Owner Login: ${ownerEmail} / ${ownerPassword}`);
  await mongoose.disconnect();
}

if (process.argv[1]?.endsWith("seed-cafe-menu.ts") || process.argv[1]?.endsWith("seed-cafe-menu.js")) {
  seedCafeMenu().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
