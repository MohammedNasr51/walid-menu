import { handleDemoApiRequest, handleDemoImageUpload, isDemoMode } from "../demo/demoSandbox";
import { formatApiError, friendlyError } from "./errors";

// The deployed dashboard proxies /api through its own origin so session cookies are first party.
const API_URL = import.meta.env.PROD ? "/api" : (import.meta.env.VITE_API_URL || "http://localhost:4000/api");

export const MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB HD images

export class ApiError extends Error {
  status: number;
  code?: string;
  latest?: unknown;

  constructor(message: string, status: number, code?: string, latest?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.latest = latest;
  }
}

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function subscribeUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    try {
      listener();
    } catch {
      /* Ignore listener errors. */
    }
  }
}

export async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  if (isDemoMode()) {
    return handleDemoApiRequest<T>(path, options);
  }
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      credentials: "include",
      ...options,
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "fetch",
        ...(options?.headers || {}),
      },
    });
  } catch (reason) {
    throw new Error(friendlyError(reason, "تعذر الاتصال بالخادم. تأكد من اتصالك بالإنترنت ثم حاول مرة أخرى."));
  }

  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/login")) {
      notifyUnauthorized();
    }
    const errorPayload = await response.json().catch(() => null);
    throw new ApiError(
      formatApiError(response.status, errorPayload),
      response.status,
      typeof errorPayload?.code === "string" ? errorPayload.code : undefined,
      errorPayload?.latest,
    );
  }

  return response.status === 204 ? (null as T) : response.json();
}

export type UploadedImageResponse = {
  url: string;
  key: string;
  provider: string;
  mimeType: string;
  bytes: number;
};

export async function uploadImageFile(
  file: File,
  folder: "products" | "offers" | "branding",
): Promise<UploadedImageResponse> {
  if (isDemoMode()) {
    return handleDemoImageUpload(file, folder);
  }
  let response: Response;
  try {
    response = await fetch(`${API_URL}/dashboard/uploads/image?folder=${encodeURIComponent(folder)}`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
        "X-Requested-With": "fetch",
      },
      body: file,
    });
  } catch (reason) {
    throw new Error(friendlyError(reason, "تعذر الاتصال بالخادم لرفع الصورة. حاول مرة أخرى."));
  }

  if (!response.ok) {
    if (response.status === 401) {
      notifyUnauthorized();
    }
    const errorPayload = await response.json().catch(() => null);
    throw new ApiError(
      formatApiError(response.status, errorPayload),
      response.status,
      typeof errorPayload?.code === "string" ? errorPayload.code : undefined,
      errorPayload?.latest,
    );
  }

  return response.json();
}

export const publicMenuUrl = import.meta.env.VITE_PUBLIC_MENU_URL || "http://localhost:5173/waleed-eltantawy";
