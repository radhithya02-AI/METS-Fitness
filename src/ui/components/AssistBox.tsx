"use client";

import { useState } from "react";
import type { AppError, Result } from "@/domain/result";
import { Button, Field, inputClass } from "./form";

type Props<T> = {
  id: string;
  label: string;
  placeholder: string;
  /** Sends the text; on success the caller puts the result into its form. */
  run: (text: string) => Promise<Result<T>>;
  onResult: (value: T) => void;
  /** What to check before saving, shown after a result. */
  note: (value: T) => string;
};

/**
 * Describe-it-in-words box above a log form. The result only fills the form; nothing is saved until
 * the user presses Save, so every assistant result is confirmed by the user.
 */
export function AssistBox<T>({ id, label, placeholder, run, onResult, note }: Props<T>) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [last, setLast] = useState<T | null>(null);

  async function submit() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    const r = await run(text);
    setBusy(false);
    if (r.ok) {
      setText("");
      setLast(r.value);
      onResult(r.value);
    } else setError(r.error);
  }

  return (
    <div className="space-y-2 rounded-2xl border border-dashed border-line p-4">
      <Field id={id} label={label} hint="Fills the form below for you to check. Nothing is saved until you press Save.">
        {(p) => (
          <textarea
            {...p}
            rows={2}
            maxLength={500}
            className={`${inputClass} py-2`}
            placeholder={placeholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter fills the form; Shift+Enter adds a line. It never submits the surrounding form.
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void submit();
              }
            }}
          />
        )}
      </Field>
      <Button onClick={submit} disabled={busy || !text.trim()} aria-busy={busy}>
        {busy ? "Reading…" : "Fill from text"}
      </Button>
      <div aria-live="polite" className="space-y-1 text-sm">
        {error && <p className="text-danger">{error.message}</p>}
        {!error && last !== null && <p className="rounded-lg bg-surface-2 px-3 py-2">{note(last)}</p>}
      </div>
    </div>
  );
}
