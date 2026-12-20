import {
  LuClock as Clock,
  LuExternalLink as ExternalLink,
  LuMapPin as MapPin,
  LuNavigation as Navigation,
  LuPhone as Phone,
} from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, Location, Translate } from "../types";

export function resolveBranchMapUrl(location: Location, t: Translate): string {
  const custom = location.mapUrl?.trim() || "";
  if (/^https?:\/\//i.test(custom)) return custom;
  const query = [t(location.label), t(location.address)].map((part) => part.trim()).filter(Boolean).join(" - ");
  if (!query) return "";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function Locations({ locations, language, t }: { locations: Location[]; language: Language; t: Translate }) {
  const text = getCopy(language);
  const ar = language === "ar";
  return (
    <section className="locations" id="locations">
      <div className="section-title"><div><span>{text.visitUs}</span><h2>{text.locations}</h2></div></div>
      <div className="location-grid">
        {locations.map((location) => {
          const mapHref = resolveBranchMapUrl(location, t);
          const addressText = t(location.address);
          const hoursText = t(location.openingHours);
          const phone = location.phone?.trim();
          return (
            <article key={location._id}>
              <div className="location-card-head">
                <span className="location-card-icon" aria-hidden="true"><MapPin /></span>
                <h3>{t(location.label)}</h3>
              </div>
              {addressText && <p className="location-address">{addressText}</p>}
              {hoursText && <p className="location-hours"><Clock aria-hidden="true" /> <span>{hoursText}</span></p>}
              <div className="location-actions">
                {mapHref && (
                  <a
                    className="location-map-btn"
                    href={mapHref}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    <Navigation aria-hidden="true" />
                    <span>{ar ? "الموقع على خرائط جوجل" : "Open in Google Maps"}</span>
                    <ExternalLink aria-hidden="true" />
                  </a>
                )}
                {phone && (
                  <a className="location-phone-link" href={`tel:${phone}`}>
                    <Phone aria-hidden="true" />
                    <span dir="ltr">{phone}</span>
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
