"use client";

import { useEffect, useRef } from "react";
import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { prefetch as prefetchRoute } from "@trionic/runtime";

export interface TrionicLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  replace?: boolean;
  scroll?: boolean;
  prefetch?: boolean;
}

interface TrionicWindowNavigation {
  __TRIONIC_NAVIGATE?: (href: string, options?: { replace?: boolean; scroll?: boolean }) => void;
}

export function Link(props: TrionicLinkProps) {
  const {
    href,
    replace,
    scroll = true,
    prefetch = true,
    target,
    onClick,
    onMouseEnter,
    children,
    ...rest
  } = props;
  const anchorRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor || !prefetch || isExternalHref(href)) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting) {
          return;
        }

        void prefetchRoute(href);
        observer.disconnect();
      },
      {
        rootMargin: "240px",
      },
    );

    observer.observe(anchor);
    return () => observer.disconnect();
  }, [href, prefetch]);

  return (
    <a
      {...rest}
      ref={anchorRef}
      href={href}
      target={target}
      onMouseEnter={(event) => {
        onMouseEnter?.(event);
        if (prefetch && !isExternalHref(href)) {
          void prefetchRoute(href);
        }
      }}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) {
          return;
        }

        if (!shouldHandleClientNavigation(event, href, target)) {
          return;
        }

        const nav = (window as Window & TrionicWindowNavigation).__TRIONIC_NAVIGATE;
        if (typeof nav !== "function") {
          // Runtime not booted yet: fall back to native navigation.
          return;
        }

        event.preventDefault();
        nav(href, {
          replace,
          scroll,
        });
      }}
    >
      {children}
    </a>
  );
}

function isExternalHref(href: string): boolean {
  if (href.startsWith("mailto:") || href.startsWith("tel:")) {
    return true;
  }

  try {
    const url = new URL(href, window.location.origin);
    return url.origin !== window.location.origin;
  } catch {
    return true;
  }
}

function shouldHandleClientNavigation(
  event: MouseEvent<HTMLAnchorElement>,
  href: string,
  target?: string,
): boolean {
  if (target && target !== "_self") {
    return false;
  }

  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
    return false;
  }

  return !isExternalHref(href);
}
