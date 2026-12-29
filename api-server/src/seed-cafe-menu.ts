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
  description: { ar: string; en: string };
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
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/6f3f537a-1f46-4671-9c04-f01318a0bb7e.webp",
    items: [
      {
        name: localized("شاي أحمد", "Ahmad Tea"),
        basePrice: 25,
        description: localized("شاي أحمد الفاخر محضّر ساخناً بنكهتك المفضلة", "Fine Ahmad Tea steeped hot in your choice of blend"),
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
      {
        name: localized("شاي براد", "Teapot Tea"),
        basePrice: 45,
        description: localized("براد شاي أسود ساخن مضبوط ومثالي للمشاركة", "A freshly brewed pot of rich black tea, ideal for sharing"),
      },
      {
        name: localized("شاي حليب", "Milk Tea"),
        basePrice: 40,
        description: localized("شاي أسود غني ممزوج بالحليب الساخن الكريمي", "Full-bodied black tea blended with hot creamy milk"),
      },
      {
        name: localized("شاي كرك", "Karak Tea"),
        basePrice: 50,
        description: localized("شاي كرك خليجي غني بالحليب المبخر والهيل العطري", "Velvety Gulf-style tea simmered with evaporated milk and cardamom"),
      },
      {
        name: localized("شاي عدني", "Adani Tea"),
        basePrice: 50,
        description: localized("شاي عدني متبّل بالحليب والهيل والقرنفل والقرفة", "Aromatic Yemeni spiced milk tea infused with cardamom, clove, and cinnamon"),
      },
      {
        name: localized("شاي ماتشا", "Matcha Tea"),
        basePrice: 50,
        description: localized("شاي ماتشا أخضر ياباني أصلي مخفوق ساخناً بطعم ناعم", "Authentic Japanese green matcha whisked hot for a smooth, earthy taste"),
      },
    ],
  },
  {
    name: localized("أعشاب", "Herbal Drinks"),
    description: localized("مشروبات أعشاب دافئة وطبيعية", "Warm natural herbal infusions"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/24585d30-ec3d-4db9-ad48-21e677f38234.webp",
    items: [
      {
        name: localized("قرفة", "Cinnamon"),
        basePrice: 40,
        description: localized("مشروب قرفة دافئ برائحة عطرية غنية ومذاق مريح", "Warm aromatic cinnamon infusion with a naturally sweet spice note"),
      },
      {
        name: localized("قرفة حليب", "Cinnamon Milk"),
        basePrice: 50,
        description: localized("قرفة ساخنة ممزوجة بالحليب الدافئ وقوام كريمي ناعم", "Steamed creamy milk infused with fragrant warm cinnamon"),
      },
      {
        name: localized("زنجبيل", "Ginger"),
        basePrice: 40,
        description: localized("مشروب زنجبيل ساخن ومنعش يمنحك دفئاً وحيوية", "Soothing hot ginger infusion with a lively, warming kick"),
      },
      {
        name: localized("زنجبيل حليب", "Ginger Milk"),
        basePrice: 50,
        description: localized("زنجبيل دافئ مع حليب ساخن لمذاق متوازن وكريمي", "Warming ginger smoothly blended with hot steamed milk"),
      },
      {
        name: localized("كركديه", "Hibiscus"),
        basePrice: 25,
        description: localized("كركديه طبيعي ساخن بنكهة زهرية منعشة ومميزة", "Hot ruby-red hibiscus flower infusion with a crisp floral tang"),
      },
      {
        name: localized("نعناع", "Mint"),
        basePrice: 25,
        description: localized("مشروب نعناع ساخن ومهدّئ برائحة عشبية منعشة", "Calming hot mint tea with a clean, refreshing herbal aroma"),
      },
      {
        name: localized("ينسون", "Anise"),
        basePrice: 25,
        description: localized("ينسون طبيعي ساخن ومريح بلمسة عطرية ناعمة", "Soothing hot anise seed infusion with a gentle sweet aroma"),
      },
      {
        name: localized("هوت سيدر", "Hot Cider"),
        basePrice: 45,
        description: localized("عصير تفاح ساخن متبّل بالقرفة بنكهة دافئة ومميزة", "Spiced hot apple cider simmered with warm cinnamon notes"),
      },
      {
        name: localized("هوت بينابل سيدر", "Hot Pineapple Cider"),
        basePrice: 45,
        description: localized("أناناس ساخن متبّل بتوابل السيدر الدافئة لطعم استوائي فريد", "Warm pineapple cider infused with cozy spices for a tropical twist"),
      },
      {
        name: localized("كوكتيل أعشاب", "Herbal Cocktail"),
        basePrice: 45,
        description: localized("خلطة أعشاب طبيعية دافئة ومهدّئة محضّرة بعناية", "A comforting hot blend of selected natural soothing herbs"),
      },
    ],
  },
  {
    name: localized("قهوة باردة", "Iced Coffee"),
    description: localized(
      "تقدم بدون سكر ويضاف السكر حسب الرغبة",
      "Served unsweetened; sugar added upon request",
    ),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/07475c8c-eed3-4442-a40c-b219f15e281a.webp",
    items: [
      {
        name: localized("كريم بروليه آيس لاتيه", "Crème Brûlée Iced Latte"),
        basePrice: 100,
        featured: true,
        description: localized("اسبريسو بارد مع حليب ونكهة الكريم بروليه المكرمل الغني", "Chilled espresso and milk infused with rich caramelized crème brûlée"),
      },
      {
        name: localized("آيس كوكيز آند كريم لاتيه", "Iced Cookies & Cream Latte"),
        basePrice: 110,
        description: localized("آيس لاتيه كريمي ممزوج بقطع الكوكيز وكريمة غنية", "Creamy iced latte blended with chocolate cookie crumbles and sweet cream"),
      },
      {
        name: localized("آيس بستاشيو روز", "Iced Pistachio Rose"),
        basePrice: 110,
        featured: true,
        description: localized("اسبريسو بارد مع كريمة الفستق الفاخر ولمسة ورد عطرية", "Iced espresso layered with luscious pistachio cream and a delicate rose note"),
      },
      {
        name: localized("آيس بوبا لاتيه", "Iced Boba Latte"),
        basePrice: 90,
        description: localized("آيس لاتيه بارد مع حبيبات البوبا الطرية لتجربة ممتعة", "Chilled milk latte with espresso and chewy boba pearls"),
      },
      {
        name: localized("آيس سولتد كراميل", "Iced Salted Caramel"),
        basePrice: 85,
        description: localized("اسبريسو وحليب بارد مع صوص السولتد كراميل المتوازن", "Iced espresso and milk swirled with sweet-and-salty caramel sauce"),
      },
      {
        name: localized("آيس ماتشا لاتيه", "Iced Matcha Latte"),
        basePrice: 95,
        description: localized("ماتشا ياباني أصلي مخفوق مع حليب بارد وثلج", "Authentic Japanese matcha whisked over chilled milk and ice"),
      },
      {
        name: localized("آيس بستاشيو لاتيه", "Iced Pistachio Latte"),
        basePrice: 100,
        description: localized("لاتيه بارد غني بنكهة الفستق الكريمي الناعم", "Smooth iced latte enriched with creamy roasted pistachio flavor"),
      },
      {
        name: localized("آيس فرابتشينو", "Iced Frappuccino"),
        basePrice: 115,
        description: localized("قهوة مثلجة مخفوقة بالثلج والكريمة بنكهتك المختارة", "Ice-blended creamy coffee frappuccino in your chosen flavor"),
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
      {
        name: localized("آيس موكا", "Iced Mocha"),
        basePrice: 90,
        description: localized("اسبريسو بارد ممزوج بالشوكولاتة الداكنة والحليب المثلج", "Chilled espresso combined with rich chocolate sauce and cold milk"),
      },
      {
        name: localized("آيس وايت موكا", "Iced White Mocha"),
        basePrice: 90,
        description: localized("اسبريسو بارد مع صوص الشوكولاتة البيضاء الكريمية والحليب", "Iced espresso sweetened with velvety white chocolate and cold milk"),
      },
      {
        name: localized("آيس كراميل لاتيه", "Iced Caramel Latte"),
        basePrice: 90,
        description: localized("آيس لاتيه ناعم مع صوص الكراميل الذهبي اللذيذ", "Smooth chilled latte finished with golden caramel drizzle"),
      },
      {
        name: localized("آيس سبانش لاتيه", "Iced Spanish Latte"),
        basePrice: 100,
        featured: true,
        description: localized("اسبريسو بارد مع حليب مكثف محلى وحليب طازج مثلج", "Rich iced espresso layered with fresh milk and sweet condensed milk"),
      },
      {
        name: localized("آيس كراميل ميكاتو", "Iced Caramel Macchiato"),
        basePrice: 95,
        description: localized("طبقات حليب بارد وفانيلا واسبريسو مع كراميل على الوجه", "Layered cold milk, vanilla, and espresso topped with caramel drizzle"),
      },
      {
        name: localized("آيس أمريكانو", "Iced Americano"),
        basePrice: 70,
        description: localized("اسبريسو غني مخفف بالماء البارد والثلج لطعم قهوة صافي", "Bold espresso poured over cold water and ice for a crisp coffee finish"),
      },
      {
        name: localized("آيس لاتيه", "Iced Latte"),
        basePrice: 85,
        description: localized("اسبريسو طازج مع حليب بارد وثلج بطعم كلاسيكي ناعم", "Freshly pulled espresso poured over chilled milk and ice"),
      },
    ],
  },
  {
    name: localized("مشروبات ساخنة كلاسيكية", "Classic Hot Drinks"),
    description: localized("هوت شوكليت وسحلب بنكهات غنية", "Rich hot chocolate and sahlab varieties"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/0f1b707e-8893-4bd2-89e4-643382682fa1.webp",
    items: [
      {
        name: localized("هوت شوكليت", "Hot Chocolate"),
        basePrice: 60,
        description: localized("شوكولاتة ساخنة غنية وكريمية محضّرة بالحليب الطازج", "Rich, velvety hot chocolate crafted with steamed fresh milk"),
      },
      {
        name: localized("هوت مارشميلو", "Hot Marshmallow"),
        basePrice: 65,
        description: localized("هوت شوكليت دافئ مغطى بقطع المارشميلو الذائبة", "Creamy hot chocolate topped with soft, melting marshmallows"),
      },
      {
        name: localized("هوت لوتس", "Hot Lotus"),
        basePrice: 70,
        description: localized("مشروب ساخن غني بزبدة وبسكويت اللوتس المكرمل", "Warm creamy drink infused with spiced caramelized Lotus Biscoff"),
      },
      {
        name: localized("هوت فستق", "Hot Pistachio"),
        basePrice: 90,
        featured: true,
        description: localized("مشروب ساخن فاخر بكريمة الفستق الغنية والحليب الدافئ", "Indulgent hot steamed milk blended with rich pistachio cream"),
      },
      {
        name: localized("هوت أوريو", "Hot Oreo"),
        basePrice: 70,
        description: localized("شوكولاتة ساخنة كريمية ممزوجة بقطع بسكويت الأوريو", "Warm chocolate milk blended with crunchy Oreo cookie crumbles"),
      },
      {
        name: localized("هوت كيندر", "Hot Kinder"),
        basePrice: 80,
        description: localized("مشروب ساخن كريمي بنكهة شوكولاتة الكيندر الذائبة", "Silky hot drink melted with creamy Kinder milk chocolate"),
      },
      {
        name: localized("سحلب سادة", "Plain Sahlab"),
        basePrice: 45,
        description: localized("سحلب مصري دافئ بقوام كريمي ناعم ورشة قرفة وجوز هند", "Traditional warm creamy sahlab dusted with cinnamon and coconut"),
      },
      {
        name: localized("سحلب مكسرات", "Nuts Sahlab"),
        basePrice: 80,
        description: localized("سحلب كريمي ساخن غني بتشكيلة مكسرات محمّصة فاخرة", "Rich warm sahlab generously topped with roasted assorted nuts"),
      },
      {
        name: localized("سحلب فواكه", "Fruits Sahlab"),
        basePrice: 60,
        description: localized("سحلب دافئ وكريمي مزين بقطع فواكه طازجة موسمية", "Velvety warm sahlab topped with colorful fresh seasonal fruits"),
      },
      {
        name: localized("سحلب نوتيلا", "Nutella Sahlab"),
        basePrice: 70,
        description: localized("سحلب ساخن ممزوج بصوص شوكولاتة النوتيلا الغنية بالبندق", "Warm creamy sahlab swirled with rich hazelnut Nutella"),
      },
    ],
  },
  {
    name: localized("اسبريسو", "Espresso"),
    description: localized("قهوة اسبريسو ومشروبات القهوة المختصة الساخنة", "Freshly pulled espresso and hot specialty coffee"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/3a2d6d15-519a-4f6e-a121-d3531043397d.webp",
    items: [
      {
        name: localized("اسبريسو", "Espresso"),
        basePrice: 45,
        description: localized("جرعة اسبريسو مركّزة بكريما ذهبية غنية ونكهة قوية", "Intense freshly pulled espresso shot crowned with golden crema"),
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
      {
        name: localized("أفوجاتو", "Affogato"),
        basePrice: 65,
        description: localized("بولة آيس كريم فانيلا غارقة في جرعة اسبريسو ساخنة", "Creamy vanilla ice cream drowned in a hot shot of rich espresso"),
      },
      {
        name: localized("كومبانا", "Espresso Con Panna"),
        basePrice: 60,
        description: localized("اسبريسو ساخن قوي مزين بطبقة كريمة مخفوقة ناعمة", "Bold hot espresso topped with a dollop of velvety whipped cream"),
      },
      {
        name: localized("أمريكانو", "Americano"),
        basePrice: 55,
        description: localized("اسبريسو غني ممزوج بالماء الساخن لمذاق قهوة متوازن", "Fresh espresso lengthened with hot water for a smooth, clean cup"),
      },
      {
        name: localized("كابتشينو كلاسيك", "Classic Cappuccino"),
        basePrice: 65,
        description: localized("توازن مثالي بين الاسبريسو والحليب المبخر والفوم الكثيف", "Classic balance of espresso, steamed milk, and thick velvety foam"),
      },
      {
        name: localized("كابتشينو فليفر", "Flavored Cappuccino"),
        basePrice: 70,
        description: localized("كابتشينو كريمي ساخن مضاف إليه نكهتك المفضلة", "Creamy hot cappuccino infused with your choice of sweet syrup"),
      },
      {
        name: localized("لاتيه", "Latte"),
        basePrice: 60,
        description: localized("اسبريسو ناعم مع حليب مبخر دافئ وطبقة فوم خفيفة", "Smooth espresso combined with steamed milk and a light microfoam"),
      },
      {
        name: localized("ميكاتو", "Macchiato"),
        basePrice: 55,
        description: localized("اسبريسو مركز مزيّن بلمسة خفيفة من فوم الحليب", "Rich espresso marked with a delicate touch of steamed milk foam"),
      },
      {
        name: localized("كورتادو", "Cortado"),
        basePrice: 60,
        description: localized("كمية متساوية من الاسبريسو والحليب الدافئ لمذاق قوي وناعم", "Equal parts bold espresso and warm milk for a balanced, silky sip"),
      },
      {
        name: localized("فلات وايت", "Flat White"),
        basePrice: 55,
        description: localized("اسبريسو غني مع حليب مخملي وفوم ناعم رقيق", "Velvety microfoamed milk poured over a rich double espresso base"),
      },
      {
        name: localized("سينابون لاتيه", "Cinnabon Latte"),
        basePrice: 70,
        description: localized("لاتيه دافئ بنكهة السينابون والقرفة والسكر البني الغني", "Warm latte infused with cinnamon roll spice and sweet caramelized notes"),
      },
      {
        name: localized("سبانش لاتيه", "Spanish Latte"),
        basePrice: 80,
        featured: true,
        description: localized("اسبريسو ساخن مع حليب مبخر وحليب مكثف محلى كريمي", "Hot espresso blended with steamed milk and rich sweetened condensed milk"),
      },
      {
        name: localized("موكا كلاسيك", "Classic Mocha"),
        basePrice: 70,
        description: localized("مزيج دافئ من الاسبريسو والشوكولاتة الغنية والحليب المبخر", "Warm fusion of espresso, rich dark chocolate, and steamed milk"),
      },
      {
        name: localized("ماتشا لاتيه", "Matcha Latte"),
        basePrice: 85,
        description: localized("شاي ماتشا أخضر ياباني مخفوق مع حليب ساخن كريمي", "Ceremonial-style green matcha whisked into silky steamed milk"),
      },
      {
        name: localized("موكا لوتس", "Lotus Mocha"),
        basePrice: 75,
        description: localized("اسبريسو وشوكولاتة مع زبدة اللوتس المكرملة والحليب الساخن", "Hot mocha enriched with caramelized Lotus Biscoff spread and steamed milk"),
      },
      {
        name: localized("وايت موكا", "White Mocha"),
        basePrice: 70,
        description: localized("اسبريسو دافئ ممزوج بالشوكولاتة البيضاء الكريمية والحليب", "Smooth espresso melted with sweet white chocolate and steamed milk"),
      },
      {
        name: localized("موكا فستق", "Pistachio Mocha"),
        basePrice: 85,
        description: localized("اسبريسو وشوكولاتة مع كريمة الفستق الفاخرة والحليب الساخن", "Rich hot mocha layered with creamy roasted pistachio and espresso"),
      },
    ],
  },
  {
    name: localized("القهوة", "Turkish & Colombian Coffee"),
    description: localized("قهوة تركي وكولومبي بتحميص فاتح أو وسط أو غامق", "Turkish and Colombian coffee in light, medium, or dark roast"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/e688c2c2-5fa7-4a56-a480-d05ec351d184.webp",
    items: [
      {
        name: localized("قهوة تركي سادة", "Plain Turkish Coffee"),
        basePrice: 35,
        description: localized("قهوة تركي أصيلة بوِش غني محضّرة بدرجة التحميص المفضلة", "Authentic finely ground Turkish coffee brewed with rich foam to your roast preference"),
        variantGroups: SINGLE_DOUBLE_COFFEE_GROUPS,
      },
      {
        name: localized("قهوة تركي محوج", "Spiced Turkish Coffee"),
        basePrice: 35,
        description: localized("قهوة تركي محوجة بالهيل والتوابل العطرية الشرقية الأصيلة", "Traditional Turkish coffee infused with aromatic cardamom and oriental spices"),
        variantGroups: SINGLE_DOUBLE_COFFEE_GROUPS,
      },
      {
        name: localized("قهوة كولومبي", "Colombian Coffee"),
        basePrice: 35,
        description: localized("بن كولومبي فاخر بقوام متوازن ونكهة غنية بدرجة تحميصك", "Premium Colombian coffee with a smooth body and rich aroma in your chosen roast"),
        variantGroups: SINGLE_DOUBLE_COFFEE_GROUPS,
      },
    ],
  },
  {
    name: localized("قهوة فرنسية", "French Coffee"),
    description: localized("قهوة فرنسية كريمية بنكهات متنوعة", "Creamy French coffee in classic and specialty flavors"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/d74d089b-24de-4dd6-8574-31700166aead.webp",
    items: [
      {
        name: localized("فرنسي كلاسيك", "Classic French Coffee"),
        basePrice: 60,
        description: localized("قهوة فرنسية ناعمة مطبوخة بالحليب الساخن وقوام كريمي", "Smooth classic French coffee simmered with hot creamy milk"),
      },
      {
        name: localized("فرنسي بندق", "Hazelnut French Coffee"),
        basePrice: 70,
        description: localized("قهوة فرنسية بالحليب غنية بنكهة البندق المحمّص العطري", "Creamy French coffee infused with warm roasted hazelnut flavor"),
      },
      {
        name: localized("فرنسي شوكولاتة", "Chocolate French Coffee"),
        basePrice: 60,
        description: localized("قهوة فرنسية بالحليب ممزوجة بلمسة شوكولاتة غنية ودافئة", "Velvety French milk coffee blended with rich chocolate notes"),
      },
      {
        name: localized("فرنسي فستق", "Pistachio French Coffee"),
        basePrice: 80,
        description: localized("قهوة فرنسية كريمية بنكهة الفستق الفاخر والمميز", "Luxurious creamy French coffee infused with roasted pistachio"),
      },
      {
        name: localized("فرنسي كراميل", "Caramel French Coffee"),
        basePrice: 60,
        description: localized("قهوة فرنسية بالحليب محلاة بصوص الكراميل الذهبي الدافئ", "Silky French milk coffee swirled with sweet golden caramel"),
      },
    ],
  },
  {
    name: localized("شاي مثلج", "Iced Tea"),
    description: localized("بوبا تي وشاي مثلج منعش بنكهات الفواكه", "Refreshing iced teas and boba tea flavors"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/b90b84e1-3e31-45c0-a3e3-bac082ae825d.webp",
    items: [
      {
        name: localized("بوبا تي", "Boba Tea"),
        basePrice: 50,
        featured: true,
        description: localized("مشروب بوبا مثلج ومنعش مع كرات البوبا بنكهتك المفضلة", "Chilled refreshing boba tea served with popping pearls in your chosen flavor"),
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
      {
        name: localized("آيس تي بندق", "Hazelnut Iced Tea"),
        basePrice: 45,
        description: localized("شاي مثلج بارد بنكهة البندق المحمّص الناعمة والمميزة", "Chilled brewed iced tea infused with smooth roasted hazelnut"),
      },
      {
        name: localized("آيس بلاك تي", "Iced Black Tea"),
        basePrice: 40,
        description: localized("شاي أسود مثلج ومنعش يقدم مع الثلج لطعم نقي وكلاسيكي", "Crisp freshly brewed black tea served cold over ice"),
      },
      {
        name: localized("آيس تي فانيلا", "Vanilla Iced Tea"),
        basePrice: 45,
        description: localized("شاي مثلج ناعم بلمسة فانيلا عطرية ومنعشة", "Refreshing iced tea delicately scented with sweet vanilla"),
      },
      {
        name: localized("آيس تي ليمون", "Lemon Iced Tea"),
        basePrice: 45,
        description: localized("شاي مثلج منعش ممزوج بعصير الليمون الحامض البارد", "Zesty chilled iced tea brightened with crisp lemon flavor"),
      },
      {
        name: localized("آيس تي خوخ", "Peach Iced Tea"),
        basePrice: 45,
        description: localized("شاي مثلج بارد بنكهة الخوخ الصيفي الحلو والمنعش", "Cool brewed iced tea infused with juicy sweet peach"),
      },
      {
        name: localized("آيس تي باشون فروت", "Passion Fruit Iced Tea"),
        basePrice: 45,
        description: localized("شاي مثلج استوائي بنكهة الباشون فروت المنعشة", "Vibrant chilled iced tea bursting with tangy tropical passion fruit"),
      },
      {
        name: localized("آيس تي فراولة", "Strawberry Iced Tea"),
        basePrice: 45,
        description: localized("شاي مثلج بارد ممزوج بنكهة الفراولة الحلوة المنعشة", "Chilled iced tea blended with sweet, fruity strawberry notes"),
      },
      {
        name: localized("آيس تي بلوبيري", "Blueberry Iced Tea"),
        basePrice: 45,
        description: localized("شاي مثلج منعش بنكهة التوت الأزرق الغني", "Refreshing iced tea infused with juicy wild blueberry"),
      },
      {
        name: localized("آيس تي ميكس بيري", "Mix Berry Iced Tea"),
        basePrice: 45,
        description: localized("شاي مثلج بارد بخليط التوت المشكل المنعش", "Cool iced tea packed with a vibrant mixed berry blend"),
      },
    ],
  },
  {
    name: localized("عصائر فريش", "Fresh Juices"),
    description: localized("عصائر فواكه طازجة 100%", "Freshly squeezed natural fruit juices"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/cb43b6e5-f7b8-42bf-90b3-276d4e2a9357.webp",
    items: [
      {
        name: localized("أفوكادو عسل", "Avocado Honey"),
        basePrice: 90,
        description: localized("أفوكادو طازج كريمي محلى بعسل النحل الطبيعي", "Creamy fresh avocado blended smoothly with natural honey"),
      },
      {
        name: localized("أفوكادو عسل ومكسرات", "Avocado Honey & Nuts"),
        basePrice: 130,
        featured: true,
        description: localized("أفوكادو طازج غني بالعسل الطبيعي وتشكيلة مكسرات فاخرة", "Rich fresh avocado smoothie topped with pure honey and crunchy nuts"),
      },
      {
        name: localized("كيوي", "Kiwi"),
        basePrice: 85,
        description: localized("عصير كيوي طازج ومنعش بطعم حلو وحامض متوازن", "Freshly blended kiwi juice with a bright sweet-tart flavor"),
      },
      {
        name: localized("فراولة", "Strawberry"),
        basePrice: 60,
        description: localized("عصير فراولة طبيعي طازج بقوام غني ومذاق حلو", "Fresh natural strawberry juice blended thick and sweet"),
      },
      {
        name: localized("بطيخ", "Watermelon"),
        basePrice: 65,
        description: localized("عصير بطيخ طازج مثلج ومنعش مثالي للأيام الحارة", "Chilled freshly pressed watermelon juice, light and ultra-refreshing"),
      },
      {
        name: localized("مانجو", "Mango"),
        basePrice: 70,
        description: localized("عصير مانجو طبيعي ثقيل وغني بأجود أنواع المانجو", "Thick, luscious fresh mango juice made from ripe sweet mangoes"),
      },
      {
        name: localized("موز حليب", "Banana Milk"),
        basePrice: 60,
        description: localized("موز طازج مخفوق مع الحليب البارد لقوام كريمي مغذّي", "Ripe bananas blended with cold fresh milk for a creamy classic"),
      },
      {
        name: localized("بلح حليب", "Dates Milk"),
        basePrice: 60,
        description: localized("بلح طبيعي غني مخفوق مع الحليب البارد لطاقة طبيعية", "Naturally sweet dates blended with cold milk for a wholesome treat"),
      },
      {
        name: localized("خوخ", "Peach"),
        basePrice: 60,
        description: localized("عصير خوخ طازج ناعم بطعم فاكهي غني ومنعش", "Smooth, refreshing juice pressed from sweet ripe peaches"),
      },
      {
        name: localized("رمان", "Pomegranate"),
        basePrice: 60,
        description: localized("عصير رمان طبيعي طازج غني بمضادات الأكسدة", "Freshly pressed ruby pomegranate juice with a crisp natural tang"),
      },
      {
        name: localized("ليمون نعناع", "Lemon Mint"),
        basePrice: 50,
        description: localized("ليمون طازج مخفوق مع أوراق النعناع الفريش والثلج", "Zesty fresh lemon blended with crisp mint leaves and crushed ice"),
      },
      {
        name: localized("برتقال", "Orange"),
        basePrice: 60,
        description: localized("عصير برتقال طازج ومنعش غني بفيتامين سي", "Refreshing freshly squeezed orange juice served chilled"),
      },
      {
        name: localized("برتقال بيور", "Pure Orange"),
        basePrice: 80,
        description: localized("عصير برتقال طبيعي 100% بدون أي إضافات أو ماء", "100% pure freshly squeezed orange juice with zero water or additives"),
      },
    ],
  },
  {
    name: localized("سموزي", "Smoothies"),
    description: localized("سموزي بارد ومنعش حسب اختيارك", "Chilled refreshing smoothies made to order"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/406f8a30-6008-47ea-ae3e-bfa1ddd89768.webp",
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
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/59ca53e9-5068-4d13-b3ac-f8d44438925d.webp",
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
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/bdb6434b-7e92-4b51-8c13-2c99eb23ee8d.webp",
    items: [
      {
        name: localized("لبان", "Bubblegum"),
        basePrice: 70,
        description: localized("ميلك شيك كريمي أو زبادي بارد بنكهة اللبان المميزة", "Creamy milkshake or chilled blended yogurt in fun bubblegum flavor"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("فانيلا", "Vanilla"),
        basePrice: 80,
        description: localized("ميلك شيك كلاسيكي أو زبادي خلاط بنكهة الفانيلا الغنية", "Classic creamy milkshake or blended yogurt with rich vanilla"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("فستق", "Pistachio"),
        basePrice: 100,
        description: localized("ميلك شيك فاخر أو زبادي بارد بنكهة الفستق الكريمي", "Indulgent milkshake or chilled yogurt infused with creamy pistachio"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("شوكليت", "Chocolate"),
        basePrice: 90,
        description: localized("ميلك شيك غني أو زبادي خلاط بنكهة الشوكولاتة الفاخرة", "Rich velvety milkshake or blended yogurt packed with chocolate"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("سنيكرز", "Snickers"),
        basePrice: 100,
        description: localized("ميلك شيك أو زبادي ممزوج بشوكولاتة السنيكرز والكراميل والفول السوداني", "Creamy milkshake or yogurt blended with Snickers chocolate, caramel & peanuts"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("ميكس فواكه", "Mix Fruits"),
        basePrice: 90,
        description: localized("ميلك شيك أو زبادي خلاط غني بخليط الفواكه المنعشة", "Refreshing milkshake or blended yogurt made with mixed fruit flavors"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("باشون فروت", "Passion Fruit"),
        basePrice: 80,
        description: localized("ميلك شيك أو زبادي بارد بنكهة الباشون فروت الاستوائية", "Smooth milkshake or chilled yogurt with tangy tropical passion fruit"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("فراولة", "Strawberry"),
        basePrice: 80,
        description: localized("ميلك شيك كريمي أو زبادي خلاط بنكهة الفراولة الطازجة", "Sweet creamy milkshake or blended yogurt with fresh strawberry flavor"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("أناناس", "Pineapple"),
        basePrice: 80,
        description: localized("ميلك شيك أو زبادي منعش بنكهة الأناناس الاستوائي", "Cool creamy milkshake or blended yogurt with sweet pineapple"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("بلوبيري", "Blueberry"),
        basePrice: 80,
        description: localized("ميلك شيك أو زبادي بارد بنكهة التوت الأزرق اللذيذ", "Velvety milkshake or chilled yogurt swirled with juicy blueberry"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("ميكس بيري", "Mix Berry"),
        basePrice: 80,
        description: localized("ميلك شيك أو زبادي خلاط بنكهة التوت المشكل المنعش", "Creamy milkshake or blended yogurt bursting with mixed berries"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("راسبيري", "Raspberry"),
        basePrice: 80,
        description: localized("ميلك شيك أو زبادي بارد بنكهة التوت الأحمر المنعشة", "Smooth milkshake or chilled yogurt infused with bright raspberry"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("كراميل", "Caramel"),
        basePrice: 90,
        description: localized("ميلك شيك كريمي أو زبادي خلاط بصوص الكراميل الذهبي", "Rich milkshake or blended yogurt swirled with golden caramel"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("أوريو", "Oreo"),
        basePrice: 90,
        description: localized("ميلك شيك أو زبادي مخفوق بقطع بسكويت الأوريو المقرمشة", "Thick milkshake or chilled yogurt blended with crunchy Oreo cookies"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("مانجو", "Mango"),
        basePrice: 80,
        description: localized("ميلك شيك أو زبادي بارد بنكهة المانجو الاستوائية الغنية", "Smooth milkshake or chilled yogurt infused with sweet ripe mango"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("كيوي", "Kiwi"),
        basePrice: 80,
        description: localized("ميلك شيك أو زبادي منعش بنكهة الكيوي الحامض الحلو", "Refreshing milkshake or blended yogurt with lively kiwi flavor"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("تفاح أخضر", "Green Apple"),
        basePrice: 80,
        description: localized("ميلك شيك أو زبادي بارد بنكهة التفاح الأخضر المنعش", "Crisp, cool milkshake or blended yogurt with tangy green apple"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("أفوجاتو", "Affogato"),
        basePrice: 90,
        description: localized("ميلك شيك أو زبادي كريمي ممزوج بجرعة اسبريسو غنية", "Creamy milkshake or yogurt blended with a bold espresso shot"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("لوتس", "Lotus"),
        basePrice: 100,
        description: localized("ميلك شيك فاخر أو زبادي خلاط بزبدة وبسكويت اللوتس", "Rich milkshake or blended yogurt made with caramelized Lotus Biscoff"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
      {
        name: localized("كيندر", "Kinder"),
        basePrice: 100,
        description: localized("ميلك شيك كريمي أو زبادي بارد بشوكولاتة الكيندر اللذيذة", "Decadent milkshake or chilled yogurt blended with Kinder chocolate"),
        variantGroups: MILKSHAKE_YOGURT_GROUP,
      },
    ],
  },
  {
    name: localized("ميكسات صودا", "Soda Mixes"),
    description: localized("موهيتو وميكسات صودا منعشة بالنعناع الفريش", "Refreshing mojitos and signature soda mixes with fresh mint"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/7262eda1-6c07-4fe3-853e-7ac2a3281a35.webp",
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
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/b7139be5-92fc-4210-bc73-fbf92a74b059.webp",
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
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/e6e3ee2b-89de-4d32-9c99-01d2facdf989.webp",
    items: [
      {
        name: localized("وافل سنيكرز", "Snickers Waffle"),
        basePrice: 140,
        description: localized("وافل ذهبي مقرمش مغطى بالشوكولاتة والكراميل وقطع السنيكرز", "Golden crispy waffle loaded with chocolate, caramel, and Snickers chunks"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل بنانا نوتيلا", "Banana Nutella Waffle"),
        basePrice: 120,
        description: localized("وافل طازج دافئ مغطى بشرائح الموز الطازج وشوكولاتة النوتيلا", "Warm crispy waffle topped with fresh banana slices and creamy Nutella"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل ميكس اسبشيال", "Special Mix Waffle"),
        basePrice: 120,
        description: localized("وافل مقرمش بتشكيلة صوصاتنا الخاصة الغنية والمميزة", "Freshly baked waffle drizzled with our signature house sauce blend"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل نوتيلا", "Nutella Waffle"),
        basePrice: 100,
        description: localized("وافل بلجيكي طازج غارق في شوكولاتة النوتيلا بالبندق", "Warm crispy waffle generously coated with rich hazelnut Nutella"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل وايت شوكليت", "White Chocolate Waffle"),
        basePrice: 100,
        description: localized("وافل ذهبي ساخن مغطى بصوص الشوكولاتة البيضاء الكريمية", "Crispy golden waffle drizzled with silky melted white chocolate"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل كراميل", "Caramel Waffle"),
        basePrice: 95,
        description: localized("وافل طازج ومقرمش مغطى بصوص الكراميل الذهبي الغني", "Warm waffle finished with smooth, buttery golden caramel sauce"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل أوريو", "Oreo Waffle"),
        basePrice: 120,
        description: localized("وافل مقرمش بصوص الشوكولاتة وقطع بسكويت الأوريو المقرمشة", "Fresh waffle topped with chocolate sauce and crushed Oreo cookies"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل ميكس شوكليت", "Mix Chocolate Waffle"),
        basePrice: 115,
        description: localized("وافل ساخن بمزيج الشوكولاتة الداكنة والبيضاء والنوتيلا", "Warm waffle drizzled with a decadent trio of milk, white & dark chocolate"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل فواكه", "Fruits Waffle"),
        basePrice: 140,
        description: localized("وافل طازج مزين بتشكيلة فواكه موسمية طازجة وصوص غني", "Crispy waffle topped with colorful fresh seasonal fruits and sweet drizzle"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل كيندر", "Kinder Waffle"),
        basePrice: 130,
        description: localized("وافل مقرمش مغطى بصوص شوكولاتة الكيندر الكريمية الذائبة", "Fresh waffle layered with creamy melted Kinder chocolate sauce"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل فستق", "Pistachio Waffle"),
        basePrice: 140,
        description: localized("وافل ساخن غني بكريمة الفستق الفاخرة ورشة فستق مجروش", "Golden waffle smothered in rich pistachio cream and crushed pistachios"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل لوتس", "Lotus Waffle"),
        basePrice: 120,
        description: localized("وافل طازج مغطى بزبدة اللوتس الذائبة وبسكويت اللوتس المطحون", "Warm waffle coated with melted Lotus Biscoff spread and biscuit crumbs"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل ميكس فستق ولوتس", "Pistachio & Lotus Mix Waffle"),
        basePrice: 150,
        featured: true,
        description: localized("وافل مقرمش يجمع بين كريمة الفستق الفاخرة وزبدة اللوتس الذائبة", "Crispy waffle combining luscious pistachio cream and caramelized Lotus Biscoff"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وافل دارك شوكليت", "Dark Chocolate Waffle"),
        basePrice: 95,
        description: localized("وافل طازج مغطى بصوص الشوكولاتة الداكنة الغنية لمحبي الطعم القوي", "Warm crispy waffle drizzled with intense, rich dark chocolate"),
        extraGroups: DESSERT_EXTRAS,
      },
    ],
  },
  {
    name: localized("بان كيك & ميني بان كيك", "Pancakes & Mini Pancakes"),
    description: localized("بان كيك وميني بان كيك طازج بأشهى الصوصات", "Fluffy pancakes & mini pancakes with signature toppings"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/335b7ad1-8084-43bb-a519-a39c96e1dcfb.webp",
    items: [
      {
        name: localized("نوتيلا", "Nutella"),
        basePrice: 110,
        description: localized("بان كيك أو ميني بان كيك هش ودافئ مغطى بشوكولاتة النوتيلا", "Warm fluffy pancakes or mini pancakes smothered in creamy Nutella"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("وايت شوكليت", "White Chocolate"),
        basePrice: 110,
        description: localized("بان كيك أو ميني بان كيك طازج بصوص الشوكولاتة البيضاء الناعمة", "Fluffy pancakes or mini pancakes drizzled with silky white chocolate"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("فستق", "Pistachio"),
        basePrice: 145,
        description: localized("بان كيك أو ميني بان كيك غني بكريمة الفستق الفاخرة", "Warm pancakes or mini pancakes topped with rich pistachio cream"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("لوتس", "Lotus"),
        basePrice: 125,
        description: localized("بان كيك أو ميني بان كيك بزبدة اللوتس الذائبة وبسكويت اللوتس", "Fluffy pancakes or mini pancakes coated with Lotus Biscoff spread and crumbs"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("كيندر", "Kinder"),
        basePrice: 135,
        description: localized("بان كيك أو ميني بان كيك دافئ بصوص شوكولاتة الكيندر الكريمية", "Warm pancakes or mini pancakes layered with melted Kinder chocolate"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("سنيكرز", "Snickers"),
        basePrice: 145,
        description: localized("بان كيك أو ميني بان كيك بالشوكولاتة والكراميل وقطع السنيكرز", "Fluffy pancakes or mini pancakes loaded with chocolate, caramel & Snickers"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("أوريو", "Oreo"),
        basePrice: 125,
        description: localized("بان كيك أو ميني بان كيك بصوص الشوكولاتة وقطع الأوريو المقرمشة", "Warm pancakes or mini pancakes topped with chocolate and crushed Oreos"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("ميكس شوكليت", "Mix Chocolate"),
        basePrice: 120,
        description: localized("بان كيك أو ميني بان كيك بتشكيلة الشوكولاتة الداكنة والبيضاء والحليب", "Fluffy pancakes or mini pancakes drizzled with milk, white & dark chocolate"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("فواكه", "Fruits"),
        basePrice: 145,
        description: localized("بان كيك أو ميني بان كيك طازج مزين بتشكيلة فواكه موسمية", "Warm fluffy pancakes or mini pancakes topped with fresh seasonal fruits"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("كراميل", "Caramel"),
        basePrice: 100,
        description: localized("بان كيك أو ميني بان كيك هش بصوص الكراميل الذهبي الدافئ", "Fluffy pancakes or mini pancakes drizzled with warm golden caramel"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("ميكس اسبشيال", "Special Mix"),
        basePrice: 125,
        description: localized("بان كيك أو ميني بان كيك بتشكيلة صوصاتنا الخاصة المميزة", "Warm pancakes or mini pancakes topped with our signature house sauces"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("ميكس فستق ولوتس", "Pistachio & Lotus Mix"),
        basePrice: 150,
        featured: true,
        description: localized("بان كيك أو ميني بان كيك فاخر بكريمة الفستق وزبدة اللوتس", "Fluffy pancakes or mini pancakes combining pistachio cream and Lotus Biscoff"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("دارك شوكليت", "Dark Chocolate"),
        basePrice: 100,
        description: localized("بان كيك أو ميني بان كيك دافئ بصوص الشوكولاتة الداكنة الغنية", "Warm fluffy pancakes or mini pancakes coated with rich dark chocolate"),
        variantGroups: PANCAKE_STYLE_GROUP,
        extraGroups: DESSERT_EXTRAS,
      },
    ],
  },
  {
    name: localized("كريب حلو", "Sweet Crepes"),
    description: localized("كريب حلو محشو كيك وكريمة وأفخم الشوكولاتات", "Sweet crepes stuffed with cake, cream, and premium chocolates"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/96549cdb-0be1-457a-a2b9-5536802d7813.webp",
    items: [
      {
        name: localized("كريب دبي", "Dubai Crepe"),
        basePrice: 130,
        featured: true,
        description: localized("كريب مقرمش محشو كنافة محمّصة وكريمة الفستق الفاخرة والشوكولاتة", "Signature crispy crepe stuffed with toasted kunafa, pistachio cream & chocolate"),
        extraGroups: DESSERT_EXTRAS,
      },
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
      {
        name: localized("بنانا رول نوتيلا", "Banana Nutella Roll"),
        basePrice: 100,
        description: localized("رول كريب محشو موز طازج وغارق في شوكولاتة النوتيلا", "Rolled sweet crepe filled with fresh banana and rich Nutella"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("براونيز رول", "Brownies Roll"),
        basePrice: 100,
        description: localized("رول كريب محشو قطع براونيز شوكولاتة دافئة وصوص غني", "Rolled crepe stuffed with fudgy chocolate brownies and rich sauce"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("فادج رول", "Fudge Roll"),
        basePrice: 100,
        description: localized("رول كريب محشو كيك فادج شوكولاتة غني وصوص شوكولاتة ذائب", "Rolled crepe packed with decadent chocolate fudge cake and warm drizzle"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("ريد فيلفت رول نوتيلا وفراولة", "Red Velvet Nutella & Strawberry Roll"),
        basePrice: 100,
        description: localized("رول كريب محشو كيك ريد فيلفت ونوتيلا وقطع فراولة طازجة", "Rolled crepe filled with red velvet cake, Nutella, and fresh strawberries"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("هوهوز / توينكيز رول", "Hohos / Twinkies Roll"),
        basePrice: 100,
        description: localized("رول كريب محشو هوهوز أو توينكيز حسب اختيارك مع صوص شوكولاتة", "Rolled sweet crepe stuffed with your choice of Hohos or Twinkies and chocolate drizzle"),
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
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/34e42516-4392-411a-9e7b-045f1de36396.webp",
    items: [
      {
        name: localized("مكسرات", "Nuts"),
        basePrice: 50,
        description: localized("تشكيلة مكسرات محمّصة فاخرة لإضافتها على طلبك", "Premium roasted assorted nuts to top your favorite treat"),
      },
      {
        name: localized("فواكه", "Fruits"),
        basePrice: 40,
        description: localized("قطع فواكه موسمية طازجة مقطّعة يومياً", "Freshly diced seasonal fruits to pair with any dessert"),
      },
      {
        name: localized("آيس كريم 1 بولة", "Ice Cream (1 Scoop)"),
        basePrice: 15,
        description: localized("بولة آيس كريم كريمي بارد لإضافتها على الحلويات أو المشروبات", "One creamy scoop of ice cream to elevate any dessert or drink"),
      },
      {
        name: localized("مارشميلو", "Marshmallow"),
        basePrice: 20,
        description: localized("قطع مارشميلو طرية لإضافتها على المشروبات الساخنة والحلويات", "Soft fluffy marshmallows to top hot drinks and desserts"),
      },
    ],
  },
  {
    name: localized("فروت سلاد", "Fruit Salad"),
    description: localized("أطباق فواكه طازجة وفروت سلاد", "Fresh seasonal fruit platters and fruit salads"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/ecf56784-9f94-4806-94b3-dd9936f31c78.webp",
    items: [
      {
        name: localized("طبق فواكه M", "Fruit Platter M"),
        basePrice: 150,
        description: localized("طبق متوسط من الفواكه الموسمية الطازجة المقطّعة بعناية", "Medium platter of freshly cut assorted seasonal fruits"),
      },
      {
        name: localized("طبق فواكه L", "Fruit Platter L"),
        basePrice: 200,
        description: localized("طبق كبير غني بتشكيلة متنوعة من الفواكه الطازجة للمشاركة", "Large vibrant platter of assorted fresh fruits, great for sharing"),
      },
      {
        name: localized("طبق فواكه XL", "Fruit Platter XL"),
        basePrice: 280,
        description: localized("طبق عائلي كبير جداً بأشهى الفواكه الموسمية الطازجة", "Extra-large family platter loaded with fresh seasonal fruits"),
      },
      {
        name: localized("فروت سلاد", "Fruit Salad"),
        basePrice: 70,
        description: localized("سلطة فواكه طازجة مقطّعة مع عصير طبيعي منعش", "Freshly diced mixed fruit salad served with natural fruit juice"),
      },
      {
        name: localized("فروت سلاد آيس", "Fruit Salad with Ice Cream"),
        basePrice: 85,
        description: localized("سلطة فواكه طازجة مزينة ببولة آيس كريم كريمي بارد", "Fresh mixed fruit salad topped with a creamy scoop of ice cream"),
      },
    ],
  },
  {
    name: localized("مادنس", "Madness"),
    description: localized("حلويات مادنس غنية بالصوصات والشوكولاتة", "Rich Madness desserts loaded with premium sauces"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/54d37f14-862f-4005-8409-6a1b205953d0.webp",
    items: [
      {
        name: localized("مادنس أوريو", "Oreo Madness"),
        basePrice: 110,
        description: localized("طبق مادنس غني بالآيس كريم والصوص وقطع بسكويت الأوريو", "Indulgent Madness bowl layered with ice cream, sauce & crushed Oreos"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("مادنس نوتيلا", "Nutella Madness"),
        basePrice: 100,
        description: localized("طبق مادنس كريمي غارق في شوكولاتة النوتيلا بالبندق", "Creamy Madness dessert drenched in rich hazelnut Nutella"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("مادنس لوتس", "Lotus Madness"),
        basePrice: 120,
        description: localized("طبق مادنس غني بزبدة اللوتس الذائبة وبسكويت اللوتس المقرمش", "Rich Madness bowl loaded with melted Lotus Biscoff spread & crumbs"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("مادنس فستق", "Pistachio Madness"),
        basePrice: 140,
        featured: true,
        description: localized("طبق مادنس فاخر بكريمة الفستق الغنية ورشة فستق مجروش", "Luxurious Madness bowl topped with creamy pistachio and crushed nuts"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("مادنس فراولة", "Strawberry Madness"),
        basePrice: 110,
        description: localized("طبق مادنس منعش بقطع الفراولة الطازجة وصوص الفراولة الغني", "Sweet Madness dessert layered with fresh strawberries and berry sauce"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("مادنس فواكه", "Fruits Madness"),
        basePrice: 130,
        description: localized("طبق مادنس مميز بتشكيلة فواكه موسمية طازجة وصوصات غنية", "Vibrant Madness bowl packed with fresh seasonal fruits and sweet sauces"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("مادنس ميكس شوكليت", "Mix Chocolate Madness"),
        basePrice: 125,
        description: localized("طبق مادنس لعشاق الشوكولاتة بمزيج الشوكولاتة الداكنة والبيضاء والحليب", "Chocolate lover's Madness bowl with a rich trio of melted chocolates"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("مادنس كيندر", "Kinder Madness"),
        basePrice: 130,
        description: localized("طبق مادنس كريمي مغطى بشوكولاتة الكيندر الذائبة", "Decadent Madness dessert smothered in creamy melted Kinder chocolate"),
        extraGroups: DESSERT_EXTRAS,
      },
      {
        name: localized("مادنس كراميل", "Caramel Madness"),
        basePrice: 100,
        description: localized("طبق مادنس ناعم مغطى بصوص الكراميل الذهبي اللذيذ", "Smooth Madness bowl drizzled generously with buttery golden caramel"),
        extraGroups: DESSERT_EXTRAS,
      },
    ],
  },
  {
    name: localized("سوفت درينك", "Soft Drinks"),
    description: localized("مشروبات غازية ومشروبات طاقة مثلجة ومنعشة", "Chilled sodas, malt beverages, and refreshing energy drinks"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/e4d1bac7-3780-4c13-9a11-54225d4d8e48.webp",
    items: [
      {
        name: localized("بيبسي", "Pepsi"),
        basePrice: 30,
        description: localized("مشروب بيبسي غازي مثلج ومنعش", "Ice-cold classic Pepsi cola"),
      },
      {
        name: localized("مونستر", "Monster Energy"),
        basePrice: 65,
        description: localized("مشروب طاقة مونستر بارد لانتعاش وطاقة فورية", "Chilled Monster Energy drink for a bold refreshing boost"),
      },
      {
        name: localized("كوكاكولا كوفي", "Coca-Cola Coffee"),
        basePrice: 30,
        description: localized("مزيج منعش من الكوكاكولا الباردة مع لمسة قهوة غنية", "Crisp chilled Coca-Cola infused with a smooth coffee kick"),
      },
      {
        name: localized("سفن اب", "7Up"),
        basePrice: 30,
        description: localized("مشروب سفن أب غازي بنكهة الليمون المنعشة", "Crisp, chilled lemon-lime 7Up soda"),
      },
      {
        name: localized("في سفن", "V7"),
        basePrice: 30,
        description: localized("مشروب في سفن غازي بارد ومنعش بنكهة الفواكه", "Refreshing chilled V7 sparkling fruit soda"),
      },
      {
        name: localized("ميرندا تفاح", "Mirinda Green Apple"),
        basePrice: 30,
        description: localized("ميرندا غازية مثلجة بنكهة التفاح الأخضر المنعش", "Chilled sparkling Mirinda with crisp green apple flavor"),
      },
      {
        name: localized("ميرندا برتقال", "Mirinda Orange"),
        basePrice: 30,
        description: localized("ميرندا غازية باردة بنكهة البرتقال الحلو المنعش", "Ice-cold sparkling Mirinda bursting with sweet orange flavor"),
      },
      {
        name: localized("شويبس", "Schweppes"),
        basePrice: 30,
        description: localized("مشروب شويبس غازي بارد ومنعش", "Crisp chilled Schweppes sparkling soft drink"),
      },
      {
        name: localized("ريدبول جولد", "Red Bull Gold"),
        basePrice: 120,
        description: localized("مشروب طاقة ريدبول جولد مثلج بطعم غني ومنعش", "Chilled Red Bull Gold Edition energy drink"),
      },
      {
        name: localized("ماوتن ديو", "Mountain Dew"),
        basePrice: 30,
        description: localized("مشروب ماونتن ديو غازي بارد بنكهة الحمضيات المنعشة", "Ice-cold citrus-flavored Mountain Dew soda"),
      },
      {
        name: localized("فيروز", "Fayrouz"),
        basePrice: 30,
        description: localized("مشروب شعير غير كحولي بنكهة الفواكه المنعشة", "Chilled non-alcoholic sparkling malt drink with fruity notes"),
      },
      {
        name: localized("بريل", "Birell"),
        basePrice: 30,
        description: localized("مشروب شعير طبيعي غير كحولي مثلج ومنعش", "Crisp, chilled non-alcoholic natural malt beverage"),
      },
      {
        name: localized("بيبسي دايت", "Diet Pepsi"),
        basePrice: 30,
        description: localized("بيبسي دايت مثلج بدون سكر لنفس الطعم المنعش", "Ice-cold zero-sugar Diet Pepsi cola"),
      },
      {
        name: localized("سفن دايت", "Diet 7Up"),
        basePrice: 30,
        description: localized("سفن أب دايت بارد بدون سكر بنكهة الليمون المنعش", "Chilled sugar-free lemon-lime Diet 7Up"),
      },
      {
        name: localized("موسي", "Moussy"),
        basePrice: 30,
        description: localized("مشروب شعير موسي غير كحولي بارد ومنعش", "Chilled non-alcoholic Moussy malt beverage"),
      },
      {
        name: localized("ريد بول", "Red Bull"),
        basePrice: 75,
        description: localized("مشروب طاقة ريد بول الكلاسيكي مثلج ومنعش", "Ice-cold classic Red Bull energy drink"),
      },
    ],
  },
  {
    name: localized("ديزرت", "Desserts"),
    description: localized("كيكات فاخرة ومولتن وتشيز كيك وسان سباستيان طازجة يومياً", "Freshly baked cakes, molten lava cake, cheesecakes & San Sebastian"),
    image: "https://media.waleed-eltantawy.com/tenants/6b31cab18e57ee814425bfc6/products/ae0e8d8a-b464-4284-a37e-dd630431be25.webp",
    items: [
      {
        name: localized("مولتن ايس", "Molten Cake with Ice Cream"),
        basePrice: 70,
        description: localized("مولتن كيك شوكولاتة ساخن بقلب ذائب مع بولة آيس كريم فانيلا بارد", "Warm chocolate lava cake with a molten center served with vanilla ice cream"),
      },
      {
        name: localized("مولتن كيك", "Molten Cake"),
        basePrice: 90,
        featured: true,
        description: localized("كيك شوكولاتة ساخن غني بقلب شوكولاتة بلجيكية ذائبة", "Rich warm chocolate cake with an irresistible flowing molten core"),
      },
      {
        name: localized("شوكلت كيك", "Chocolate Cake"),
        basePrice: 70,
        description: localized("طبقات كيك شوكولاتة إسفنجية هشة مغطاة بجاناش شوكولاتة غني", "Moist layered chocolate sponge cake finished with silky dark ganache"),
      },
      {
        name: localized("روشيه كيك", "Ferrero Rocher Cake"),
        basePrice: 80,
        description: localized("كيك شوكولاتة وبندق فاخر بنكهة الفيريرو روشيه وقطع البندق المحمّص", "Decadent chocolate hazelnut cake inspired by Ferrero Rocher with roasted hazelnuts"),
      },
      {
        name: localized("هوني كيك", "Honey Cake"),
        basePrice: 70,
        description: localized("طبقات كيك عسل روسي رقيقة وهشة محشوة بكريمة ناعمة متوازنة", "Delicate layered Russian honey cake with light velvety cream"),
      },
      {
        name: localized("ريد فيلفيت", "Red Velvet Cake"),
        basePrice: 70,
        description: localized("كيك ريد فيلفيت مخملي ناعم محشو ومغطى بكريمة الجبنة الغنية", "Velvety crimson red velvet cake layered with smooth cream cheese frosting"),
      },
      {
        name: localized("كلاود كيك", "Cloud Cake"),
        basePrice: 80,
        description: localized("كيك هش وخفيف كالسحاب بطبقات كريمة ناعمة ومذاق لا يُقاوم", "Ultra-light, airy sponge cloud cake layered with silky sweet cream"),
      },
      {
        name: localized("تشيز سادة", "Classic Cheesecake"),
        basePrice: 55,
        description: localized("تشيز كيك كريمي ناعم على قاعدة بسكويت زبدة مقرمشة", "Rich creamy classic cheesecake set on a buttery biscuit crust"),
      },
      {
        name: localized("تشيز راسبيري", "Raspberry Cheesecake"),
        basePrice: 70,
        description: localized("تشيز كيك كريمي مغطى بصوص التوت الأحمر الحامض الحلو", "Velvety cheesecake topped with vibrant tangy-sweet raspberry compote"),
      },
      {
        name: localized("تشيز بلوبيري", "Blueberry Cheesecake"),
        basePrice: 70,
        description: localized("تشيز كيك ناعم مغطى بصوص التوت الأزرق الغني", "Creamy cheesecake crowned with luscious wild blueberry topping"),
      },
      {
        name: localized("تشيز نوتيلا", "Nutella Cheesecake"),
        basePrice: 70,
        description: localized("تشيز كيك كريمي غارق في طبقة غنية من شوكولاتة النوتيلا بالبندق", "Smooth cheesecake generously glazed with rich hazelnut Nutella"),
      },
      {
        name: localized("تشيز لوتس", "Lotus Cheesecake"),
        basePrice: 70,
        description: localized("تشيز كيك فاخر مغطى بزبدة اللوتس الذائبة وبسكويت اللوتس المقرمش", "Creamy cheesecake topped with caramelized Lotus Biscoff spread & crumbs"),
      },
      {
        name: localized("تشيز كراميل", "Caramel Cheesecake"),
        basePrice: 70,
        description: localized("تشيز كيك كريمي مزين بصوص الكراميل الذهبي الناعم", "Silky cheesecake finished with warm buttery golden caramel sauce"),
      },
      {
        name: localized("تشيز فسدق", "Pistachio Cheesecake"),
        basePrice: 85,
        featured: true,
        description: localized("تشيز كيك فاخر مغطى بكريمة الفستق الغنية ورشة فستق مجروش", "Indulgent cheesecake topped with rich roasted pistachio cream & crushed nuts"),
      },
      {
        name: localized("تشيز كيندر", "Kinder Cheesecake"),
        basePrice: 70,
        description: localized("تشيز كيك ناعم مغطى بصوص شوكولاتة الكيندر الكريمية الذائبة", "Creamy cheesecake drizzled generously with melted Kinder milk chocolate"),
      },
      {
        name: localized("تشيز فراولة", "Strawberry Cheesecake"),
        basePrice: 70,
        description: localized("تشيز كيك كريمي مزين بصوص الفراولة الحلو المنعش", "Classic creamy cheesecake topped with sweet glossy strawberry glaze"),
      },
      {
        name: localized("سان سباستيان", "San Sebastian Cheesecake"),
        basePrice: 75,
        featured: true,
        description: localized("تشيز كيك سان سباستيان محمّرة من الأعلى بقلب كريمي غني وناعم", "Basque burnt San Sebastian cheesecake with a caramelized top and creamy center"),
      },
      {
        name: localized("سان سباستيان فسدق", "Pistachio San Sebastian"),
        basePrice: 90,
        featured: true,
        description: localized("سان سباستيان كريمية فاخرة غارقة في صوص كريمة الفستق الغني", "Creamy Basque San Sebastian cheesecake drenched in luscious pistachio cream"),
      },
      {
        name: localized("كيك فنزويلا كراميل", "Venezuela Caramel Cake"),
        basePrice: 75,
        description: localized("كيك فنزويلا هش مشرّب ومغطى بصوص الكراميل الكريمي الغني", "Moist signature Venezuela cake coated in rich, velvety caramel sauce"),
      },
    ],
  },
];

export async function updateCafeDescriptions() {
  const targetUri = (process.env.TARGET_MONGODB_URI || process.env.MONGODB_URI || "").trim();
  if (!targetUri) {
    throw new Error("Missing TARGET_MONGODB_URI (or MONGODB_URI).");
  }

  const tenantSlug = (process.env.TENANT_SLUG || "waleed-eltantawy").trim().toLowerCase();
  await mongoose.connect(targetUri);

  const dbName = mongoose.connection.name;
  const tenant = await Tenant.findOne({ slug: tenantSlug }).lean();
  if (!tenant) {
    await mongoose.disconnect();
    throw new Error(`Tenant "${tenantSlug}" not found in database "${dbName}".`);
  }

  const existingCategories = await Category.find({ tenantId: tenant._id, deletedAt: null }).lean();
  const categoryIdByAr = new Map<string, mongoose.Types.ObjectId>();
  for (const cat of existingCategories) {
    const arName = cat.name?.ar?.trim();
    if (arName) categoryIdByAr.set(arName, cat._id as mongoose.Types.ObjectId);
  }

  let matched = 0;
  let modified = 0;
  const missing: string[] = [];

  for (const category of CAFE_MENU_CATEGORIES) {
    const categoryId = categoryIdByAr.get(category.name.ar.trim());
    for (const item of category.items) {
      const filter: Record<string, unknown> = {
        tenantId: tenant._id,
        "name.ar": item.name.ar,
        deletedAt: null,
      };
      if (categoryId) {
        filter.categoryId = categoryId;
      }

      const result = await Product.updateOne(filter, {
        $set: { description: item.description },
      });

      if (result.matchedCount > 0) {
        matched += result.matchedCount;
        modified += result.modifiedCount;
      } else {
        missing.push(`${category.name.ar} > ${item.name.ar}`);
      }
    }
  }

  await MenuPublication.updateOne(
    { tenantId: tenant._id },
    { $inc: { cacheVersion: 1 } },
  );

  console.log(
    `Updated descriptions in database "${dbName}" (slug: "${tenantSlug}"): ` +
      `matched=${matched}, modified=${modified}, missing=${missing.length}.`,
  );
  if (missing.length > 0) {
    console.log("Not found:", missing.slice(0, 10).join(", "));
  }
  await mongoose.disconnect();
}

export async function updateCafeImages() {
  const targetUri = (process.env.TARGET_MONGODB_URI || process.env.MONGODB_URI || "").trim();
  if (!targetUri) {
    throw new Error("Missing TARGET_MONGODB_URI (or MONGODB_URI).");
  }

  const tenantSlug = (process.env.TENANT_SLUG || "waleed-eltantawy").trim().toLowerCase();
  await mongoose.connect(targetUri);

  const dbName = mongoose.connection.name;
  const tenant = await Tenant.findOne({ slug: tenantSlug }).lean();
  if (!tenant) {
    await mongoose.disconnect();
    throw new Error(`Tenant "${tenantSlug}" not found in database "${dbName}".`);
  }

  const existingCategories = await Category.find({ tenantId: tenant._id, deletedAt: null }).lean();
  const categoryByAr = new Map<string, (typeof existingCategories)[number]>();
  for (const cat of existingCategories) {
    const arName = cat.name?.ar?.trim();
    if (arName) categoryByAr.set(arName, cat);
  }

  const placeholderImageFilter = {
    $or: [{ image: "" }, { image: null }, { image: { $exists: false } }, { image: /^\/products\// }],
  };

  let categoriesUpdated = 0;
  let productsUpdated = 0;

  for (const category of CAFE_MENU_CATEGORIES) {
    const existing = categoryByAr.get(category.name.ar.trim());
    if (!existing) continue;

    const catResult = await Category.updateOne(
      { _id: existing._id, ...placeholderImageFilter },
      { $set: { image: category.image } },
    );
    categoriesUpdated += catResult.modifiedCount;

    const prodResult = await Product.updateMany(
      { tenantId: tenant._id, categoryId: existing._id, deletedAt: null, ...placeholderImageFilter },
      { $set: { image: category.image } },
    );
    productsUpdated += prodResult.modifiedCount;
  }

  await MenuPublication.updateOne(
    { tenantId: tenant._id },
    { $inc: { cacheVersion: 1 } },
  );

  console.log(
    `Updated placeholder images in database "${dbName}" (slug: "${tenantSlug}"): ` +
      `categoriesUpdated=${categoriesUpdated}, productsUpdated=${productsUpdated}.`,
  );
  await mongoose.disconnect();
}

export async function syncCafeMetadata() {
  const targetUri = (process.env.TARGET_MONGODB_URI || process.env.MONGODB_URI || "").trim();
  if (!targetUri) {
    throw new Error("Missing TARGET_MONGODB_URI (or MONGODB_URI).");
  }

  const tenantSlug = (process.env.TENANT_SLUG || "waleed-eltantawy").trim().toLowerCase();
  await mongoose.connect(targetUri);

  const dbName = mongoose.connection.name;
  const tenant = await Tenant.findOne({ slug: tenantSlug }).lean();
  if (!tenant) {
    await mongoose.disconnect();
    throw new Error(`Tenant "${tenantSlug}" not found in database "${dbName}".`);
  }

  const existingCategories = await Category.find({ tenantId: tenant._id, deletedAt: null }).lean();
  const categoryByAr = new Map<string, (typeof existingCategories)[number]>();
  for (const cat of existingCategories) {
    const arName = cat.name?.ar?.trim();
    if (arName) categoryByAr.set(arName, cat);
  }

  let categoriesUpdated = 0;
  let productsUpdated = 0;
  const isPlaceholderImage = (img?: string | null) => !img || !img.trim() || img.trim().startsWith("/products/");

  for (const category of CAFE_MENU_CATEGORIES) {
    const existingCat = categoryByAr.get(category.name.ar.trim());
    if (!existingCat) continue;

    const catSet: Record<string, unknown> = {};
    if (!existingCat.name?.en?.trim() && category.name.en) {
      catSet["name.en"] = category.name.en;
    }
    if (!existingCat.description?.ar?.trim() && category.description.ar) {
      catSet["description.ar"] = category.description.ar;
    }
    if (!existingCat.description?.en?.trim() && category.description.en) {
      catSet["description.en"] = category.description.en;
    }
    if (isPlaceholderImage(existingCat.image) && category.image) {
      catSet.image = category.image;
    }
    if (Object.keys(catSet).length > 0) {
      const res = await Category.updateOne({ _id: existingCat._id }, { $set: catSet });
      categoriesUpdated += res.modifiedCount;
    }

    const existingProds = await Product.find({
      tenantId: tenant._id,
      categoryId: existingCat._id,
      deletedAt: null,
    }).lean();
    const prodByAr = new Map<string, (typeof existingProds)[number]>();
    for (const p of existingProds) {
      const arName = p.name?.ar?.trim();
      if (arName) prodByAr.set(arName, p);
    }

    for (const item of category.items) {
      const existingProd = prodByAr.get(item.name.ar.trim());
      if (!existingProd) continue;

      const prodSet: Record<string, unknown> = {};
      if (!existingProd.name?.en?.trim() && item.name.en) {
        prodSet["name.en"] = item.name.en;
      }
      if (!existingProd.description?.ar?.trim() && item.description.ar) {
        prodSet["description.ar"] = item.description.ar;
      }
      if (!existingProd.description?.en?.trim() && item.description.en) {
        prodSet["description.en"] = item.description.en;
      }
      if (isPlaceholderImage(existingProd.image) && category.image) {
        prodSet.image = category.image;
      }

      if (Object.keys(prodSet).length > 0) {
        const res = await Product.updateOne({ _id: existingProd._id }, { $set: prodSet });
        productsUpdated += res.modifiedCount;
      }
    }
  }

  await MenuPublication.updateOne(
    { tenantId: tenant._id },
    { $inc: { cacheVersion: 1 } },
  );

  console.log(
    `Synced missing EN names, descriptions & placeholder images in "${dbName}" (slug: "${tenantSlug}"): ` +
      `categoriesUpdated=${categoriesUpdated}, productsUpdated=${productsUpdated}.`,
  );
  await mongoose.disconnect();
}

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
      description: item.description,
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
  const syncMeta =
    process.env.SYNC_METADATA_ONLY === "true" ||
    process.argv.includes("--sync-metadata");
  const descriptionsOnly =
    process.env.UPDATE_DESCRIPTIONS_ONLY === "true" ||
    process.argv.includes("--update-descriptions");
  const imagesOnly =
    process.env.UPDATE_IMAGES_ONLY === "true" ||
    process.argv.includes("--update-images");

  const runner = syncMeta
    ? syncCafeMetadata
    : imagesOnly
      ? updateCafeImages
      : descriptionsOnly
        ? updateCafeDescriptions
        : seedCafeMenu;
  runner().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
