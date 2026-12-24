import { LuGlobe as Globe2, LuMoon as Moon, LuSun as Sun } from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, MenuData, Theme, Translate } from "../types";
import type { getClosedCopy, getOpenCopy } from "../workingHours";
import { ClosedFloatingBadge } from "./ClosedFloatingBadge";

type Props = {
  branding: MenuData["branding"];
  language: Language;
  t: Translate;
  onToggleLanguage: () => void;
  theme: Theme;
  onToggleTheme: () => void;
  closedCopy?: ReturnType<typeof getClosedCopy> | null;
  openCopy?: ReturnType<typeof getOpenCopy> | null;
  showHero?: boolean;
  onBrandClick?: () => void;
};

export function Header({
  branding,
  language,
  t,
  onToggleLanguage,
  theme,
  onToggleTheme,
  closedCopy,
  openCopy,
  showHero = true,
  onBrandClick,
}: Props) {
  const text = getCopy(language);
  const hasStatusPill = Boolean(closedCopy || openCopy);
  const navLogo = branding.logo?.trim() || "/logo.png";
  const heroEyebrow = t(branding.hero?.eyebrow) || text.eyebrow;
  const heroTitle = t(branding.hero?.title) || text.heroTitle;
  const heroDescription = t(branding.hero?.description) || text.heroText;
  const heroLogo = branding.hero?.logo?.trim() || navLogo;

  return (
    <>
      <header className={`site-header${hasStatusPill ? " has-closed-status" : ""}${openCopy && !closedCopy ? " is-open-status" : ""}`}>
        <div className="topbar">
          {onBrandClick ? (
            <button type="button" className="brand-group brand-group-link" onClick={onBrandClick}>
              <div className="brand-logo">
                <img src={navLogo} alt={t(branding.businessName)} width={54} height={54} fetchPriority="high" decoding="async" />
              </div>
              <div className="brand-copy">
                <h1>{t(branding.businessName)}</h1>
                <p>{t(branding.slogan)}</p>
              </div>
            </button>
          ) : (
            <div className="brand-group">
              <div className="brand-logo">
                <img src={navLogo} alt={t(branding.businessName)} width={54} height={54} fetchPriority="high" decoding="async" />
              </div>
              <div className="brand-copy">
                <h1>{t(branding.businessName)}</h1>
                <p>{t(branding.slogan)}</p>
              </div>
            </div>
          )}
          {hasStatusPill && <ClosedFloatingBadge closedCopy={closedCopy} openCopy={openCopy} language={language} />}
          <div className="header-actions">
            <button
              type="button"
              className="icon-button"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? text.lightTheme : text.darkTheme}
              title={theme === "dark" ? text.lightTheme : text.darkTheme}
            >
              {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="language-button"
              onClick={onToggleLanguage}
              aria-label={language === "ar" ? "Switch language to English" : "التبديل إلى اللغة العربية"}
              title={language === "ar" ? "Switch to English" : "التبديل إلى العربية"}
            >
              <Globe2 aria-hidden="true" />
              <span>{language === "ar" ? "English" : "العربية"}</span>
            </button>
          </div>
        </div>
      </header>
      {showHero && (
        <section className="hero-band">
          <div className="hero">
            <div>
              <span className="eyebrow">{heroEyebrow}</span>
              <h2>{heroTitle}</h2>
              <p>{heroDescription}</p>
            </div>
            <div className="hero-mark" aria-hidden="true">
              <img src={heroLogo} alt="" width={204} height={204} fetchPriority="high" decoding="async" />
            </div>
          </div>
        </section>
      )}
    </>
  );
}
