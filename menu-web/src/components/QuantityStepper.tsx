import { useEffect, useState } from "react";
import { LuMinus as Minus, LuPlus as Plus } from "react-icons/lu";
import { changeQuantity, isValidQuantity, type SalesUnit } from "../quantity";
import type { Language } from "../types";

type Props = { value: number; unit: SalesUnit; language: Language; max?: number; onChange: (value: number) => void };

export function QuantityStepper({ value, unit, language, max = 1000, onChange }: Props) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const minimum = unit === "kg" ? 0.01 : 1;
  const label = language === "ar" ? "الكمية" : "Quantity";
  return <div className="quantity-stepper" role="group" aria-label={label}>
    <button type="button" aria-label={language === "ar" ? "تقليل الكمية" : "Decrease quantity"} disabled={value <= minimum} onClick={() => onChange(changeQuantity(value, -1, unit))}><Minus aria-hidden="true" /></button>
    <output aria-live="polite">{unit === "kg" ? <input type="number" inputMode="decimal" dir="ltr" min="0.01" max={max} step="0.01" value={draft} aria-label={language === "ar" ? "الكمية بالكيلو" : "Quantity in kilograms"} onChange={(event) => {
      const next = event.target.value;
      setDraft(next);
      const parsed = Number(next);
      if (next && isValidQuantity(parsed, unit) && parsed <= max) onChange(parsed);
    }} onBlur={() => setDraft(String(value))} /> : value}<small>{unit === "kg" ? (language === "ar" ? "كجم" : "kg") : (language === "ar" ? "قطعة" : value === 1 ? "piece" : "pieces")}</small></output>
    <button type="button" aria-label={language === "ar" ? "زيادة الكمية" : "Increase quantity"} disabled={value >= max} onClick={() => onChange(Math.min(max, changeQuantity(value, 1, unit)))}><Plus aria-hidden="true" /></button>
  </div>;
}
