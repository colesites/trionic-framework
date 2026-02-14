"use client";

import { useMemo, useState } from "react";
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

export function Form(props: TrionicFormProps) {
  const {
    action,
    method = "post",
    enhance = true,
    validate,
    onResult,
    onSubmit,
    children,
    ...rest
  } = props;

  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const formAction = useMemo(() => (typeof action === "string" ? action : undefined), [action]);

  return (
    <form
      {...rest}
      action={formAction}
      method={method}
      noValidate
      onSubmit={async (event) => {
        onSubmit?.(event);
        if (event.defaultPrevented || !enhance) {
          return;
        }

        const form = event.currentTarget;
        const formData = new FormData(form);

        const validationErrors = validate?.(formData) ?? [];
        setErrors(validationErrors);

        if (validationErrors.length > 0) {
          event.preventDefault();
          return;
        }

        if (!action) {
          return;
        }

        event.preventDefault();
        setSubmitting(true);

        try {
          if (typeof action === "function") {
            const result = await action(formData);
            onResult?.(result);
            return;
          }

          if (typeof action === "string") {
            const submitMethod = method.toUpperCase();
            const response = await fetch(action, {
              method: submitMethod,
              body: submitMethod === "GET" ? undefined : formData,
              headers: {
                "x-trionic-form": "1",
              },
            });

            if (response.redirected) {
              window.location.assign(response.url);
              return;
            }

            const contentType = response.headers.get("content-type") ?? "";
            const result = contentType.includes("application/json") ? await response.json() : await response.text();
            onResult?.(result, response);
          }
        } finally {
          setSubmitting(false);
        }
      }}
    >
      {errors.length > 0 ? (
        <ul style={{ color: "#b42318", marginBottom: "0.75rem" }}>
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
      <div aria-busy={submitting}>{children}</div>
    </form>
  );
}
