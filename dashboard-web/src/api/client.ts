import { formatApiError, friendlyError } from "./errors";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      ...options,
    });
  } catch (reason) {
    throw new Error(friendlyError(reason, "تعذر الاتصال بالخادم. تأكد من اتصالك بالإنترنت ثم حاول مرة أخرى."));
  }

  if (!response.ok) {
    const errorPayload = await response.json().catch(() => null);
    throw new Error(formatApiError(response.status, errorPayload));
  }

  return response.status === 204 ? (null as T) : response.json();
}

export const publicMenuUrl = import.meta.env.VITE_PUBLIC_MENU_URL || "http://localhost:5173/waleed-eltantawy";
