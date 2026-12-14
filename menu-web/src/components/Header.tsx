import { LuGlobe as Globe2, LuMoon as Moon, LuSun as Sun } from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, MenuData, Theme, Translate } from "../types";
import type { getClosedCopy } from "../workingHours";
import { ClosedFloatingBadge } from "./ClosedFloatingBadge";

type Props = {
  branding: MenuData["branding"];
  language: Language;
  t: Translate;
  onToggleLanguage: () => void;
  theme: Theme;
  onToggleTheme: () => void;
  closedCopy?: ReturnType<typeof getClosedCopy> | null;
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
  showHero = true,
  onBrandClick,
}: Props) {
  const text = getCopy(language);

  return (
    <>
      <header className={`site-header${closedCopy ? " has-closed-status" : ""}`}>
        <div className="topbar">
          {onBrandClick ? (
            <button type="button" className="brand-group brand-group-link" onClick={onBrandClick}>
              <div className="brand-logo">
                <img src={branding.logo || "/logo.png"} alt={t(branding.businessName)} fetchPriority="high" decoding="async" />
              </div>
              <div className="brand-copy">
                <h1>{t(branding.businessName)}</h1>
                <p>{t(branding.slogan)}</p>
              </div>
            </button>
          ) : (
            <div className="brand-group">
              <div className="brand-logo">
                <img src={branding.logo || "/logo.png"} alt={t(branding.businessName)} fetchPriority="high" decoding="async" />
              </div>
              <div className="brand-copy">
                <h1>{t(branding.businessName)}</h1>
                <p>{t(branding.slogan)}</p>
              </div>
            </div>
          )}
          {closedCopy && <ClosedFloatingBadge closedCopy={closedCopy} language={language} />}
          <div className="header-actions">
            <button
              className="icon-button"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? text.lightTheme : text.darkTheme}
              title={theme === "dark" ? text.lightTheme : text.darkTheme}
            >
              {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </button>
            <button className="language-button" onClick={onToggleLanguage}>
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
              <span className="eyebrow">{text.eyebrow}</span>
              <h2>{text.heroTitle}</h2>
              <p>{text.heroText}</p>
            </div>
            <div className="hero-mark" aria-hidden="true">
              <img src={branding.logo || "/logo.png"} alt="" fetchPriority="high" decoding="async" />
            </div>
          </div>
        </section>
      )}
    </>
  );
}
