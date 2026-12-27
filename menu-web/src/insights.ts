import type { Language } from "./types";
import { getTenantSlug } from "./utils";

const API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? "https://api.waleed-eltantawy.com/api" : "http://localhost:4000/api");
const publicUrl = () => `${API_URL}/public/${encodeURIComponent(getTenantSlug())}`;

export type MenuEvent = "menu_view" | "product_view" | "add_to_cart" | "checkout_click";
export type FeedbackRating = "better" | "same" | "worse";

export async function recordMenuEvent(type: MenuEvent, locale: Language, productId?: string): Promise<void> {
  try {
    await fetch(`${publicUrl()}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, ...(productId ? { productId } : {}), locale }),
      keepalive: true,
    });
  } catch {
    // Analytics must never interrupt browsing or checkout.
  }
}

export async function submitFeedback(
  rating: FeedbackRating,
  locale: Language,
  comment: string,
  contact?: { name?: string; phone?: string },
  allowPublicReview = false,
): Promise<void> {
  const payload: Record<string, string | boolean> = { rating, comment: comment.trim(), locale, allowPublicReview };
  const trimmedName = contact?.name?.trim();
  const trimmedPhone = contact?.phone?.trim();
  if (trimmedName) payload.name = trimmedName;
  if (trimmedPhone) payload.phone = trimmedPhone;

  const response = await fetch(`${publicUrl()}/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error("Feedback could not be saved");
}
