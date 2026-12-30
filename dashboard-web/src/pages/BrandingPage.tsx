import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LuCheck as Check,
  LuCircleAlert as AlertCircle,
  LuInfo as Info,
  LuLoaderCircle as LoaderCircle,
  LuMoon as Moon,
  LuRotateCcw as RotateCcw,
  LuSearch as Search,
  LuSparkles as Sparkles,
  LuSun as Sun,
  LuX as X,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError, isConflictError } from "../api/errors";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ImageUploadField } from "../components/ImageUploadField";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { canEditSection } from "../permissions";
import type { LocalizedText, ResourceItem, User } from "../types";
import { derivePreviewPalette } from "../utils/themeColors";

type HeroSettings = {
  eyebrow: LocalizedText;
  title: LocalizedText;
  description: LocalizedText;
  logo: string;
};

type FooterSettings = {
  tagline: LocalizedText;
  note: LocalizedText;
  showLogo: boolean;
  showShareButton: boolean;
};

type LandingSettings = {
  showOffers: boolean;
  showCategories: boolean;
  showPicks: boolean;
  showLocations: boolean;
  showReviews: boolean;
  picksEyebrow: LocalizedText;
  picksTitle: LocalizedText;
  pickProductIds: string[];
  pickCategoryIds: string[];
};

type ResetSectionKey = "all" | "navbar" | "hero" | "colors" | "display" | "footer" | "landing";

const RESET_SECTION_META: Record<ResetSectionKey, { title: string; label: string; message: string }> = {
  all: {
    title: "استعادة جميع الإعدادات الافتراضية",
    label: "جميع إعدادات الهوية",
    message:
      "سيتم استرجاع جميع إعدادات الهوية (الشريط العلوي، الترويسة، الألوان، أسلوب العرض، التذييل، وأقسام الصفحة الرئيسية) إلى القيم الافتراضية داخل النموذج للمراجعة، ولن تتغير البيانات المنشورة إلا بعد الضغط على «حفظ التغييرات».",
  },
  navbar: {
    title: "استعادة افتراضي الشريط العلوي",
    label: "الشريط العلوي (Navbar)",
    message:
      "سيتم استرجاع اسم النشاط والشعار التعريفي وشعار الشريط وصورة المشاركة إلى القيم الافتراضية داخل النموذج فقط، ولن تتغير البيانات المنشورة إلا بعد الضغط على «حفظ التغييرات».",
  },
  hero: {
    title: "استعادة افتراضي واجهة الصفحة الرئيسية",
    label: "واجهة الصفحة الرئيسية (Landing Hero)",
    message:
      "سيتم استرجاع شعار الترويسة والنص الصغير والعنوان والوصف إلى القيم الافتراضية داخل النموذج فقط، ولن تتغير البيانات المنشورة إلا بعد الضغط على «حفظ التغييرات».",
  },
  colors: {
    title: "استعادة الألوان الافتراضية",
    label: "الألوان",
    message:
      "سيتم استرجاع اللون الرئيسي واللون المساعد ولون الخلفية إلى الألوان الافتراضية داخل النموذج فقط، ولن تتغير البيانات المنشورة إلا بعد الضغط على «حفظ التغييرات».",
  },
  display: {
    title: "استعادة افتراضي أسلوب العرض",
    label: "أسلوب العرض",
    message:
      "سيتم استرجاع شكل البطاقات والخطوط وإعدادات عرض الصور والشارات التلقائية إلى القيم الافتراضية داخل النموذج فقط، ولن تتغير البيانات المنشورة إلا بعد الضغط على «حفظ التغييرات».",
  },
  footer: {
    title: "استعادة افتراضي تذييل الصفحة",
    label: "تذييل الصفحة (Footer)",
    message:
      "سيتم استرجاع النص التعريفي والملاحظة وإعدادات الشعار وزر المشاركة في التذييل إلى القيم الافتراضية داخل النموذج فقط، ولن تتغير البيانات المنشورة إلا بعد الضغط على «حفظ التغييرات».",
  },
  landing: {
    title: "استعادة افتراضي أقسام الصفحة الرئيسية",
    label: "أقسام الصفحة الرئيسية و«مختاراتنا لك»",
    message:
      "سيتم استرجاع إظهار الأقسام وعنوان «مختاراتنا لك» والعودة للاختيار التلقائي للأقسام والمنتجات داخل النموذج فقط، ولن تتغير البيانات المنشورة إلا بعد الضغط على «حفظ التغييرات».",
  },
};

type Branding = {
  businessName: LocalizedText;
  slogan: LocalizedText;
  logo: string;
  coverImage: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  arabicFont: string;
  englishFont: string;
  cardStyle: "soft" | "rounded" | "minimal";
  layout: "grid" | "list";
  showProductImages: boolean;
  showSmartBadges: boolean;
  hero: HeroSettings;
  footer: FooterSettings;
  landing: LandingSettings;
  updatedAt?: string | null;
};

const defaultHero: HeroSettings = {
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
};

const defaultFooter: FooterSettings = {
  tagline: {
    ar: "حلويات ومخبوزات طازجة يومياً",
    en: "Fresh sweets & pastries crafted daily",
  },
  note: { ar: "", en: "" },
  showLogo: true,
  showShareButton: true,
};

const defaultLanding: LandingSettings = {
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
  pickProductIds: [],
  pickCategoryIds: [],
};

const defaultBranding: Branding = {
  businessName: { ar: "حلواني وليد الطنطاوي", en: "Waleed Eltantawy Patisserie" },
  slogan: { ar: "حليها علينا", en: "Leave the sweetness to us" },
  logo: "/logo.png",
  coverImage: "",
  primaryColor: "#186462",
  secondaryColor: "#cd914d",
  backgroundColor: "#fbf7ef",
  arabicFont: "Cairo",
  englishFont: "Inter",
  cardStyle: "soft",
  layout: "grid",
  showProductImages: true,
  showSmartBadges: true,
  hero: defaultHero,
  footer: defaultFooter,
  landing: defaultLanding,
};

function mergeHeroLocalized(fallback: LocalizedText, incoming?: Partial<LocalizedText> | null): LocalizedText {
  const hasAr = typeof incoming?.ar === "string" && incoming.ar.trim().length > 0;
  const hasEn = typeof incoming?.en === "string" && incoming.en.trim().length > 0;
  if (!hasAr && !hasEn) return { ...fallback };
  return {
    ar: typeof incoming?.ar === "string" ? incoming.ar : fallback.ar,
    en: typeof incoming?.en === "string" ? incoming.en : fallback.en,
  };
}

function mergeBranding(incoming?: Partial<Branding> | null): Branding {
  return {
    ...defaultBranding,
    ...(incoming ?? {}),
    coverImage: typeof incoming?.coverImage === "string" ? incoming.coverImage : defaultBranding.coverImage,
    businessName: { ...defaultBranding.businessName, ...(incoming?.businessName ?? {}) },
    slogan: { ...defaultBranding.slogan, ...(incoming?.slogan ?? {}) },
    hero: {
      eyebrow: mergeHeroLocalized(defaultHero.eyebrow, incoming?.hero?.eyebrow),
      title: mergeHeroLocalized(defaultHero.title, incoming?.hero?.title),
      description: mergeHeroLocalized(defaultHero.description, incoming?.hero?.description),
      logo: typeof incoming?.hero?.logo === "string" ? incoming.hero.logo : defaultHero.logo,
    },
    footer: {
      ...defaultFooter,
      ...(incoming?.footer ?? {}),
      tagline: { ...defaultFooter.tagline, ...(incoming?.footer?.tagline ?? {}) },
      note: { ...defaultFooter.note, ...(incoming?.footer?.note ?? {}) },
    },
    landing: {
      ...defaultLanding,
      ...(incoming?.landing ?? {}),
      picksEyebrow: mergeHeroLocalized(defaultLanding.picksEyebrow, incoming?.landing?.picksEyebrow),
      picksTitle: mergeHeroLocalized(defaultLanding.picksTitle, incoming?.landing?.picksTitle),
      pickProductIds: Array.isArray(incoming?.landing?.pickProductIds)
        ? incoming.landing.pickProductIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        : [],
      pickCategoryIds: Array.isArray(incoming?.landing?.pickCategoryIds)
        ? incoming.landing.pickCategoryIds
            .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
            .slice(0, 6)
        : [],
    },
  };
}

export function BrandingPage({ user }: { user?: User }) {
  const queryClient = useQueryClient();
  const canEdit = user ? canEditSection(user, "branding") : true;
  const query = useQuery<Branding>({ queryKey: ["branding"], queryFn: () => apiRequest("/dashboard/branding") });
  const productsQuery = useQuery<ResourceItem[]>({
    queryKey: ["products"],
    queryFn: () => apiRequest("/dashboard/products"),
  });
  const categoriesQuery = useQuery<ResourceItem[]>({
    queryKey: ["categories"],
    queryFn: () => apiRequest("/dashboard/categories"),
  });
  const [branding, setBranding] = useState<Branding>(defaultBranding);
  const [picksSearch, setPicksSearch] = useState("");
  const [categoryPicksSearch, setCategoryPicksSearch] = useState("");
  const [logoUploading, setLogoUploading] = useState(false);
  const [heroLogoUploading, setHeroLogoUploading] = useState(false);
  const [coverImageUploading, setCoverImageUploading] = useState(false);
  const [uploadResetKey, setUploadResetKey] = useState(0);
  const [validationError, setValidationError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [resetTarget, setResetTarget] = useState<ResetSectionKey | null>(null);
  const [restoringDefaults, setRestoringDefaults] = useState(false);
  const [previewMode, setPreviewMode] = useState<"auto" | "light" | "dark">("auto");
  const [previewPage, setPreviewPage] = useState<"landing" | "menu">("landing");
  const [dashboardIsDark, setDashboardIsDark] = useState(
    () => typeof document !== "undefined" && document.documentElement.dataset.theme === "dark",
  );

  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
    const syncTheme = () => setDashboardIsDark(document.documentElement.dataset.theme === "dark");
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  const previewDark = previewMode === "dark" || (previewMode === "auto" && dashboardIsDark);
  const previewPalette = useMemo(
    () =>
      derivePreviewPalette({
        primaryColor: branding.primaryColor,
        secondaryColor: branding.secondaryColor,
        backgroundColor: branding.backgroundColor,
      }),
    [branding.primaryColor, branding.secondaryColor, branding.backgroundColor],
  );

  const save = useMutation({
    mutationFn: (body: Branding) => {
      const { updatedAt, ...payload } = body;
      return apiRequest<Branding>("/dashboard/branding", {
        method: "PATCH",
        body: JSON.stringify({
          ...payload,
          ...(updatedAt ? { expectedUpdatedAt: updatedAt } : {}),
        }),
      });
    },
    onSuccess: (saved) => {
      const merged = mergeBranding(saved);
      setBranding(merged);
      setUploadResetKey((k) => k + 1);
      queryClient.setQueryData(["branding"], merged);
      toast.success("تم حفظ إعدادات الهوية بنجاح");
    },
    onError: (err) => {
      if (isConflictError(err)) {
        queryClient.invalidateQueries({ queryKey: ["branding"] });
      }
      toast.error(friendlyError(err, "تعذر حفظ إعدادات الهوية. يرجى المحاولة مرة أخرى."));
    },
  });

  useEffect(() => {
    if (query.data) setBranding(mergeBranding(query.data));
  }, [query.data]);

  const allProducts = productsQuery.data ?? [];
  const productsById = useMemo(() => new Map(allProducts.map((p) => [p._id, p])), [allProducts]);
  const filteredPickProducts = useMemo(() => {
    const q = picksSearch.trim().toLowerCase();
    return allProducts.filter((p) => {
      if (!q) return true;
      return (p.name?.ar || "").toLowerCase().includes(q) || (p.name?.en || "").toLowerCase().includes(q);
    });
  }, [allProducts, picksSearch]);
  const allTopCategories = useMemo(
    () => (categoriesQuery.data ?? []).filter((c) => !c.parentId),
    [categoriesQuery.data],
  );
  const categoriesById = useMemo(
    () => new Map(allTopCategories.map((c) => [c._id, c])),
    [allTopCategories],
  );
  const filteredPickCategories = useMemo(() => {
    const q = categoryPicksSearch.trim().toLowerCase();
    return allTopCategories.filter((c) => {
      if (!q) return true;
      return (c.name?.ar || "").toLowerCase().includes(q) || (c.name?.en || "").toLowerCase().includes(q);
    });
  }, [allTopCategories, categoryPicksSearch]);

  if (query.isLoading) {
    return (
      <>
        <PageTitle eyebrow="مظهر علامتك" title="الهوية والتصميم" />
        <Skeleton variant="branding" />
      </>
    );
  }
  if (query.isError) {
    return (
      <>
        <PageTitle eyebrow="مظهر علامتك" title="الهوية والتصميم" />
        <div className="page-error"><b>تعذر تحميل إعدادات الهوية</b><button className="secondary" onClick={() => query.refetch()}>إعادة المحاولة</button></div>
      </>
    );
  }

  const update = <K extends keyof Branding>(key: K, value: Branding[K]) => {
    save.reset();
    setValidationError("");
    setBranding((current) => ({ ...current, [key]: value }));
  };
  const updateText = (key: "businessName" | "slogan", language: keyof LocalizedText, value: string) => {
    save.reset();
    setValidationError("");
    setFieldErrors((cur) => {
      const k = `${key}_${language}`;
      if (!cur[k]) return cur;
      const next = { ...cur };
      delete next[k];
      return next;
    });
    setBranding((current) => ({ ...current, [key]: { ...current[key], [language]: value } }));
  };
  const updateHeroText = (key: "eyebrow" | "title" | "description", language: keyof LocalizedText, value: string) => {
    save.reset();
    setValidationError("");
    setBranding((current) => ({
      ...current,
      hero: {
        ...current.hero,
        [key]: { ...current.hero[key], [language]: value },
      },
    }));
  };
  const updateHeroLogo = (url: string) => {
    save.reset();
    setValidationError("");
    setBranding((current) => ({
      ...current,
      hero: { ...current.hero, logo: url },
    }));
  };
  const updateFooterText = (key: "tagline" | "note", language: keyof LocalizedText, value: string) => {
    save.reset();
    setValidationError("");
    setBranding((current) => ({
      ...current,
      footer: {
        ...current.footer,
        [key]: { ...current.footer[key], [language]: value },
      },
    }));
  };
  const updateFooterFlag = (key: "showLogo" | "showShareButton", value: boolean) => {
    save.reset();
    setValidationError("");
    setBranding((current) => ({
      ...current,
      footer: { ...current.footer, [key]: value },
    }));
  };
  const updateLandingFlag = (
    key: "showOffers" | "showCategories" | "showPicks" | "showLocations" | "showReviews",
    value: boolean,
  ) => {
    save.reset();
    setValidationError("");
    setBranding((current) => ({
      ...current,
      landing: { ...current.landing, [key]: value },
    }));
  };
  const updateLandingText = (key: "picksEyebrow" | "picksTitle", language: keyof LocalizedText, value: string) => {
    save.reset();
    setValidationError("");
    setBranding((current) => ({
      ...current,
      landing: {
        ...current.landing,
        [key]: { ...current.landing[key], [language]: value },
      },
    }));
  };
  const togglePickProduct = (productId: string) => {
    save.reset();
    setValidationError("");
    setBranding((current) => {
      const exists = current.landing.pickProductIds.includes(productId);
      if (exists) {
        return {
          ...current,
          landing: {
            ...current.landing,
            pickProductIds: current.landing.pickProductIds.filter((id) => id !== productId),
          },
        };
      }
      if (current.landing.pickProductIds.length >= 12) {
        toast.info("الحد الأقصى للمنتجات المختارة هو 12 منتجًا.");
        return current;
      }
      return {
        ...current,
        landing: {
          ...current.landing,
          pickProductIds: [...current.landing.pickProductIds, productId],
        },
      };
    });
  };
  const togglePickCategory = (categoryId: string) => {
    save.reset();
    setValidationError("");
    setBranding((current) => {
      const exists = current.landing.pickCategoryIds.includes(categoryId);
      if (exists) {
        return {
          ...current,
          landing: {
            ...current.landing,
            pickCategoryIds: current.landing.pickCategoryIds.filter((id) => id !== categoryId),
          },
        };
      }
      if (current.landing.pickCategoryIds.length >= 6) {
        toast.info("الحد الأقصى للأقسام المعروضة في الصفحة الرئيسية هو 6 أقسام.");
        return current;
      }
      return {
        ...current,
        landing: {
          ...current.landing,
          pickCategoryIds: [...current.landing.pickCategoryIds, categoryId],
        },
      };
    });
  };
  const handleRestoreDefaults = async () => {
    const target = resetTarget;
    if (!target) return;
    setRestoringDefaults(true);
    setValidationError("");
    save.reset();
    let defaults: Branding;
    try {
      const rawDefaults = await apiRequest<Partial<Branding>>("/dashboard/branding/defaults");
      defaults = mergeBranding(rawDefaults);
    } catch {
      defaults = mergeBranding(defaultBranding);
    }
    try {
      setBranding((current) => {
        if (target === "all") {
          return { ...defaults, updatedAt: current.updatedAt };
        }
        if (target === "navbar") {
          return {
            ...current,
            businessName: defaults.businessName,
            slogan: defaults.slogan,
            logo: defaults.logo,
            coverImage: defaults.coverImage,
          };
        }
        if (target === "hero") {
          return { ...current, hero: defaults.hero };
        }
        if (target === "colors") {
          return {
            ...current,
            primaryColor: defaults.primaryColor,
            secondaryColor: defaults.secondaryColor,
            backgroundColor: defaults.backgroundColor,
          };
        }
        if (target === "display") {
          return {
            ...current,
            cardStyle: defaults.cardStyle,
            arabicFont: defaults.arabicFont,
            englishFont: defaults.englishFont,
            showProductImages: defaults.showProductImages,
            showSmartBadges: defaults.showSmartBadges,
          };
        }
        if (target === "footer") {
          return { ...current, footer: defaults.footer };
        }
        return { ...current, landing: defaults.landing };
      });
      if (target === "all" || target === "navbar") {
        setFieldErrors({});
      }
      toast.info(
        target === "all"
          ? "تم استرجاع جميع البيانات الافتراضية في النموذج. راجع المعاينة ثم اضغط حفظ التغييرات لتطبيقها."
          : `تم استرجاع الإعدادات الافتراضية لقسم «${RESET_SECTION_META[target].label}». اضغط حفظ التغييرات لتطبيقها.`,
      );
    } finally {
      setRestoringDefaults(false);
      setResetTarget(null);
    }
  };

  const renderSectionHead = (title: string, section: Exclude<ResetSectionKey, "all">) => (
    <div className="identity-section-head">
      <h3>{title}</h3>
      {canEdit && (
        <button
          type="button"
          className="identity-section-reset"
          disabled={restoringDefaults || save.isPending}
          onClick={() => setResetTarget(section)}
          title={`استعادة الإعدادات الافتراضية لقسم ${title}`}
        >
          <RotateCcw aria-hidden="true" />
          <span>استعادة الافتراضي</span>
        </button>
      )}
    </div>
  );

  const isAnyLogoUploading = logoUploading || heroLogoUploading || coverImageUploading;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit || isAnyLogoUploading) return;
    setValidationError("");
    const nextErrors: Record<string, string> = {};
    if (!branding.businessName.ar.trim()) nextErrors.businessName_ar = "يرجى إدخال اسم النشاط بالعربية.";
    if (!branding.businessName.en.trim()) nextErrors.businessName_en = "يرجى إدخال اسم النشاط بالإنجليزية.";
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      const firstKey = Object.keys(nextErrors)[0];
      setValidationError(nextErrors[firstKey]);
      const el = event.currentTarget.querySelector<HTMLElement>(`[data-field="${firstKey}"]`);
      el?.focus();
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setFieldErrors({});
    save.mutate(branding);
  };
  const previewFont = branding.arabicFont || "Cairo";
  const previewHeroLogo = branding.hero.logo?.trim() || branding.logo || "/logo.png";
  const formError = validationError || (save.isError ? friendlyError(save.error, "تعذر حفظ إعدادات الهوية. يرجى المحاولة مرة أخرى.") : "");

  return <>
    <PageTitle
      eyebrow="مظهر علامتك"
      title="الهوية والتصميم"
      action={
        canEdit ? (
          <button
            type="button"
            className="secondary"
            disabled={restoringDefaults || save.isPending}
            onClick={() => setResetTarget("all")}
          >
            <RotateCcw aria-hidden="true" />
            استعادة الكل للافتراضي
          </button>
        ) : undefined
      }
    />
    <div className="editor identity-editor">
      <form onSubmit={submit} noValidate>
        <fieldset disabled={!canEdit || save.isPending} className="identity-fieldset">
          {renderSectionHead("الشريط العلوي (Navbar)", "navbar")}
          <div className="two">
            <label>اسم النشاط بالعربية (عنوان الشريط)<input data-field="businessName_ar" aria-invalid={Boolean(fieldErrors.businessName_ar)} value={branding.businessName.ar} onChange={(event) => updateText("businessName", "ar", event.target.value)} required />{fieldErrors.businessName_ar && <small className="field-error">{fieldErrors.businessName_ar}</small>}</label>
            <label>English business name (Nav title)<input data-field="businessName_en" aria-invalid={Boolean(fieldErrors.businessName_en)} dir="ltr" value={branding.businessName.en} onChange={(event) => updateText("businessName", "en", event.target.value)} required />{fieldErrors.businessName_en && <small className="field-error">{fieldErrors.businessName_en}</small>}</label>
          </div>
          <div className="two">
            <label>الشعار التعريفي بالعربية (أسفل الاسم)<input value={branding.slogan.ar} onChange={(event) => updateText("slogan", "ar", event.target.value)} /></label>
            <label>English slogan (Nav subtitle)<input dir="ltr" value={branding.slogan.en} onChange={(event) => updateText("slogan", "en", event.target.value)} /></label>
          </div>
          <ImageUploadField
            label="شعار الشريط العلوي (Navbar Logo)"
            folder="branding"
            value={branding.logo}
            onChange={(url) => update("logo", url || "/logo.png")}
            onUploadingChange={setLogoUploading}
            allowRemove={false}
            previewShape="circle"
            resetSignal={uploadResetKey}
            hint="يظهر في الشريط العلوي وأيقونة المتصفح والتذييل (PNG أو WebP أو JPG، بحد أقصى 8 ميجابايت)"
          />
          <ImageUploadField
            label="صورة مشاركة المنيو (واتساب وماسنجر وإنستجرام)"
            folder="branding"
            value={branding.coverImage}
            onChange={(url) => update("coverImage", url)}
            onUploadingChange={setCoverImageUploading}
            allowRemove={true}
            previewShape="wide"
            resetSignal={uploadResetKey}
            hint="تظهر في بطاقة المعاينة عند مشاركة رابط المنيو (يُفضل أبعاد 1200×630، وعند مشاركة منتج محدد تظهر صورة المنتج تلقائيًا)"
          />

          {renderSectionHead("واجهة الصفحة الرئيسية (Landing Hero)", "hero")}
          <div className="identity-footer-note">
            <Info aria-hidden="true" />
            <span>تظهر هذه الترويسة في الصفحة الرئيسية (/) مع زر تصفح المنيو، بينما تنطبق الشعارات والألوان والبطاقات والتذييل على الصفحة الرئيسية وصفحة المنيو (/menu) معًا.</span>
          </div>
          <ImageUploadField
            label="شعار الترويسة الرئيسية (اختياري)"
            folder="branding"
            value={branding.hero.logo}
            onChange={updateHeroLogo}
            onUploadingChange={setHeroLogoUploading}
            allowRemove={true}
            previewShape="circle"
            resetSignal={uploadResetKey}
            hint="اتركه فارغًا لاستخدام نفس شعار الشريط العلوي تلقائيًا (PNG أو WebP أو JPG، بحد أقصى 8 ميجابايت)"
          />
          <div className="two">
            <label>
              النص الصغير أعلى العنوان (عربي)
              <input
                value={branding.hero.eyebrow.ar}
                onChange={(event) => updateHeroText("eyebrow", "ar", event.target.value)}
                maxLength={120}
                placeholder="حلو كل يوم"
              />
            </label>
            <label>
              Small eyebrow text (English)
              <input
                dir="ltr"
                value={branding.hero.eyebrow.en}
                onChange={(event) => updateHeroText("eyebrow", "en", event.target.value)}
                maxLength={120}
                placeholder="A sweeter everyday"
              />
            </label>
          </div>
          <div className="two">
            <label>
              عنوان الترويسة الرئيسي (عربي)
              <input
                value={branding.hero.title.ar}
                onChange={(event) => updateHeroText("title", "ar", event.target.value)}
                maxLength={180}
                placeholder="اختار حلو يومك"
              />
            </label>
            <label>
              Header title (English)
              <input
                dir="ltr"
                value={branding.hero.title.en}
                onChange={(event) => updateHeroText("title", "en", event.target.value)}
                maxLength={180}
                placeholder="Choose today’s treat"
              />
            </label>
          </div>
          <div className="two">
            <label>
              وصف الترويسة (عربي)
              <textarea
                rows={2}
                value={branding.hero.description.ar}
                onChange={(event) => updateHeroText("description", "ar", event.target.value)}
                maxLength={320}
                placeholder="حلويات ومخبوزات ومشروبات مختارة لتسعد كل لحظة."
              />
            </label>
            <label>
              Header description (English)
              <textarea
                dir="ltr"
                rows={2}
                value={branding.hero.description.en}
                onChange={(event) => updateHeroText("description", "en", event.target.value)}
                maxLength={320}
                placeholder="Desserts, bakes and drinks selected for every happy moment."
              />
            </label>
          </div>

          {renderSectionHead("الألوان", "colors")}
          <div className="three color-fields">
            <label>اللون الرئيسي<input type="color" value={branding.primaryColor} onChange={(event) => update("primaryColor", event.target.value)} /><small>{branding.primaryColor}</small></label>
            <label>اللون المساعد<input type="color" value={branding.secondaryColor} onChange={(event) => update("secondaryColor", event.target.value)} /><small>{branding.secondaryColor}</small></label>
            <label>لون الخلفية<input type="color" value={branding.backgroundColor} onChange={(event) => update("backgroundColor", event.target.value)} /><small>{branding.backgroundColor}</small></label>
          </div>

          {renderSectionHead("أسلوب العرض", "display")}
          <label>شكل البطاقات<select value={branding.cardStyle} onChange={(event) => update("cardStyle", event.target.value as Branding["cardStyle"])}><option value="soft">ناعم</option><option value="rounded">دائري</option><option value="minimal">بسيط</option></select></label>
          <div className="two">
            <label>الخط العربي<select value={branding.arabicFont} onChange={(event) => update("arabicFont", event.target.value)}><option value="Cairo">Cairo</option><option value="Tahoma">Tahoma</option><option value="Arial">Arial</option></select></label>
            <label>English font<select value={branding.englishFont} onChange={(event) => update("englishFont", event.target.value)}><option value="Plus Jakarta Sans">Plus Jakarta Sans</option><option value="Fraunces">Fraunces</option><option value="Inter">Inter</option><option value="Arial">Arial</option><option value="Georgia">Georgia</option></select></label>
          </div>
          <label className="check-field identity-check"><input type="checkbox" checked={branding.showProductImages} onChange={(event) => update("showProductImages", event.target.checked)} /> عرض صور المنتجات</label>
          <label className="check-field identity-check">
            <input
              type="checkbox"
              checked={branding.showSmartBadges}
              onChange={(event) => update("showSmartBadges", event.target.checked)}
            />
            إظهار الشارات التلقائية للمنتجات (جديد · الأكثر طلبًا · الأكثر مشاهدة)
          </label>
          <small className="settings-readonly-note" style={{ marginTop: "-6px", display: "block", fontSize: "12px", lineHeight: 1.6 }}>
            تُحسب هذه الشارات تلقائيًا من الطلبات والمشاهدات الحقيقية وتاريخ الإضافة. يمكنك إلغاء تفعيلها لإخفائها ومنح جميع المنتجات فرصة بيع متساوية.
          </small>

          {renderSectionHead("إعدادات تذييل الصفحة (Footer)", "footer")}
          <div className="identity-footer-note">
            <Info aria-hidden="true" />
            <span>لإدارة روابط التواصل الاجتماعي (فيسبوك، إنستجرام، تيك توك، واتساب) استخدم قسم «واتساب والسوشيال».</span>
          </div>
          <div className="two">
            <label>
              النص التعريفي في التذييل (عربي)
              <input
                value={branding.footer.tagline.ar}
                onChange={(event) => updateFooterText("tagline", "ar", event.target.value)}
                maxLength={220}
                placeholder="حلويات ومخبوزات طازجة يومياً"
              />
            </label>
            <label>
              Footer tagline (English)
              <input
                dir="ltr"
                value={branding.footer.tagline.en}
                onChange={(event) => updateFooterText("tagline", "en", event.target.value)}
                maxLength={220}
                placeholder="Fresh sweets & pastries crafted daily"
              />
            </label>
          </div>
          <div className="two">
            <label>
              ملاحظة أو سطر إضافي (عربي)
              <input
                value={branding.footer.note.ar}
                onChange={(event) => updateFooterText("note", "ar", event.target.value)}
                maxLength={220}
                placeholder="مثال: الأسعار شاملة الضريبة · الطلبات يومياً"
              />
            </label>
            <label>
              Extra footer note (English)
              <input
                dir="ltr"
                value={branding.footer.note.en}
                onChange={(event) => updateFooterText("note", "en", event.target.value)}
                maxLength={220}
                placeholder="Optional note or copyright"
              />
            </label>
          </div>
          <div className="identity-footer-checks">
            <label className="check-field identity-check">
              <input
                type="checkbox"
                checked={branding.footer.showLogo}
                onChange={(event) => updateFooterFlag("showLogo", event.target.checked)}
              />
              عرض الشعار في التذييل
            </label>
            <label className="check-field identity-check">
              <input
                type="checkbox"
                checked={branding.footer.showShareButton}
                onChange={(event) => updateFooterFlag("showShareButton", event.target.checked)}
              />
              عرض زر المشاركة في التذييل
            </label>
          </div>

          {renderSectionHead("أقسام الصفحة الرئيسية و«مختاراتنا لك»", "landing")}
          <div className="identity-footer-note">
            <Info aria-hidden="true" />
            <span>تحكّم في إظهار أو إخفاء كل قسم في الصفحة الرئيسية للمنيو، وعدّل عنوان قسم «مختاراتنا لك» واختر منتجاته يدويًا (أو اتركه فارغًا للاختيار التلقائي).</span>
          </div>
          <div className="identity-footer-checks">
            <label className="check-field identity-check">
              <input
                type="checkbox"
                checked={branding.landing.showOffers}
                onChange={(event) => updateLandingFlag("showOffers", event.target.checked)}
              />
              إظهار شريط العروض
            </label>
            <label className="check-field identity-check">
              <input
                type="checkbox"
                checked={branding.landing.showCategories}
                onChange={(event) => updateLandingFlag("showCategories", event.target.checked)}
              />
              إظهار شبكة الأقسام
            </label>
            <label className="check-field identity-check">
              <input
                type="checkbox"
                checked={branding.landing.showPicks}
                onChange={(event) => updateLandingFlag("showPicks", event.target.checked)}
              />
              إظهار قسم «مختاراتنا لك»
            </label>
            <label className="check-field identity-check">
              <input
                type="checkbox"
                checked={branding.landing.showLocations}
                onChange={(event) => updateLandingFlag("showLocations", event.target.checked)}
              />
              إظهار الفروع والعناوين
            </label>
            <label className="check-field identity-check">
              <input
                type="checkbox"
                checked={branding.landing.showReviews}
                onChange={(event) => updateLandingFlag("showReviews", event.target.checked)}
              />
              إظهار آراء وتقييمات العملاء
            </label>
          </div>

          {branding.landing.showCategories && (
            <div className="picks-selector">
              <div className="picks-selector-head">
                <strong>
                  الأقسام المعروضة في الصفحة الرئيسية ({branding.landing.pickCategoryIds.length}/6)
                </strong>
                {branding.landing.pickCategoryIds.length > 0 && (
                  <button
                    type="button"
                    className="secondary small-button"
                    onClick={() =>
                      setBranding((current) => ({
                        ...current,
                        landing: { ...current.landing, pickCategoryIds: [] },
                      }))
                    }
                  >
                    العودة للاختيار التلقائي
                  </button>
                )}
              </div>

              {branding.landing.pickCategoryIds.length > 0 && (
                <div className="picks-selected-chips">
                  {branding.landing.pickCategoryIds.map((id) => {
                    const cat = categoriesById.get(id);
                    if (!cat) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        className="tag-pill tone-emerald picks-chip-btn"
                        onClick={() => togglePickCategory(id)}
                        title="إزالة من أقسام الصفحة الرئيسية"
                      >
                        <span>{cat.name?.ar || cat.name?.en}</span>
                        <X aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="resource-search picks-search">
                <Search aria-hidden="true" />
                <input
                  value={categoryPicksSearch}
                  onChange={(e) => setCategoryPicksSearch(e.target.value)}
                  placeholder="ابحث لاختيار حتى 6 أقسام تظهر في الصفحة الرئيسية…"
                />
              </div>

              <div className="picks-product-list">
                {filteredPickCategories.map((cat) => {
                  const selected = branding.landing.pickCategoryIds.includes(cat._id);
                  return (
                    <button
                      key={cat._id}
                      type="button"
                      className={`picks-product-item${selected ? " is-selected" : ""}`}
                      aria-pressed={selected}
                      onClick={() => togglePickCategory(cat._id)}
                    >
                      <span className="picks-product-check" aria-hidden="true">
                        {selected && <Check />}
                      </span>
                      <span className="picks-product-copy">
                        <b>{cat.name?.ar || cat.name?.en}</b>
                        {cat.name?.en && <small dir="ltr">{cat.name.en}</small>}
                      </span>
                    </button>
                  );
                })}
                {filteredPickCategories.length === 0 && (
                  <small className="picks-empty-note">لا توجد أقسام مطابقة للبحث.</small>
                )}
              </div>
            </div>
          )}

          {branding.landing.showPicks && (
            <>
              <div className="two">
                <label>
                  عنوان قسم المختارات بالعربية
                  <input
                    value={branding.landing.picksTitle.ar}
                    onChange={(event) => updateLandingText("picksTitle", "ar", event.target.value)}
                    maxLength={160}
                    placeholder="مختاراتنا لك"
                  />
                </label>
                <label>
                  Signature section title (English)
                  <input
                    dir="ltr"
                    value={branding.landing.picksTitle.en}
                    onChange={(event) => updateLandingText("picksTitle", "en", event.target.value)}
                    maxLength={160}
                    placeholder="Signature Picks"
                  />
                </label>
              </div>
              <div className="two">
                <label>
                  العنوان الفرعي للمختارات بالعربية
                  <input
                    value={branding.landing.picksEyebrow.ar}
                    onChange={(event) => updateLandingText("picksEyebrow", "ar", event.target.value)}
                    maxLength={120}
                    placeholder="الأكثر تميزًا وطلبًا"
                  />
                </label>
                <label>
                  Signature eyebrow (English)
                  <input
                    dir="ltr"
                    value={branding.landing.picksEyebrow.en}
                    onChange={(event) => updateLandingText("picksEyebrow", "en", event.target.value)}
                    maxLength={120}
                    placeholder="Handpicked favorites"
                  />
                </label>
              </div>

              <div className="picks-selector">
                <div className="picks-selector-head">
                  <strong>
                    المنتجات المعروضة في «{branding.landing.picksTitle.ar || "مختاراتنا لك"}» ({branding.landing.pickProductIds.length}/12)
                  </strong>
                  {branding.landing.pickProductIds.length > 0 && (
                    <button
                      type="button"
                      className="secondary small-button"
                      onClick={() =>
                        setBranding((current) => ({
                          ...current,
                          landing: { ...current.landing, pickProductIds: [] },
                        }))
                      }
                    >
                      العودة للاختيار التلقائي
                    </button>
                  )}
                </div>

                {branding.landing.pickProductIds.length > 0 && (
                  <div className="picks-selected-chips">
                    {branding.landing.pickProductIds.map((id) => {
                      const prod = productsById.get(id);
                      if (!prod) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          className="tag-pill tone-emerald picks-chip-btn"
                          onClick={() => togglePickProduct(id)}
                          title="إزالة من المختارات"
                        >
                          <span>{prod.name?.ar || prod.name?.en}</span>
                          <X aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="resource-search picks-search">
                  <Search aria-hidden="true" />
                  <input
                    value={picksSearch}
                    onChange={(e) => setPicksSearch(e.target.value)}
                    placeholder="ابحث لاختيار منتجات تظهر في المختارات…"
                  />
                </div>

                <div className="picks-product-list">
                  {filteredPickProducts.slice(0, 30).map((prod) => {
                    const selected = branding.landing.pickProductIds.includes(prod._id);
                    return (
                      <button
                        key={prod._id}
                        type="button"
                        className={`picks-product-item${selected ? " is-selected" : ""}`}
                        aria-pressed={selected}
                        onClick={() => togglePickProduct(prod._id)}
                      >
                        <span className="picks-product-check" aria-hidden="true">
                          {selected && <Check />}
                        </span>
                        <span className="picks-product-copy">
                          <b>{prod.name?.ar || prod.name?.en}</b>
                          {prod.name?.en && <small dir="ltr">{prod.name.en}</small>}
                        </span>
                        <em>{prod.basePrice ?? 0} ج.م</em>
                      </button>
                    );
                  })}
                  {filteredPickProducts.length === 0 && (
                    <small className="picks-empty-note">لا توجد منتجات مطابقة للبحث.</small>
                  )}
                </div>
              </div>
            </>
          )}
        </fieldset>

        {formError && (
          <div className="status-message error" role="alert">
            <AlertCircle aria-hidden="true" />
            <span>{formError}</span>
            {save.isError && isConflictError(save.error) && (
              <button
                type="button"
                className="secondary small-button"
                style={{ marginInlineStart: "auto" }}
                onClick={async () => {
                  save.reset();
                  const fresh = await query.refetch();
                  if (fresh.data) {
                    setBranding(mergeBranding(fresh.data));
                    toast.info("تم تحميل أحدث نسخة من إعدادات الهوية.");
                  }
                }}
              >
                تحميل أحدث نسخة
              </button>
            )}
          </div>
        )}

        {canEdit ? (
          <div className="identity-actions-row">
            <button className="primary identity-save" disabled={save.isPending || isAnyLogoUploading}>
              {save.isPending ? <><LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ الحفظ…</> : isAnyLogoUploading ? <><LoaderCircle className="spin-icon" aria-hidden="true" /> بانتظار اكتمال رفع الشعار…</> : "حفظ التغييرات"}
            </button>
          </div>
        ) : (
          <small className="settings-readonly-note">لديك صلاحية عرض فقط لهذا القسم ولا يمكنك حفظ تعديلات.</small>
        )}
      </form>

      <div className="preview">
        <div className="preview-head">
          <span>معاينة حية</span>
          <div className="preview-switches-row">
            <div className="preview-mode-switch" role="group" aria-label="الصفحة المعروضة في المعاينة">
              <button
                type="button"
                className={previewPage === "landing" ? "active" : ""}
                aria-pressed={previewPage === "landing"}
                onClick={() => setPreviewPage("landing")}
              >
                الرئيسية
              </button>
              <button
                type="button"
                className={previewPage === "menu" ? "active" : ""}
                aria-pressed={previewPage === "menu"}
                onClick={() => setPreviewPage("menu")}
              >
                المنيو
              </button>
            </div>
            <div className="preview-mode-switch" role="group" aria-label="وضع المعاينة">
              <button
                type="button"
                className={!previewDark ? "active" : ""}
                aria-pressed={!previewDark}
                onClick={() => setPreviewMode("light")}
              >
                <Sun aria-hidden="true" /> فاتح
              </button>
              <button
                type="button"
                className={previewDark ? "active" : ""}
                aria-pressed={previewDark}
                onClick={() => setPreviewMode("dark")}
              >
                <Moon aria-hidden="true" /> داكن
              </button>
            </div>
          </div>
        </div>
        <div
          className={`identity-preview card-${branding.cardStyle}${previewDark ? " preview-dark" : ""}`}
          style={{
            background: previewDark ? previewPalette.darkPage : previewPalette.lightPage,
            fontFamily: previewFont,
            ["--pv-surface" as string]: previewDark ? previewPalette.darkSurface : "#ffffff",
            ["--pv-surface-soft" as string]: previewDark ? previewPalette.darkSurfaceSoft : "#ffffff",
            ["--pv-border" as string]: previewDark ? previewPalette.darkBorder : previewPalette.lightBorder,
            ["--pv-text" as string]: previewDark ? "#f3f5ef" : previewPalette.lightText,
            ["--pv-muted" as string]: previewDark ? previewPalette.darkMuted : previewPalette.lightMuted,
          }}
        >
          <div
            className="identity-nav-preview"
            style={{
              background: previewDark ? previewPalette.darkSurface : "#ffffff",
              color: previewDark ? "#f3f5ef" : previewPalette.lightText,
              border: `1px solid ${previewDark ? previewPalette.darkBorder : previewPalette.lightBorder}`,
            }}
          >
            <img src={branding.logo || "/logo.png"} alt="" />
            <div>
              <strong>{branding.businessName.ar || "اسم النشاط"}</strong>
              {branding.slogan.ar && (
                <small style={{ color: previewDark ? previewPalette.darkMuted : previewPalette.lightMuted }}>
                  {branding.slogan.ar}
                </small>
              )}
            </div>
            <span
              className="identity-nav-preview-pill"
              style={{
                background: previewDark ? previewPalette.gold : previewPalette.brand,
                color: previewDark ? previewPalette.goldOn : previewPalette.brandOn,
              }}
            >
              {previewPage === "landing" ? "الرئيسية" : "المنيو"}
            </span>
          </div>
          {previewPage === "landing" ? (
            <div
              className="identity-hero-preview"
              style={{
                background: `linear-gradient(128deg, ${previewPalette.brandDarker} 0%, ${previewPalette.brandDeep} 42%, ${previewPalette.brand} 100%)`,
              }}
            >
              <div className="identity-hero-preview-copy">
                <span style={{ color: previewPalette.goldLighter }}>{branding.hero.eyebrow.ar || "حلو كل يوم"}</span>
                <h4>{branding.hero.title.ar || "اختار حلو يومك"}</h4>
                <p>{branding.hero.description.ar || "حلويات ومخبوزات ومشروبات مختارة لتسعد كل لحظة."}</p>
                <b
                  className="identity-hero-preview-cta"
                  style={{ background: previewPalette.gold, color: previewPalette.goldOn }}
                >
                  تصفح المنيو
                </b>
              </div>
              <img src={previewHeroLogo} alt="" />
            </div>
          ) : (
            <div className="identity-menu-preview-bar">
              <span className="identity-menu-preview-search">ابحث في كل المنتجات…</span>
              <span
                className="identity-menu-preview-filter"
                style={{
                  borderColor: previewDark ? previewPalette.goldLight : previewPalette.brand,
                  color: previewDark ? previewPalette.goldLight : previewPalette.brand,
                }}
              >
                تصفية
              </span>
            </div>
          )}
          <article>
            {branding.showProductImages && (
              <div
                style={{
                  background: `linear-gradient(135deg, ${previewPalette.goldLight}, ${previewPalette.gold})`,
                  color: previewPalette.goldOn,
                }}
              >
                <Sparkles aria-hidden="true" />
              </div>
            )}
            <b>بقلاوة مشكلة</b>
            <strong style={{ color: previewDark ? previewPalette.goldLight : previewPalette.brand }}>85 ج.م</strong>
          </article>
          <div className="identity-footer-preview" style={{ background: previewPalette.brandDeep }}>
            {branding.footer.showLogo && <img src={branding.logo || "/logo.png"} alt="" />}
            <div>
              <strong>{branding.businessName.ar || "اسم النشاط"}{branding.footer.tagline.ar ? ` · ${branding.footer.tagline.ar}` : ""}</strong>
              {branding.footer.note.ar && <small>{branding.footer.note.ar}</small>}
            </div>
          </div>
        </div>
      </div>
    </div>

    {resetTarget && (
      <ConfirmDialog
        title={RESET_SECTION_META[resetTarget].title}
        message={RESET_SECTION_META[resetTarget].message}
        confirmLabel="استرجاع الافتراضي"
        pendingLabel="جارٍ الاسترجاع…"
        pending={restoringDefaults}
        onConfirm={handleRestoreDefaults}
        onCancel={() => setResetTarget(null)}
      />
    )}
  </>;
}
