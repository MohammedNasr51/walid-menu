export type OptimizeFolder = "products" | "offers" | "branding";

const MAX_EDGE_BY_FOLDER: Record<OptimizeFolder, number> = {
  products: 1600,
  offers: 1600,
  branding: 512,
};

/**
 * Downscales oversized camera photos to crisp retina HD dimensions and encodes
 * as high-quality WebP (quality 0.86) before uploading to Cloudflare R2.
 * Preserves GIFs and falls back cleanly if the browser cannot encode WebP.
 */
export async function optimizeImageForUpload(
  file: File,
  folder: OptimizeFolder,
): Promise<{ file: File; optimized: boolean; savedBytes: number }> {
  const mime = file.type.toLowerCase();
  if (mime === "image/gif" || typeof document === "undefined") {
    return { file, optimized: false, savedBytes: 0 };
  }

  const maxEdge = MAX_EDGE_BY_FOLDER[folder] ?? 1600;

  try {
    let width = 0;
    let height = 0;
    let source: CanvasImageSource;
    let cleanup = () => {};

    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      source = bitmap;
      cleanup = () => bitmap.close();
    } else {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = objectUrl;
        });
        width = img.naturalWidth;
        height = img.naturalHeight;
        source = img;
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }

    try {
      if (!width || !height) {
        return { file, optimized: false, savedBytes: 0 };
      }

      const largest = Math.max(width, height);
      const scale = largest > maxEdge ? maxEdge / largest : 1;
      const targetWidth = Math.max(1, Math.round(width * scale));
      const targetHeight = Math.max(1, Math.round(height * scale));

      // Skip re-encoding already compact WebP/AVIF files within target bounds.
      if (scale === 1 && (mime === "image/webp" || mime === "image/avif") && file.size <= 350_000) {
        return { file, optimized: false, savedBytes: 0 };
      }

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return { file, optimized: false, savedBytes: 0 };

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.86),
      );
      if (!blob || blob.type !== "image/webp" || blob.size === 0) {
        return { file, optimized: false, savedBytes: 0 };
      }

      // Only use the optimized blob when it actually saves bytes or resized dimensions.
      if (blob.size >= file.size && scale === 1) {
        return { file, optimized: false, savedBytes: 0 };
      }

      const baseName = file.name.replace(/\.[^.]+$/, "") || folder;
      const optimizedFile = new File([blob], `${baseName}.webp`, {
        type: "image/webp",
        lastModified: Date.now(),
      });
      return {
        file: optimizedFile,
        optimized: true,
        savedBytes: Math.max(0, file.size - optimizedFile.size),
      };
    } finally {
      cleanup();
    }
  } catch {
    return { file, optimized: false, savedBytes: 0 };
  }
}
