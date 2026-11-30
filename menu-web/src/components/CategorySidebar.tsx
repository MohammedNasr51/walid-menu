import { useEffect, useRef } from "react";
import { LuChevronLeft as ChevronLeft, LuChevronRight as ChevronRight } from "react-icons/lu";
import { getCopy } from "../copy";
import type { Category, Language, Translate } from "../types";

type Props = {
  categories: Category[];
  selectedId: string;
  language: Language;
  t: Translate;
  onSelect: (id: string) => void;
};

export function CategorySidebar({ categories, selectedId, language, t, onSelect }: Props) {
  const Arrow = language === "ar" ? ChevronLeft : ChevronRight;
  const activeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeButtonRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [selectedId]);

  return (
    <aside className="category-sidebar" aria-label={getCopy(language).categories}>
      <p className="sidebar-label">{getCopy(language).categories}</p>
      <div className="category-list">
        {categories.map((category) => {
          const active = category._id === selectedId;
          return (
            <button
              key={category._id}
              ref={active ? activeButtonRef : undefined}
              className={active ? "active" : ""}
              aria-pressed={active}
              onClick={() => onSelect(category._id)}
            >
              <span>{t(category.name)}</span>
              <Arrow aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </aside>
  );
}
