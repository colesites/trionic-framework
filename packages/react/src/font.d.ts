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
export declare function font(options: FontOptions): FontDefinition;
