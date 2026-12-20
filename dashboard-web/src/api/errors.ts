type ZodIssueLike = {
  code?: string;
  message?: string;
  path?: Array<string | number>;
  minimum?: number;
  maximum?: number;
  validation?: string;
};

type ApiErrorPayload = {
  code?: string;
  message?: string;
  issues?: ZodIssueLike[];
};

const ARABIC_CHAR_RE = /[\u0600-\u06FF]/;

const FIELD_LABELS: Record<string, string> = {
  email: "البريد الإلكتروني",
  password: "كلمة المرور",
  currentPassword: "كلمة المرور الحالية",
  newPassword: "كلمة المرور الجديدة",
  name: "الاسم",
  "name.ar": "الاسم بالعربية",
  "name.en": "الاسم بالإنجليزية",
  label: "اسم الفرع",
  "label.ar": "اسم الفرع بالعربية",
  "label.en": "اسم الفرع بالإنجليزية",
  title: "عنوان العرض",
  "title.ar": "عنوان العرض بالعربية",
  "title.en": "عنوان العرض بالإنجليزية",
  description: "الوصف",
  "description.ar": "الوصف بالعربية",
  "description.en": "الوصف بالإنجليزية",
  badge: "الشارة الترويجية",
  "badge.ar": "الشارة بالعربية",
  "badge.en": "الشارة بالإنجليزية",
  address: "العنوان",
  "address.ar": "العنوان بالعربية",
  "address.en": "العنوان بالإنجليزية",
  phone: "رقم الهاتف",
  categoryId: "القسم",
  basePrice: "السعر الأساسي",
  oldPrice: "السعر قبل الخصم",
  salesUnit: "وحدة البيع",
  discount: "الخصم",
  "discount.value": "قيمة الخصم",
  "discount.type": "نوع الخصم",
  image: "رابط أو ملف الصورة",
  logo: "الشعار",
  items: "المنتجات داخل العرض",
  validFrom: "تاريخ بداية العرض",
  validTo: "تاريخ انتهاء العرض",
  sortOrder: "ترتيب العرض",
  orderingWhatsapp: "رقم واتساب الطلبات",
  socialLinks: "روابط التواصل الاجتماعي",
  workingHours: "مواعيد عمل الكافيه",
  "workingHours.openTime": "وقت الفتح",
  "workingHours.closeTime": "وقت الإغلاق",
  "workingHours.days": "أيام العمل",
  "workingHours.timezone": "المنطقة الزمنية",
  "socialLinks.facebook": "رابط فيسبوك",
  "socialLinks.instagram": "رابط إنستجرام",
  "socialLinks.tiktok": "رابط تيك توك",
  "socialLinks.whatsapp": "رابط واتساب للتواصل",
  from: "تاريخ البداية",
  to: "تاريخ النهاية",
  status: "الحالة",
  role: "الصلاحية",
  quantity: "الكمية",
  priceDelta: "السعر الإضافي",
  businessName: "اسم النشاط",
  "businessName.ar": "اسم النشاط بالعربية",
  "businessName.en": "اسم النشاط بالإنجليزية",
  footer: "إعدادات التذييل",
  "footer.tagline": "نص التذييل",
  "footer.note": "ملاحظة التذييل",
  permissions: "الصلاحيات",
  roleId: "الدور الوظيفي",
  customRoleName: "الدور الوظيفي",
};

function labelForPath(path?: Array<string | number>): string {
  if (!Array.isArray(path) || path.length === 0) return "";
  const stringSegments = path.filter((part): part is string => typeof part === "string");
  if (!stringSegments.length) return "";
  const joined = stringSegments.join(".");
  if (FIELD_LABELS[joined]) return FIELD_LABELS[joined];
  const lastTwo = stringSegments.slice(-2).join(".");
  if (FIELD_LABELS[lastTwo]) return FIELD_LABELS[lastTwo];
  const last = stringSegments[stringSegments.length - 1];
  if (FIELD_LABELS[last]) return FIELD_LABELS[last];
  return "";
}

function translateExactOrPatternMessage(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  if (ARABIC_CHAR_RE.test(text)) return text;

  const lower = text.toLowerCase();

  // Auth & sessions
  if (lower === "invalid credentials") return "البريد الإلكتروني أو كلمة المرور غير صحيحة. تأكد من البيانات وحاول مرة أخرى.";
  if (lower === "account is disabled") return "تم تعطيل هذا الحساب. يرجى التواصل مع مدير الحساب لإعادة تفعيله.";
  if (lower === "authentication required" || lower === "session expired" || lower === "invalid session") {
    return "انتهت جلستك. يرجى تسجيل الدخول مرة أخرى للمتابعة.";
  }
  if (lower.includes("password change required")) {
    return "يجب تغيير كلمة المرور المؤقتة أولاً قبل استخدام لوحة التحكم.";
  }
  if (lower.includes("owner permission required") || lower.includes("owner access required")) {
    return "هذه الصفحة أو العملية متاحة لمدير الحساب فقط.";
  }
  if (lower.includes("you do not have permission for this section")) {
    return "ليس لديك صلاحية للوصول إلى هذا القسم أو تعديله.";
  }
  if (lower.includes("selected role not found")) {
    return "الدور الوظيفي المختار غير موجود. حدّث الصفحة وحاول مرة أخرى.";
  }
  if (lower.includes("role name is already in use")) {
    return "يوجد دور آخر بنفس الاسم بالفعل. اختر اسمًا مختلفًا.";
  }
  if (lower.includes("cannot delete role while employees are assigned")) {
    return "لا يمكن حذف هذا الدور لأن هناك موظفين معيّنين عليه. غيّر أدوارهم أولًا.";
  }
  if (lower.includes("only editor roles can be changed")) {
    return "يمكن تغيير الدور الوظيفي لحسابات الموظفين فقط.";
  }
  if (lower === "role not found") {
    return "لم يتم العثور على الدور المطلوب.";
  }
  if (lower.includes("current password is incorrect")) {
    return "كلمة المرور الحالية غير صحيحة. تأكد منها وحاول مرة أخرى.";
  }
  if (lower.includes("new password must differ")) {
    return "يجب اختيار كلمة مرور جديدة مختلفة عن كلمة المرور الحالية.";
  }
  if (lower.includes("email is already in use") || lower.includes("e11000")) {
    return "هذا البريد الإلكتروني مستخدم بالفعل لحساب آخر. استخدم بريدًا إلكترونيًا مختلفًا.";
  }
  if (lower.includes("only editor accounts can be disabled") || lower.includes("only editor accounts")) {
    return "يمكن تعديل حالة أو إعادة تعيين كلمة المرور لحسابات المحررين فقط.";
  }

  // WhatsApp & social settings
  if (lower.includes("invalid whatsapp number")) {
    return "رقم واتساب غير صحيح. أدخل من 8 إلى 15 رقمًا بالصيغة الدولية بدون صفر في البداية (مثل: 201234567890).";
  }
  if (lower.includes("invalid facebook url")) {
    return "رابط فيسبوك غير صحيح. أدخل رابطًا يبدأ بـ https:// (مثل: https://www.facebook.com/yourpage) أو اتركه فارغًا.";
  }
  if (lower.includes("invalid instagram url")) {
    return "رابط إنستجرام غير صحيح. أدخل رابطًا يبدأ بـ https:// (مثل: https://www.instagram.com/yourpage) أو اتركه فارغًا.";
  }
  if (lower.includes("invalid tiktok url")) {
    return "رابط تيك توك غير صحيح. أدخل رابطًا يبدأ بـ https:// (مثل: https://www.tiktok.com/@yourpage) أو اتركه فارغًا.";
  }
  if (lower.includes("invalid social whatsapp link")) {
    return "رابط واتساب للتواصل غير صحيح. أدخل رابط https://wa.me/... أو الرقم بالصيغة الدولية بدون صفر في البداية.";
  }
  if (lower.includes("provide orderingwhatsapp")) {
    return "يرجى إدخال رقم واتساب أو مواعيد العمل أو روابط التواصل قبل الحفظ.";
  }
  if (lower.includes("opening time and closing time must be different")) {
    return "وقت الفتح يجب أن يختلف عن وقت الإغلاق.";
  }
  if (lower.includes("select at least one working day")) {
    return "اختر يوم عمل واحدًا على الأقل عند تفعيل مواعيد العمل.";
  }
  if (lower.includes("invalid timezone for working hours")) {
    return "المنطقة الزمنية المختارة غير صالحة.";
  }
  if (lower.includes("invalid opening time") || lower.includes("invalid closing time")) {
    return "صيغة الوقت غير صحيحة. يرجى اختيار وقت صحيح.";
  }

  // Offers & dates
  if (lower.includes("percentage discount cannot exceed 100")) {
    return "نسبة الخصم لا يمكن أن تتجاوز 100%.";
  }
  if (lower.includes("validfrom") && lower.includes("in the past")) {
    return "تاريخ بداية العرض لا يمكن أن يكون في الماضي.";
  }
  if (lower.includes("validto") && lower.includes("in the past")) {
    return "تاريخ انتهاء العرض لا يمكن أن يكون في الماضي.";
  }
  if (lower.includes("validfrom") && lower.includes("validto")) {
    return "تاريخ بداية العرض يجب أن يكون قبل تاريخ الانتهاء أو مساويًا له.";
  }
  if (lower.includes("invalid calendar date")) {
    return "التاريخ المختار غير صالح. يرجى اختيار تاريخ صحيح من التقويم.";
  }
  if (lower.includes("'from' date must be on or before 'to'")) {
    return "تاريخ البداية يجب أن يكون قبل تاريخ النهاية أو مساويًا له.";
  }
  if (lower.includes("date range cannot exceed 366 days")) {
    return "المدة الزمنية المختارة طويلة جدًا؛ الحد الأقصى هو 366 يومًا.";
  }
  if (lower.includes("offer item is missing a required product option") || lower.includes("required product option")) {
    return "أحد المنتجات داخل العرض يتطلب اختيار خيار إجباري (مثل الحجم). يرجى تحديده أولاً.";
  }
  if (lower.includes("do not belong to this restaurant") || lower.includes("invalid product id in offer")) {
    return "أحد المنتجات المختارة داخل العرض غير موجود أو تم حذفه. يرجى اختيار منتج آخر.";
  }
  if (lower.includes("duplicate offer ids")) {
    return "حدث تكرار غير متوقع في ترتيب العروض. حدّث الصفحة وحاول مرة أخرى.";
  }
  if (lower.includes("only one choice may be selected")) {
    return "يمكن اختيار خيار واحد فقط في هذه المجموعة.";
  }
  if (lower.includes("cloudflare image storage is not configured")) {
    return "خدمة تخزين الصور (Cloudflare R2) غير مُعدّة على الخادم بعد. يرجى إضافة بيانات R2 في إعدادات الخادم.";
  }
  if (lower.includes("cloudflare r2 upload failed") || lower.includes("cloudflare images upload failed")) {
    return "تعذر رفع الصورة إلى Cloudflare R2 حاليًا. يرجى المحاولة مرة أخرى بعد لحظات.";
  }
  if (lower.includes("image size must be")) {
    return "حجم الصورة كبير جدًا؛ الحد الأقصى المسموح به هو 8 ميجابايت.";
  }
  if (lower.includes("unsupported image format") || lower.includes("invalid image file")) {
    return "صيغة الصورة غير مدعومة أو الملف تالف. اختر صورة صالحة بصيغة JPG أو PNG أو WebP أو AVIF.";
  }
  if (lower.includes("image file is empty")) {
    return "ملف الصورة المختار فارغ. يرجى اختيار صورة أخرى.";
  }
  if (lower.includes("image must be") || lower.includes("data:image")) {
    return "صورة العرض أو المنتج غير صالحة. يرجى رفع صورة JPG أو PNG أو WebP أو AVIF بحجم أقصى 8 ميجابايت.";
  }

  // Concurrent edit conflict
  if (lower.includes("modified by another team member") || lower.includes("conflict_stale_update")) {
    return "تم تعديل هذا العنصر بواسطة موظف آخر أثناء تعديلك. حدّث البيانات أولًا لمراجعة آخر التغييرات قبل الحفظ.";
  }

  // Not found / invalid IDs
  if (lower === "offer not found" || lower.includes("one or more offers were not found")) {
    return "لم يتم العثور على العرض المطلوب؛ ربما تم حذفه مسبقًا.";
  }
  if (lower === "order not found") return "لم يتم العثور على الطلب المطلوب.";
  if (lower === "staff member not found" || lower === "user not found") return "لم يتم العثور على حساب الموظف المطلوب.";
  if (lower === "not found" || lower === "tenant not found") return "لم يتم العثور على العنصر المطلوب؛ ربما تم حذفه أو تغييره.";
  if (lower.includes("invalid order id") || lower.includes("invalid offer id") || lower.includes("invalid staff user id") || lower.includes("cast to objectid")) {
    return "البيانات المرسلة غير صالحة. يرجى تحديث الصفحة والمحاولة مرة أخرى.";
  }

  // Rate limits & payload size
  if (lower.includes("too many")) {
    return "تم إرسال محاولات كثيرة خلال وقت قصير. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.";
  }
  if (lower.includes("payload too large") || lower.includes("entity too large")) {
    return "حجم الملف أو الصورة كبير جدًا. اختر صورة أصغر (بحد أقصى 1.5 ميجابايت).";
  }

  // Mongoose validation errors (e.g. "Product validation failed: categoryId: ...")
  if (lower.includes("validation failed")) {
    const fieldMatch = Object.keys(FIELD_LABELS).find((key) => lower.includes(key.toLowerCase()));
    if (fieldMatch) {
      return `يرجى التحقق من حقل «${FIELD_LABELS[fieldMatch]}» والتأكد من إدخال قيمة صحيحة.`;
    }
    return "بعض الحقول غير مكتملة أو تحتوي على قيم غير صحيحة. يرجى مراجعة النموذج والمحاولة مرة أخرى.";
  }

  // Network errors
  if (lower.includes("failed to fetch") || lower.includes("networkerror") || lower.includes("load failed")) {
    return "تعذر الاتصال بالخادم. تأكد من اتصالك بالإنترنت ثم حاول مرة أخرى.";
  }

  return null;
}

function translateZodIssue(issue: ZodIssueLike): string {
  const field = labelForPath(issue.path);
  const msg = (issue.message || "").trim();

  // Check if the issue message itself maps cleanly to a known friendly message
  const mappedMsg = translateExactOrPatternMessage(msg);
  if (mappedMsg && !msg.toLowerCase().includes("validation failed")) {
    return mappedMsg;
  }

  const lower = msg.toLowerCase();
  const fieldPrefix = field ? `حقل «${field}» ` : "أحد الحقول ";

  if (issue.validation === "email" || lower.includes("invalid email")) {
    return `يرجى إدخال بريد إلكتروني صحيح (مثل: name@example.com).`;
  }
  if (issue.validation === "url" || lower.includes("invalid url")) {
    return `${fieldPrefix}يجب أن يكون رابطًا صحيحًا يبدأ بـ https://.`;
  }
  if (issue.code === "too_small") {
    if (issue.minimum === 1) {
      if (field === "المنتجات داخل العرض") return "يرجى إضافة منتج واحد على الأقل داخل العرض.";
      return `${fieldPrefix}مطلوب ولا يمكن تركه فارغًا.`;
    }
    if (typeof issue.minimum === "number" && issue.minimum > 1) {
      return `${fieldPrefix}يجب أن يحتوي على ${issue.minimum} أحرف أو عناصر على الأقل.`;
    }
    return `${fieldPrefix}يجب أن يكون أكبر من أو يساوي ${issue.minimum ?? 0}.`;
  }
  if (issue.code === "too_big") {
    return `${fieldPrefix}تجاوز الحد الأقصى المسموح به (${issue.maximum ?? ""}).`;
  }
  if (issue.code === "invalid_type") {
    return `${fieldPrefix}مطلوب ويجب إدخال قيمة صحيحة.`;
  }
  if (issue.code === "invalid_enum_value" || issue.code === "invalid_literal") {
    return `${fieldPrefix}يحتوي على اختيار غير مسموح به. يرجى اختيار قيمة من القائمة.`;
  }

  return field
    ? `يرجى مراجعة حقل «${field}» وإدخال قيمة صحيحة.`
    : "بعض البيانات المدخلة غير صحيحة. يرجى مراجعة الحقول والمحاولة مرة أخرى.";
}

export function formatApiError(status: number, payload: ApiErrorPayload | null): string {
  if (payload?.code === "CONFLICT_STALE_UPDATE") {
    return "تم تعديل هذا العنصر بواسطة موظف آخر أثناء تعديلك. حدّث البيانات أولًا لمراجعة آخر التغييرات قبل الحفظ.";
  }

  if (payload?.issues && Array.isArray(payload.issues) && payload.issues.length > 0) {
    return translateZodIssue(payload.issues[0]);
  }

  if (payload?.message) {
    const translated = translateExactOrPatternMessage(payload.message);
    if (translated) return translated;
  }

  if (status === 401) return "انتهت جلستك أو بيانات الدخول غير صحيحة. يرجى تسجيل الدخول مرة أخرى.";
  if (status === 403) return "ليس لديك صلاحية تنفيذ هذه العملية.";
  if (status === 404) return "لم يتم العثور على العنصر المطلوب.";
  if (status === 409) return "هذا العنصر أو البريد الإلكتروني موجود بالفعل.";
  if (status === 413) return "حجم الصورة أو البيانات كبير جدًا. يرجى اختيار صورة أصغر (بحد أقصى 1.5 ميجابايت).";
  if (status === 429) return "تم إرسال محاولات كثيرة خلال وقت قصير. انتظر قليلاً ثم حاول مرة أخرى.";
  if (status >= 500) return "حدث خطأ غير متوقع في الخادم. يرجى المحاولة مرة أخرى بعد قليل.";
  return "تعذر إتمام الطلب. يرجى مراجعة البيانات المدخلة والمحاولة مرة أخرى.";
}

export function friendlyError(reason: unknown, fallback = "حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى."): string {
  if (reason instanceof Error) {
    const translated = translateExactOrPatternMessage(reason.message);
    if (translated) return translated;
  }
  if (typeof reason === "string") {
    const translated = translateExactOrPatternMessage(reason);
    if (translated) return translated;
  }
  return fallback;
}

export function isConflictError(reason: unknown): boolean {
  if (!reason || typeof reason !== "object") return false;
  const err = reason as { status?: unknown; code?: unknown; message?: unknown };
  if (err.code === "CONFLICT_STALE_UPDATE") return true;
  if (err.status === 409 && typeof err.message === "string" && err.message.includes("موظف آخر")) return true;
  return false;
}
