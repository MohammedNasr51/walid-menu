import { LuClock as Clock, LuMapPin as MapPin, LuPhone as Phone } from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, Location, Translate } from "../types";

export function Locations({ locations, language, t }: { locations: Location[]; language: Language; t: Translate }) {
  const text = getCopy(language);
  return (
    <section className="locations" id="locations">
      <div className="section-title"><div><span>{text.visitUs}</span><h2>{text.locations}</h2></div></div>
      <div className="location-grid">
        {locations.map((location) => (
          <article key={location._id}>
            <MapPin aria-hidden="true" />
            <h3>{t(location.label)}</h3><p>{t(location.address)}</p>
            <p><Clock aria-hidden="true" /> {t(location.openingHours)}</p>
            <a href={`tel:${location.phone}`}><Phone aria-hidden="true" /> {location.phone}</a>
          </article>
        ))}
      </div>
    </section>
  );
}
