"use client";

import { useState } from "react";
import type { CoachAssist } from "@/domain/assist";
import { assist } from "../api-client";
import { Button, inputClass } from "../components/form";
import { ErrorState, Skeleton } from "../components/states";
import { fromResult, type RequestState } from "../request-state";
import { fmt } from "../forms";
import { useAssistStatus } from "../use-assist-status";

type State = { status: "idle" } | RequestState<CoachAssist>;

/** On-demand tip from the coach. Every number in it comes from the facts listed under the reply. */
export function CoachCard({ date }: { date: string }) {
  const [question, setQuestion] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });
  const ai = useAssistStatus();

  async function ask() {
    setState({ status: "loading" });
    setState(fromResult(await assist.coach(date, question.trim() || undefined)));
  }

  return (
    <section className="@container rounded-2xl border border-line bg-surface p-4 sm:col-span-2 sm:p-5 xl:col-span-4" aria-busy={state.status === "loading"}>
      <h2 className="mb-3 text-sm font-medium text-muted">Coach</h2>
      {ai.status === "loading" ? (
        <Skeleton />
      ) : ai.status === "success" && !ai.data.coach ? (
        <p className="text-sm text-muted">Coach tips are off until a model key is set on the server. Everything above works without them.</p>
      ) : (
        <>
          <form
            className="flex flex-col gap-2 @md:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              void ask();
            }}
          >
            <label htmlFor="coach-q" className="sr-only">
              Question for the coach (optional)
            </label>
            <input id="coach-q" className={inputClass} maxLength={300} placeholder="Ask about today (optional), e.g. How's my protein?" value={question} onChange={(e) => setQuestion(e.target.value)} />
            <Button type="submit" variant="primary" disabled={state.status === "loading"} className="shrink-0">
              {state.status === "loading" ? "Thinking…" : "Get a tip"}
            </Button>
          </form>
          <div aria-live="polite" className="mt-3">
            {state.status === "idle" && <p className="text-sm text-muted">Tips use only what you've logged today and this week.</p>}
            {state.status === "loading" && <Skeleton />}
            {state.status === "error" && <ErrorState error={state.error} onRetry={ask} />}
            {state.status === "success" && (
              <>
                <p className="text-sm leading-relaxed">{state.data.message}</p>
                <ul className="mt-3 flex flex-wrap gap-2 text-xs text-muted" aria-label="Based on">
                  {state.data.facts.map((f) => (
                    <li key={f.id} className="rounded-full bg-surface-2 px-2.5 py-1">
                      {f.label}: {fmt(f.value)} {f.unit}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
