const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: "Request failed" }));
    throw new Error(error.message || "Request failed");
  }

  return response.status === 204 ? (null as T) : response.json();
}

export const publicMenuUrl = import.meta.env.VITE_PUBLIC_MENU_URL || "http://localhost:5173/waleed-eltantawy";
