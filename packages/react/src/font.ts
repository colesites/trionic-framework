import type { CSSProperties } from "react";

export interface FontPreloadLink {
  rel: "preload" | "stylesheet";
  href: string;
  as?: "style" | "font" | "fetch";
  type?: string;
  crossOrigin?: "anonymous" | "use-credentials";
}

export interface FontOptions {
  family: string;
  weights?: string[];
  subsets?: string[];
  display?: "auto" | "block" | "swap" | "fallback" | "optional";
}

export interface FontDefinition {
  className: string;
  style: CSSProperties;
  preloadLinks: FontPreloadLink[];
  family: string;
  weights: string[];
  subsets: string[];
}

export function font(options: FontOptions): FontDefinition {
  const weights = options.weights && options.weights.length > 0 ? options.weights : ["400"];
  const subsets = options.subsets && options.subsets.length > 0 ? options.subsets : ["latin"];
  const display = options.display ?? "swap";
  const familySlug = options.family.trim().replace(/\s+/g, "+");
  const weightQuery = weights.join(";");
  const subsetQuery = subsets.join(",");
  const cssUrl = `https://fonts.googleapis.com/css2?family=${familySlug}:wght@${weightQuery}&display=${display}&subset=${subsetQuery}`;

  const className = `nx-font-${hash(`${options.family}-${weights.join(",")}-${subsets.join(",")}`)}`;

  return {
    className,
    family: options.family,
    weights,
    subsets,
    style: {
      fontFamily: `'${options.family}', ui-sans-serif, system-ui`,
    },
    preloadLinks: [
      {
        rel: "preload",
        as: "style",
        href: `/__trionic/font?url=${encodeURIComponent(cssUrl)}`,
      },
      {
        rel: "stylesheet",
        href: `/__trionic/font?url=${encodeURIComponent(cssUrl)}`,
      },
    ],
  };
}

function hash(value: string): string {
  let acc = 0;
  for (let index = 0; index < value.length; index += 1) {
    acc = (acc << 5) - acc + value.charCodeAt(index);
    acc |= 0;
  }

  return Math.abs(acc).toString(36);
}
