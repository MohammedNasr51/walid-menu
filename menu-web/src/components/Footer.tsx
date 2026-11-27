import { Facebook, Instagram, Share2 } from "lucide-react";
import { getCopy } from "../copy";
import type { Language, MenuData, Translate } from "../types";

export function Footer({ data, language, t }: { data: MenuData; language: Language; t: Translate }) {
  const share = () => navigator.share?.({ title: t(data.branding.businessName), url: window.location.href });
  return (
    <footer>
      <div className="footer-logo">
        <img src={data.branding.logo || "/logo.png"} alt={t(data.branding.businessName)} />
      </div>
      <p>{t(data.branding.businessName)} · {getCopy(language).demo}</p>
      <div>
        {data.tenant.socialLinks.facebook && <a href={data.tenant.socialLinks.facebook} aria-label="Facebook"><Facebook /></a>}
        {data.tenant.socialLinks.instagram && <a href={data.tenant.socialLinks.instagram} aria-label="Instagram"><Instagram /></a>}
        {typeof navigator.share === "function" && <button onClick={share} aria-label="Share"><Share2 /></button>}
      </div>
    </footer>
  );
}
