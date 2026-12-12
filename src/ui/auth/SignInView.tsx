"use client";

import { useState } from "react";
import type { AppError } from "@/domain/result";
import { Button, Field, FormMessages, inputClass } from "../components/form";
import { authClient } from "./auth-client";

const auth = authClient();

/** Only same-site paths, so the `next` parameter can't send people to another site. */
const safeNext = (next: string | null): string => (next?.startsWith("/") && !next.startsWith("//") ? next : "/");

export function SignInView() {
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const signUp = mode === "signUp";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = signUp ? await auth.signUp(form.name.trim() || form.email, form.email, form.password) : await auth.signIn(form.email, form.password);
    if (!r.ok) {
      setBusy(false);
      setError(r.error);
      return;
    }
    // A full load so the new session cookie reaches the server-side redirect check.
    window.location.assign(safeNext(new URLSearchParams(window.location.search).get("next")));
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="mx-auto max-w-sm pt-6 sm:pt-16">
      <h1 className="text-2xl font-semibold tracking-tight">{signUp ? "Create your account" : "Sign in to METS"}</h1>
      <p className="mt-1 text-sm text-muted">{signUp ? "Your logs stay private to your account." : "Welcome back."}</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        {signUp && (
          <Field id="name" label="Name">
            {(p) => <input {...p} className={inputClass} autoComplete="name" value={form.name} onChange={set("name")} />}
          </Field>
        )}
        <Field id="email" label="Email">
          {(p) => <input {...p} className={inputClass} type="email" autoComplete="email" required value={form.email} onChange={set("email")} />}
        </Field>
        <Field id="password" label="Password" hint={signUp ? "At least 10 characters." : undefined}>
          {(p) => (
            <input {...p} className={inputClass} type="password" autoComplete={signUp ? "new-password" : "current-password"} required minLength={signUp ? 10 : undefined} value={form.password} onChange={set("password")} />
          )}
        </Field>
        <FormMessages error={error} />
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? "Please wait…" : signUp ? "Create account" : "Sign in"}
        </Button>
      </form>
      <Button variant="ghost" className="mt-3 w-full" onClick={() => { setMode(signUp ? "signIn" : "signUp"); setError(null); }}>
        {signUp ? "I already have an account" : "New here? Create an account"}
      </Button>
    </div>
  );
}
