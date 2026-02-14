"use client";

import { useEffect } from "react";
import type { ScriptHTMLAttributes } from "react";

export type ScriptStrategy = "beforeInteractive" | "afterInteractive" | "lazyOnload";

export interface ScriptProps extends Omit<ScriptHTMLAttributes<HTMLScriptElement>, "strategy"> {
  strategy?: ScriptStrategy;
}

interface ScriptDescriptor {
  src?: string;
  id?: string;
  content?: string;
  strategy?: ScriptStrategy;
  attributes?: Record<string, string | boolean | undefined>;
}

export function Script(props: ScriptProps): null {
  const { strategy = "afterInteractive", src, id, children, ...rest } = props;
  const content = typeof children === "string" ? children : undefined;

  const descriptor: ScriptDescriptor = {
    src,
    id,
    content,
    strategy,
    attributes: normalizeAttributes(rest),
  };

  if (typeof window === "undefined") {
    const globalStore = globalThis as { __TRIONIC_SCRIPTS__?: ScriptDescriptor[] };
    if (!Array.isArray(globalStore.__TRIONIC_SCRIPTS__)) {
      globalStore.__TRIONIC_SCRIPTS__ = [];
    }

    globalStore.__TRIONIC_SCRIPTS__.push(descriptor);
  }

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!src || strategy === "beforeInteractive") {
      return;
    }

    if (document.querySelector(`script[data-trionic-src=\"${CSS.escape(src)}\"]`)) {
      return;
    }

    if (strategy === "lazyOnload") {
      const onLoad = () => {
        injectScript(src, rest);
      };
      window.addEventListener("load", onLoad, { once: true });
      return () => window.removeEventListener("load", onLoad);
    }

    injectScript(src, rest);
    return undefined;
  }, [src, strategy, rest]);

  return null;
}

function injectScript(src: string, attrs: Record<string, unknown>): void {
  const script = document.createElement("script");
  script.src = src;
  script.dataset.trionicSrc = src;

  for (const [key, value] of Object.entries(attrs)) {
    if (key === "dangerouslySetInnerHTML" || key === "children") {
      continue;
    }

    if (typeof value === "boolean") {
      if (value) {
        script.setAttribute(key, "");
      }
      continue;
    }

    if (value === undefined || value === null) {
      continue;
    }

    script.setAttribute(key, String(value));
  }

  document.body.appendChild(script);
}

function normalizeAttributes(attrs: Record<string, unknown>): Record<string, string | boolean | undefined> {
  const entries = Object.entries(attrs).filter(([key]) => key !== "dangerouslySetInnerHTML" && key !== "children");
  return Object.fromEntries(entries.map(([key, value]) => [key, normalizeValue(value)]));
}

function normalizeValue(value: unknown): string | boolean | undefined {
  if (typeof value === "string" || typeof value === "boolean") {
    return value;
  }

  if (value === undefined || value === null) {
    return undefined;
  }

  return String(value);
}
