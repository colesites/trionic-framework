"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";

const DEFAULT_DEVICE_SIZES = [640, 768, 1024, 1280];

export interface TrionicImageLoaderArgs {
  src: string;
  width: number;
  quality: number;
}

export type TrionicImageLoader = (args: TrionicImageLoaderArgs) => string;

export interface TrionicStaticImageData {
  src: string;
  width: number;
  height: number;
  blurDataURL?: string;
}

interface SharedImageProps {
  src: string | TrionicStaticImageData;
  alt: string;
  priority?: boolean;
  quality?: number;
  placeholder?: "blur" | "empty" | false;
  sizes?: string;
  loading?: "eager" | "lazy";
  className?: string;
  style?: CSSProperties;
  fill?: boolean;
  unoptimized?: boolean;
  loader?: TrionicImageLoader;
}

type SizedImageProps = SharedImageProps & {
  fill?: false;
  width?: number;
  height?: number;
};

type FillImageProps = SharedImageProps & {
  fill: true;
  width?: number;
  height?: number;
};

export type TrionicImageProps = SizedImageProps | FillImageProps;

declare global {
  interface Window {
    __TRIONIC_IMAGE_DEVICE_SIZES?: number[];
  }

  var __TRIONIC_IMAGE_DEVICE_SIZES__: number[] | undefined;
}

export function Image(props: TrionicImageProps) {
  const {
    alt,
    priority,
    quality,
    placeholder = "blur",
    sizes,
    loading,
    className,
    style,
    fill = false,
    unoptimized = false,
    loader,
  } = props;

  const [loaded, setLoaded] = useState(false);
  const imageRef = useRef<HTMLImageElement | null>(null);

  const source = useMemo(() => resolveSource(props.src), [props.src]);
  const deviceSizes = useMemo(resolveDeviceSizes, []);
  const effectiveQuality = clamp(Math.round(quality ?? 75), 1, 100);

  const targetWidth = useMemo(() => {
    if (typeof props.width === "number" && props.width > 0) {
      return Math.max(1, Math.round(props.width));
    }

    if (source.width) {
      return source.width;
    }

    return deviceSizes[deviceSizes.length - 1] ?? 1280;
  }, [deviceSizes, props.width, source.width]);

  const targetHeight = useMemo(() => {
    if (typeof props.height === "number" && props.height > 0) {
      return Math.max(1, Math.round(props.height));
    }

    if (source.height) {
      return source.height;
    }

    return Math.max(1, Math.round(targetWidth * (9 / 16)));
  }, [props.height, source.height, targetWidth]);

  const createImageUrl = useMemo(() => {
    return (requestedWidth: number) => {
      const resolvedWidth = Math.max(1, Math.round(requestedWidth));

      if (isBypassedSource(source.src) || unoptimized) {
        return source.src;
      }

      if (loader) {
        return loader({
          src: source.src,
          width: resolvedWidth,
          quality: effectiveQuality,
        });
      }

      const params = new URLSearchParams();
      params.set("url", source.src);
      params.set("w", String(resolvedWidth));
      params.set("q", String(effectiveQuality));
      return `/__trionic/image?${params.toString()}`;
    };
  }, [effectiveQuality, loader, source.src, unoptimized]);

  const optimizedSrc = useMemo(() => createImageUrl(targetWidth), [createImageUrl, targetWidth]);

  const responsiveWidths = useMemo(() => {
    return selectResponsiveWidths(deviceSizes, targetWidth);
  }, [deviceSizes, targetWidth]);

  const srcSet = useMemo(() => {
    if (isBypassedSource(source.src) || unoptimized) {
      return undefined;
    }

    if (fill || sizes) {
      return responsiveWidths.map((widthValue) => `${createImageUrl(widthValue)} ${widthValue}w`).join(", ");
    }

    const highDensityWidth = Math.max(
      targetWidth,
      Math.min(targetWidth * 2, responsiveWidths[responsiveWidths.length - 1] ?? targetWidth * 2),
    );

    if (highDensityWidth === targetWidth) {
      return `${createImageUrl(targetWidth)} 1x`;
    }

    return `${createImageUrl(targetWidth)} 1x, ${createImageUrl(highDensityWidth)} 2x`;
  }, [createImageUrl, fill, responsiveWidths, sizes, source.src, targetWidth, unoptimized]);

  const resolvedSizes = sizes ?? (fill ? "100vw" : undefined);
  const fallbackBlurDataUrl = useMemo(() => source.blurDataURL ?? createFallbackBlurDataURL(targetWidth, targetHeight), [source.blurDataURL, targetHeight, targetWidth]);

  useEffect(() => {
    setLoaded(false);

    const image = imageRef.current;
    if (!image) {
      return;
    }

    // SSR can finish image download before hydration wires onLoad.
    if (image.complete && image.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [optimizedSrc]);

  const shouldBlur = placeholder !== "empty" && placeholder !== false && !loaded;

  return (
    <img
      ref={imageRef}
      src={optimizedSrc}
      srcSet={srcSet}
      sizes={resolvedSizes}
      width={fill ? undefined : targetWidth}
      height={fill ? undefined : targetHeight}
      alt={alt}
      loading={priority ? "eager" : loading ?? "lazy"}
      decoding={priority ? "sync" : "async"}
      fetchPriority={priority ? "high" : undefined}
      className={className}
      onLoad={() => setLoaded(true)}
      onError={() => setLoaded(true)}
      style={{
        ...(fill
          ? {
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
            }
          : {}),
        ...style,
        transition: "filter 180ms ease, opacity 180ms ease",
        filter: shouldBlur ? "blur(12px)" : "none",
        backgroundImage: shouldBlur ? `url(${fallbackBlurDataUrl})` : undefined,
        backgroundSize: shouldBlur ? "cover" : undefined,
        backgroundPosition: shouldBlur ? "center" : undefined,
        backgroundRepeat: shouldBlur ? "no-repeat" : undefined,
        opacity: loaded ? 1 : 0.92,
      }}
    />
  );
}

function resolveSource(input: string | TrionicStaticImageData): {
  src: string;
  width?: number;
  height?: number;
  blurDataURL?: string;
} {
  if (typeof input === "string") {
    return { src: input };
  }

  return {
    src: input.src,
    width: input.width,
    height: input.height,
    blurDataURL: input.blurDataURL,
  };
}

function resolveDeviceSizes(): number[] {
  const fromWindow = typeof window !== "undefined" ? window.__TRIONIC_IMAGE_DEVICE_SIZES : undefined;
  const fromServerGlobal = typeof globalThis.__TRIONIC_IMAGE_DEVICE_SIZES__ !== "undefined" ? globalThis.__TRIONIC_IMAGE_DEVICE_SIZES__ : undefined;
  const candidate = fromWindow ?? fromServerGlobal ?? DEFAULT_DEVICE_SIZES;

  const normalized = [...new Set(candidate.map((item) => Math.max(1, Math.round(item))).filter((item) => Number.isFinite(item)))].sort(
    (a, b) => a - b,
  );

  return normalized.length > 0 ? normalized : DEFAULT_DEVICE_SIZES;
}

function selectResponsiveWidths(deviceSizes: number[], requestedWidth: number): number[] {
  const candidates = [...deviceSizes, requestedWidth, requestedWidth * 2];
  const normalized = [...new Set(candidates.map((value) => Math.max(1, Math.round(value))).filter((value) => Number.isFinite(value)))].sort(
    (a, b) => a - b,
  );

  return normalized.length > 0 ? normalized : [requestedWidth];
}

function isBypassedSource(src: string): boolean {
  return src.startsWith("data:") || src.startsWith("blob:");
}

function createFallbackBlurDataURL(width: number, height: number): string {
  const safeWidth = Math.max(width, 1);
  const safeHeight = Math.max(height, 1);
  const ratio = safeWidth / safeHeight;
  const svgWidth = Math.max(8, Math.min(64, Math.round(ratio * 16)));
  const svgHeight = 16;

  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${svgWidth} ${svgHeight}' preserveAspectRatio='none'><defs><linearGradient id='trionic-blur' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#eef2f6'/><stop offset='100%' stop-color='#e2e8f0'/></linearGradient></defs><rect width='100%' height='100%' fill='url(#trionic-blur)'/></svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
