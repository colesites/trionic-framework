import type { ScriptHTMLAttributes } from "react";
export type ScriptStrategy = "beforeInteractive" | "afterInteractive" | "lazyOnload";
export interface ScriptProps extends Omit<ScriptHTMLAttributes<HTMLScriptElement>, "strategy"> {
    strategy?: ScriptStrategy;
}
export declare function Script(props: ScriptProps): null;
