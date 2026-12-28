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
type QrData = {
  svg: string;
  png: string;
  url: string;
  homeUrl?: string;
  menuUrl?: string;
  target?: QrTarget;
  brandColor?: string;
  logoUrl?: string;
  logoDataUrl?: string;
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

async function buildBrandedQrPng(data: QrData): Promise<string> {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return data.png;

  const qrImg = await loadImage(data.png);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(qrImg, 0, 0, size, size);

  const logoSrc = data.logoDataUrl || (data.logoUrl?.startsWith("/") ? data.logoUrl : "/logo.png");
  let logoImg: HTMLImageElement | null = null;
  try {
    logoImg = await loadImage(logoSrc);
  } catch {
    if (logoSrc !== "/logo.png") {
      try {
        logoImg = await loadImage("/logo.png");
      } catch {
        logoImg = null;
      }
    }
  }

  if (logoImg) {
    const brandColor = data.brandColor || "#186462";
    const center = size / 2;
    const badgeRadius = Math.round(size * 0.115);
    const ringRadius = badgeRadius - 10;
    const logoRadius = ringRadius - 8;

    // White halo behind logo for clean QR module separation
    ctx.save();
    ctx.beginPath();
    ctx.arc(center, center, badgeRadius, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    // Subtle brand-colored ring
    ctx.beginPath();
    ctx.arc(center, center, ringRadius, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = brandColor;
    ctx.stroke();

    // Circular-clipped centered logo
    ctx.beginPath();
    ctx.arc(center, center, logoRadius, 0, Math.PI * 2);
    ctx.clip();
    const drawSize = logoRadius * 2;
    const scale = Math.max(drawSize / logoImg.naturalWidth, drawSize / logoImg.naturalHeight);
    const w = logoImg.naturalWidth * scale;
    const h = logoImg.naturalHeight * scale;
    ctx.drawImage(logoImg, center - w / 2, center - h / 2, w, h);
    ctx.restore();
  }

  return canvas.toDataURL("image/png");
}

export function QrPage() {
  const [target, setTarget] = useState<QrTarget>("home");
  const [downloading, setDownloading] = useState(false);
  const query = useQuery<QrData>({
    queryKey: ["qr", target],
    queryFn: () => apiRequest(`/dashboard/qr?target=${target}`),
  });

  const alternateUrl =
    target === "home"
      ? (query.data?.menuUrl || (query.data?.url ? `${query.data.url.replace(/\/+$/, "")}/menu` : ""))
      : (query.data?.homeUrl || (query.data?.url ? query.data.url.replace(/\/menu\/?$/, "") : ""));

  const previewLogoSrc = query.data?.logoDataUrl || query.data?.logoUrl || "/logo.png";
  const brandColor = query.data?.brandColor || "#186462";

  const handleDownloadPng = async () => {
    if (!query.data || downloading) return;
    setDownloading(true);
    try {
      const href = await buildBrandedQrPng(query.data).catch(() => query.data!.png);
      const link = document.createElement("a");
      link.href = href;
      link.download = target === "menu" ? "waleed-menu-direct-qr.png" : "waleed-home-qr.png";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      toast.error("تعذر تحميل صورة QR");
    } finally {
      setDownloading(false);
    }
  };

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
            <div className="qr-code-frame">
              <div className="qr-svg-host" dangerouslySetInnerHTML={{ __html: query.data.svg }} />
              <span className="qr-logo-badge" style={{ borderColor: brandColor }} aria-hidden="true">
                <img
                  src={previewLogoSrc}
                  alt=""
                  onError={(event) => {
                    const img = event.currentTarget;
                    if (!img.src.endsWith("/logo.png")) img.src = "/logo.png";
                  }}
                />
              </span>
            </div>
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
            <button
              type="button"
              className="secondary"
              disabled={downloading}
              onClick={() => void handleDownloadPng()}
            >
              <Download aria-hidden="true" /> {downloading ? "جارٍ التجهيز..." : "تحميل PNG"}
            </button>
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
