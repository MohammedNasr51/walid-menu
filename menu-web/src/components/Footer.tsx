import { FaFacebookF, FaInstagram, FaTiktok, FaWhatsapp } from "react-icons/fa6";
import { LuArrowLeft, LuArrowRight, LuCodeXml, LuGlobe, LuMessageSquareHeart, LuShare2 } from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, MenuData, Translate } from "../types";

const DEVELOPER = {
  nameAr: "محمد نصر الخريبي",
  nameEn: "Mohamed Nasr El Khoreby",
  whatsappDigits: "201228162851",
  portfolio: "https://mohamed-nasr-front-end.vercel.app/",
};

const safeHref = (url?: string) => (url && /^https?:\/\//i.test(url.trim()) ? url.trim() : "");

export function Footer({
  data,
  language,
  t,
  onGoFeedback,
}: {
  data: MenuData;
  language: Language;
  t: Translate;
  onGoFeedback?: () => void;
}) {
  const ar = language === "ar";
  const showFeedbackLink = data.branding.landing?.showReviews !== false && Boolean(onGoFeedback);
  const FeedbackArrow = ar ? LuArrowLeft : LuArrowRight;
  const links = data.tenant.socialLinks ?? {};
  const facebook = safeHref(links.facebook);
  const instagram = safeHref(links.instagram);
  const tiktok = safeHref(links.tiktok);
  const whatsapp = safeHref(links.whatsapp);
  const footerConfig = data.branding.footer;
  const showLogo = footerConfig?.showLogo !== false;
  const showShareButton = footerConfig?.showShareButton !== false;
  const taglineText = t(footerConfig?.tagline) || getCopy(language).footerTagline;
  const noteText = t(footerConfig?.note);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const share = () => navigator.share?.({ title: t(data.branding.businessName), url: window.location.href });

  const devWhatsappText = ar
    ? "مرحباً محمد، شاهدت المنيو الرقمي وأرغب في الاستفسار عن تصميم منيو لمطعمي أو كافيهي."
    : "Hi Mohamed, I saw this digital menu and would like to ask about building one for my business.";
  const devWhatsappUrl = `https://wa.me/${DEVELOPER.whatsappDigits}?text=${encodeURIComponent(devWhatsappText)}`;

  return (
    <footer className="site-footer">
      <div className="footer-main">
        {showLogo && (
          <div className="footer-logo">
            <img src={data.branding.logo || "/logo.png"} alt={t(data.branding.businessName)} width={76} height={76} loading="lazy" decoding="async" />
          </div>
        )}
        <div className="footer-copy">
          <p className="footer-brand-line">
            {t(data.branding.businessName)}
            {taglineText ? ` · ${taglineText}` : ""}
          </p>
          {noteText && <p className="footer-note">{noteText}</p>}
          {showFeedbackLink && (
            <button
              type="button"
              className="footer-feedback-link"
              onClick={onGoFeedback}
            >
              <LuMessageSquareHeart aria-hidden="true" />
              <span>
                {ar
                  ? "جرّبت المنيو؟ شاركنا رأيك في قسم التقييمات"
                  : "Enjoying the menu? Share your feedback with us"}
              </span>
              <FeedbackArrow aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="footer-socials">
          {facebook && (
            <a href={facebook} target="_blank" rel="noreferrer noopener" aria-label="Facebook">
              <FaFacebookF aria-hidden="true" />
            </a>
          )}
          {instagram && (
            <a href={instagram} target="_blank" rel="noreferrer noopener" aria-label="Instagram">
              <FaInstagram aria-hidden="true" />
            </a>
          )}
          {tiktok && (
            <a href={tiktok} target="_blank" rel="noreferrer noopener" aria-label="TikTok">
              <FaTiktok aria-hidden="true" />
            </a>
          )}
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noreferrer noopener" aria-label="WhatsApp">
              <FaWhatsapp aria-hidden="true" />
            </a>
          )}
          {canShare && showShareButton && (
            <button type="button" onClick={share} aria-label={ar ? "مشاركة" : "Share"}>
              <LuShare2 aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="footer-developer" aria-label={ar ? "مطور المنيو الرقمي" : "Menu developer"}>
        <div className="dev-signature">
          <span className="dev-emblem" aria-hidden="true"><LuCodeXml /></span>
          <p className="dev-line">
            <span>{ar ? "تطوير" : "Crafted by"}</span>{" "}
            <b>{ar ? DEVELOPER.nameAr : DEVELOPER.nameEn}</b>
            <em aria-hidden="true">·</em>
            <span>{ar ? "تريد منيو رقمياً لنشاطك؟" : "Want a menu like this?"}</span>
          </p>
        </div>

        <div className="dev-links">
          <a
            className="dev-whatsapp-cta"
            href={devWhatsappUrl}
            target="_blank"
            rel="noreferrer noopener"
          >
            <FaWhatsapp aria-hidden="true" />
            <span>{ar ? "تواصل" : "WhatsApp"}</span>
          </a>
          <a
            className="dev-portfolio-cta"
            href={DEVELOPER.portfolio}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={ar ? "معرض الأعمال" : "Portfolio"}
          >
            <LuGlobe aria-hidden="true" />
            <span>{ar ? "معرض الأعمال" : "Portfolio"}</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
