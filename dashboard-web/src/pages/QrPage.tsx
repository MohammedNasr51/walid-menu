import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { PageTitle, Skeleton } from "../components/PageTitle";

type QrData = { svg: string; png: string; url: string };

export function QrPage() {
  const query = useQuery<QrData>({ queryKey: ["qr"], queryFn: () => apiRequest("/dashboard/qr") });
  return <><PageTitle eyebrow="شارك المنيو" title="رمز QR" />{query.isLoading && <Skeleton />}{query.data && <div className="qr"><section><div dangerouslySetInnerHTML={{ __html: query.data.svg }} /><h2>امسح لعرض المنيو</h2><p>ضع الرمز على الطاولات والمطبوعات.</p></section><article><h3>رابط المنيو العامة</h3><code>{query.data.url}</code><button className="primary" onClick={() => navigator.clipboard.writeText(query.data.url)}>نسخ الرابط</button><a className="secondary" href={query.data.png} download="waleed-menu-qr.png">تحميل PNG</a></article></div>}</>;
}
