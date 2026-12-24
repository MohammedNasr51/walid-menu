import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LuCopy as Copy,
  LuDownload as Download,
  LuHouse as House,
  LuUtensilsCrossed as UtensilsCrossed,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { PageTitle, Skeleton } from "../components/PageTitle";

type QrTarget = "home" | "menu";
type QrData = { svg: string; png: string; url: string; homeUrl?: string; menuUrl?: string; target?: QrTarget };

export function QrPage() {
  const [target, setTarget] = useState<QrTarget>("home");
  const query = useQuery<QrData>({
    queryKey: ["qr", target],
    queryFn: () => apiRequest(`/dashboard/qr?target=${target}`),
  });

  const alternateUrl =
    target === "home"
      ? (query.data?.menuUrl || (query.data?.url ? `${query.data.url.replace(/\/+$/, "")}/menu` : ""))
      : (query.data?.homeUrl || (query.data?.url ? query.data.url.replace(/\/menu\/?$/, "") : ""));

  return (
    <>
      <PageTitle eyebrow="شارك المنيو" title="رمز QR" />
      <div className="qr-target-bar" role="group" aria-label="وجهة رمز QR">
        <button
          type="button"
          className={`qr-target-btn${target === "home" ? " active" : ""}`}
          aria-pressed={target === "home"}
          onClick={() => setTarget("home")}
        >
          <House aria-hidden="true" />
          <span>الصفحة الرئيسية (الواجهة)</span>
        </button>
        <button
          type="button"
          className={`qr-target-btn${target === "menu" ? " active" : ""}`}
          aria-pressed={target === "menu"}
          onClick={() => setTarget("menu")}
        >
          <UtensilsCrossed aria-hidden="true" />
          <span>صفحة المنيو المباشر (/menu)</span>
        </button>
      </div>
      {query.isLoading && <Skeleton variant="qr" />}
      {query.isError && (
        <div className="page-error">
          <b>تعذر تحميل رمز QR</b>
          <button type="button" className="secondary" onClick={() => query.refetch()}>إعادة المحاولة</button>
        </div>
      )}
      {query.data && (
        <div className="qr">
          <section>
            <div dangerouslySetInnerHTML={{ __html: query.data.svg }} />
            <h2>{target === "menu" ? "امسح للدخول للمنيو مباشرة" : "امسح لعرض الصفحة الرئيسية"}</h2>
            <p>
              {target === "menu"
                ? "مثالي للطباعة على الطاولات للدخول إلى الأصناف والطلب فورًا."
                : "مثالي لروابط السوشيال ميديا والمطبوعات التعريفية (يتضمن زر تصفح المنيو والعروض والفروع)."}
            </p>
          </section>
          <article>
            <h3>{target === "menu" ? "رابط المنيو المباشر" : "رابط الصفحة الرئيسية"}</h3>
            <code>{query.data.url}</code>
            <button
              type="button"
              className="primary"
              onClick={() => {
                navigator.clipboard.writeText(query.data.url)
                  .then(() => toast.success(target === "menu" ? "تم نسخ رابط المنيو المباشر" : "تم نسخ رابط الصفحة الرئيسية"))
                  .catch(() => toast.error("تعذر نسخ الرابط"));
              }}
            >
              <Copy aria-hidden="true" /> نسخ الرابط
            </button>
            <a
              className="secondary"
              href={query.data.png}
              download={target === "menu" ? "waleed-menu-direct-qr.png" : "waleed-home-qr.png"}
            >
              <Download aria-hidden="true" /> تحميل PNG
            </a>
            {alternateUrl && (
              <div className="qr-alt-link">
                <small>{target === "home" ? "رابط المنيو المباشر (للطاولات):" : "رابط الصفحة الرئيسية (للسوشيال):"}</small>
                <div className="qr-alt-row">
                  <code>{alternateUrl}</code>
                  <button
                    type="button"
                    className="secondary small-button"
                    onClick={() => {
                      navigator.clipboard.writeText(alternateUrl)
                        .then(() => toast.success("تم نسخ الرابط"))
                        .catch(() => toast.error("تعذر نسخ الرابط"));
                    }}
                  >
                    <Copy aria-hidden="true" /> نسخ
                  </button>
                </div>
              </div>
            )}
          </article>
        </div>
      )}
    </>
  );
}
