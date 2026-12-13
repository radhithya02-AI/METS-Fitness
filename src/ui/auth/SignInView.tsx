"use client";

import { useState } from "react";
import type { AppError } from "@/domain/result";
import { Button, Field, FormMessages, inputClass } from "../components/form";
import { Logo } from "../components/Logo";
import { MACROS } from "../macros";
import { EnergyCore } from "../three/EnergyCore";
import { authClient, safeNext } from "./auth-client";

const auth = authClient();

/** Demo rings for the welcome screen: decoration only, no user data. */
const DEMO = [0.82, 0.68, 0.55, 0.4].map((progress, i) => ({ progress, hue: MACROS[i]!.hue }));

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
    window.location.assign(safeNext(new URLSearchParams(window.location.search).get("next"), window.location.origin));
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="mx-auto grid min-h-dvh max-w-5xl items-center gap-2 py-6 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
      <div className="rise relative mx-auto w-full max-w-[15rem] lg:max-w-md">
        <EnergyCore rings={DEMO} energy={0.7} />
      </div>
      <div className="card rise mx-auto w-full max-w-sm p-6 [--i:1] sm:p-8">
      <Logo wordmark="always" className="mb-6 flex" />
      <h1 className="font-display text-3xl leading-tight">{signUp ? "Create your account" : "Welcome back"}</h1>
      <p className="mt-2 text-sm text-muted">{signUp ? "Your logs stay private to your account." : "Sign in to pick up where you left off."}</p>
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
    </div>
  );
}
