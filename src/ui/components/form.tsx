"use client";

import { useState, type ReactNode } from "react";
import type { AppError, Warning } from "@/domain/result";

export const inputClass =
  "min-h-12 w-full rounded-2xl border border-line bg-surface-2/60 px-4 text-base text-ink transition-[border-color,box-shadow] duration-200 placeholder:text-muted/80 hover:border-muted/50 focus:border-accent focus:shadow-[0_0_0_4px_var(--color-accent-soft)] focus:outline-none aria-[invalid=true]:border-danger";

type FieldProps = { label: string; error?: string[] | undefined; hint?: string; className?: string; children: (props: { id: string; invalid: boolean }) => ReactNode; id: string };

/** A labelled input with its validation message underneath. */
export function Field({ label, error, hint, className = "", children, id }: FieldProps) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({ id, invalid: Boolean(error?.length) })}
      {hint && !error?.length && <p className="text-xs text-muted">{hint}</p>}
      {error?.map((e) => (
        <p key={e} className="text-xs text-danger">
          {e}
        </p>
      ))}
    </div>
  );
}

const BUTTON = {
  primary: "bg-accent text-on-accent shadow-[0_10px_30px_-12px_var(--color-accent)] hover:brightness-110",
  secondary: "border border-line bg-surface-2/50 hover:border-muted/50 hover:bg-surface-2",
  danger: "border border-danger/70 text-danger hover:bg-danger/10",
  ghost: "text-muted hover:bg-surface-2 hover:text-ink",
} as const;

/** Button styling, also for links that act as buttons. */
export const buttonClass = (variant: keyof typeof BUTTON) =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-[transform,filter,background-color,border-color] duration-200 ease-(--ease-out-expo) active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${BUTTON[variant]}`;

export function Button({ variant = "secondary", className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON }) {
  return <button type="button" {...props} className={`${buttonClass(variant)} ${className}`} />;
}

/** Two taps to delete, so a stray tap never loses data and no browser dialog is needed. */
export function DeleteButton({ onConfirm, disabled, label = "Delete" }: { onConfirm: () => void; disabled?: boolean; label?: string }) {
  const [armed, setArmed] = useState(false);
  return armed ? (
    <span className="flex gap-2">
      <Button variant="danger" onClick={onConfirm} disabled={disabled}>
        Confirm {label.toLowerCase()}
      </Button>
      <Button variant="ghost" onClick={() => setArmed(false)}>
        Keep
      </Button>
    </span>
  ) : (
    <Button variant="ghost" onClick={() => setArmed(true)} disabled={disabled}>
      {label}
    </Button>
  );
}

/** Errors that aren't tied to one field, and soft warnings the server attached to a save. */
export function FormMessages({ error, warnings = [] }: { error?: AppError | null; warnings?: Warning[] }) {
  if (!error && warnings.length === 0) return null;
  return (
    <div className="space-y-1 text-sm" role={error ? "alert" : "status"}>
      {error && <p className="text-danger">{error.message}</p>}
      {warnings.map((w) => (
        <p key={w.code + (w.path ?? "")} className="rounded-2xl border border-carbs/40 bg-carbs/10 px-4 py-2.5 text-ink">
          Saved. {w.message}
        </p>
      ))}
    </div>
  );
}

/**
 * Save and Cancel for long forms. On phones the row sticks just above the bottom tab bar, so Save is
 * always reachable and never hidden behind the bar; from 640px it sits inline at the end of the form.
 */
export function FormActions({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-[var(--tabbar)] z-[5] -mx-5 -mb-5 flex flex-wrap gap-2 rounded-b-3xl border-t border-line bg-surface px-5 py-3 sm:static sm:m-0 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0">
      {children}
    </div>
  );
}

export function Card({ title, actions, children, className = "" }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card rise @container p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-lg font-bold tracking-tight">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
