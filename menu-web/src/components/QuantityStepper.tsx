import { useEffect, useState } from "react";
import { LuMinus as Minus, LuPlus as Plus } from "react-icons/lu";
import { changeQuantity, isValidQuantity, type SalesUnit } from "../quantity";
import type { Language } from "../types";

type Props = { value: number; unit: SalesUnit; language: Language; max?: number; onChange: (value: number) => void };

function normalizeDecimalDraft(raw: string): string | null {
  const normalized = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٫,]/g, ".");
  if (!/^\d*(?:\.\d{0,2})?$/.test(normalized)) return null;
  return normalized;
}

export function QuantityStepper({ value, unit, language, max = 1000, onChange }: Props) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const minimum = unit === "kg" ? 0.01 : 1;
  const label = language === "ar" ? "الكمية" : "Quantity";
  const kgHint = language === "ar" ? "اضغط لكتابة الوزن" : "Click to type weight";
  return <div className={`quantity-stepper${unit === "kg" ? " is-kg" : ""}`} role="group" aria-label={label}>
    <button type="button" aria-label={language === "ar" ? "تقليل الكمية" : "Decrease quantity"} disabled={value <= minimum} onClick={() => onChange(changeQuantity(value, -1, unit))}><Minus aria-hidden="true" /></button>
    <output aria-live="polite">{unit === "kg" ? <input
      type="text"
      inputMode="decimal"
      dir="ltr"
      value={draft}
      title={kgHint}
      aria-label={language === "ar" ? "الكمية بالكيلو — اضغط للكتابة" : "Quantity in kilograms — tap to type"}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        const next = normalizeDecimalDraft(event.target.value);
        if (next === null) return;
        setDraft(next);
        const parsed = Number(next);
        if (next && next !== "." && isValidQuantity(parsed, unit) && parsed <= max) onChange(parsed);
      }}
      onBlur={() => setDraft(String(value))}
    /> : value}<small>{unit === "kg" ? (language === "ar" ? "كجم" : "kg") : (language === "ar" ? "قطعة" : value === 1 ? "piece" : "pieces")}</small></output>
    <button type="button" aria-label={language === "ar" ? "زيادة الكمية" : "Increase quantity"} disabled={value >= max} onClick={() => onChange(Math.min(max, changeQuantity(value, 1, unit)))}><Plus aria-hidden="true" /></button>
  </div>;
}
