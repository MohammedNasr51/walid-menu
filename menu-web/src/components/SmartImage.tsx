import { useEffect, useState, type ImgHTMLAttributes, type ReactNode } from "react";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "onError"> & {
  src?: string;
  fallback: ReactNode;
  onError?: () => void;
};

/** Renders an image with graceful fallback on missing/failed network loads (e.g. 403/404). */
export function SmartImage({ src, fallback, onError, alt = "", ...rest }: Props) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return <>{fallback}</>;
  }

  return (
    <img
      {...rest}
      src={src}
      alt={alt}
      onError={() => {
        setFailed(true);
        onError?.();
      }}
    />
  );
}
