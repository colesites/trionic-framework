import type { FormEventHandler, FormHTMLAttributes } from "react";
export type FormActionResult = unknown;
export type FormActionHandler = (formData: FormData) => Promise<FormActionResult> | FormActionResult;
export interface TrionicFormProps extends Omit<FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit"> {
    action?: string | FormActionHandler;
    enhance?: boolean;
    validate?: (formData: FormData) => string[];
    onResult?: (result: FormActionResult, response?: Response) => void;
    onSubmit?: FormEventHandler<HTMLFormElement>;
}
export declare function Form(props: TrionicFormProps): import("react/jsx-runtime").JSX.Element;
