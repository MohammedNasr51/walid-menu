import type { IconType } from "react-icons";
import {
  LuCakeSlice as CakeSlice,
  LuPencil as Edit3,
  LuExternalLink as ExternalLink,
  LuLayers as Layers3,
  LuPackageX as PackageX,
  LuPlus as Plus,
  LuQrCode as QrCode,
  LuTags as Tags,
  LuCloudUpload as UploadCloud,
} from "react-icons/lu";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, publicMenuUrl } from "../api/client";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { PageId } from "../types";

type Overview = { categories: number; products: number; unavailable: number; discounts: number; publication?: { publishedAt?: string } };

export function OverviewPage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const queryClient = useQueryClient();
  const query = useQuery<Overview>({ queryKey: ["overview"], queryFn: () => apiRequest("/dashboard/overview") });
  const publish = useMutation({
    mutationFn: () => apiRequest("/dashboard/publication/publish", { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["overview"] }),
  });
  if (query.isLoading || !query.data) return <Skeleton />;
  const data = query.data;

  return <><PageTitle eyebrow="ملخص اليوم" title="نظرة عامة" action={<button className="primary" disabled={publish.isPending} onClick={() => publish.mutate()}><UploadCloud /> {publish.isPending ? "جاري النشر…" : "نشر التغييرات"}</button>} />
    {publish.isSuccess && <div className="status-message success">تم نشر المنيو بنجاح.</div>}
    {publish.isError && <div className="status-message error">تعذر نشر المنيو. حاول مرة أخرى.</div>}
    <div className="stats"><Stat icon={Layers3} value={data.categories} label="إجمالي الأقسام" /><Stat icon={CakeSlice} value={data.products} label="إجمالي المنتجات" /><Stat icon={PackageX} value={data.unavailable} label="غير متوفر" /><Stat icon={Tags} value={data.discounts} label="خصومات فعالة" /></div>
    <div className="panels"><section className="welcome"><span>جاهز لاستقبال عملائك</span><h2>منيو وليد الرقمية منشورة الآن</h2><p>آخر نشر: {data.publication?.publishedAt ? new Date(data.publication.publishedAt).toLocaleString("ar-EG") : "لم تنشر بعد"}</p><div><a className="primary" target="_blank" rel="noreferrer" href={publicMenuUrl}>فتح المنيو <ExternalLink /></a></div></section>
      <section className="quick"><h3>إجراءات سريعة</h3><button onClick={() => onNavigate("products")}><Plus /> إضافة منتج جديد</button><button onClick={() => onNavigate("branding")}><Edit3 /> تعديل الهوية</button><button onClick={() => onNavigate("qr")}><QrCode /> تحميل رمز QR</button></section></div>
  </>;
}

function Stat({ icon: Icon, value, label }: { icon: IconType; value: number; label: string }) {
  return <article className="stat"><div><Icon /></div><span>{label}</span><strong>{value ?? "—"}</strong><small>بيانات القائمة الحالية</small></article>;
}
