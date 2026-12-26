export function buildDefaultBranding(tenantName?: { ar?: string; en?: string } | null) {
  return {
    businessName: {
      ar: tenantName?.ar?.trim() || "حلواني وليد الطنطاوي",
      en: tenantName?.en?.trim() || "Waleed Eltantawy Patisserie",
    },
    slogan: {
      ar: "حليها علينا",
      en: "Leave the sweetness to us",
    },
    logo: "/logo.png",
    coverImage: "",
    primaryColor: "#186462",
    secondaryColor: "#cd914d",
    backgroundColor: "#fbf7ef",
    arabicFont: "Cairo",
    englishFont: "Inter",
    cardStyle: "soft" as const,
    layout: "grid" as const,
    showProductImages: true,
    showSmartBadges: true,
    hero: {
      eyebrow: {
        ar: "حلو كل يوم",
        en: "A sweeter everyday",
      },
      title: {
        ar: "اختار حلو يومك",
        en: "Choose today’s treat",
      },
      description: {
        ar: "حلويات ومخبوزات ومشروبات مختارة لتسعد كل لحظة.",
        en: "Desserts, bakes and drinks selected for every happy moment.",
      },
      logo: "",
    },
    footer: {
      tagline: {
        ar: "حلويات ومخبوزات طازجة يومياً",
        en: "Fresh sweets & pastries crafted daily",
      },
      note: {
        ar: "",
        en: "",
      },
      showLogo: true,
      showShareButton: true,
    },
    landing: {
      showOffers: true,
      showCategories: true,
      showPicks: true,
      showLocations: true,
      showReviews: true,
      picksEyebrow: {
        ar: "الأكثر تميزًا وطلبًا",
        en: "Handpicked favorites",
      },
      picksTitle: {
        ar: "مختاراتنا لك",
        en: "Signature Picks",
      },
      pickProductIds: [] as string[],
      pickCategoryIds: [] as string[],
    },
  };
}
