import { useEffect, useRef, useState, type ImgHTMLAttributes, type ReactNode } from "react";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "onError"> & {
  src?: string;
  fallback: ReactNode;
  onError?: () => void;
  onLoaded?: () => void;
};

/** Renders an image with graceful fallback on missing/failed network loads (e.g. 403/404). */
export function SmartImage({ src, fallback, onError, onLoad, onLoaded, alt = "", ...rest }: Props) {
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setFailed(false);
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      onLoaded?.();
    }
  }, [src, onLoaded]);

  if (!src || failed) {
    return <>{fallback}</>;
  }

  return (
    <img
      {...rest}
      ref={imgRef}
      src={src}
      alt={alt}
      onLoad={(event) => {
        onLoaded?.();
        onLoad?.(event);
      }}
      onError={() => {
        setFailed(true);
        onError?.();
      }}
    />
  );
}
