import type { AnchorHTMLAttributes } from "react";
export interface TrionicLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
    href: string;
    replace?: boolean;
    scroll?: boolean;
    prefetch?: boolean;
}
export declare function Link(props: TrionicLinkProps): import("react/jsx-runtime").JSX.Element;
