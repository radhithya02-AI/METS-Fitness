import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { AppError } from "@/domain/result";
import type { RequestState } from "../request-state";
import { Button, buttonClass } from "./form";
import { HueDot, stagger } from "./metric";

/** Page title in the expanded display face, with an optional mono eyebrow above it (a date, a section). */
export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="rise mb-6 lg:mb-8">
      {subtitle && <p className="eyebrow mb-2">{subtitle}</p>}
      <h1 className="font-display text-[2rem] leading-none sm:text-4xl lg:text-5xl">{title}</h1>
    </header>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line bg-surface/40 px-4 py-7 text-center text-sm text-muted">{children}</p>;
}

export function ErrorState({ error, onRetry }: { error: AppError; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 text-sm">
      <p className="text-danger">{error.message}</p>
      {error.code === "unauthorized" && (
        <a href="/signin" className={buttonClass("primary")}>
          Sign in
        </a>
      )}
      {error.retryable && (
        <Button onClick={onRetry}>Try again</Button>
      )}
    </div>
  );
}

export function Skeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      <div className="skeleton h-8 w-1/2" />
      <div className="skeleton h-4 w-3/4" />
    </div>
  );
}

/** A screen waiting for the profile (units and today's date) before it can show anything. */
export function PageLoading({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Skeleton />
    </>
  );
}

type CardProps<T> = {
  title: string;
  /** Metric hue for the title dot, e.g. "var(--color-kcal)". */
  hue?: string;
  /** Position in the page, for the staggered entrance. */
  index?: number;
  className?: string;
  /** Where to log or see more. */
  href?: string;
  /** Errors are shown once for the whole page, so a card only sees loading or data. */
  state: Exclude<RequestState<T>, { status: "error" }>;
  isEmpty: (data: T) => boolean;
  emptyText: string;
  children: (data: T) => ReactNode;
};

/** A card that always shows one of: skeleton, empty message, or content. */
export function AsyncCard<T>({ title, hue, index = 0, className = "", href, state, isEmpty, emptyText, children }: CardProps<T>) {
  return (
    <section className={`card lift rise @container p-5 ${className}`} style={stagger(index)} aria-busy={state.status === "loading"}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="eyebrow flex items-center gap-2">
          {hue && <HueDot color={hue} className="size-2" />}
          {title}
        </h2>
        {href && (
          <Link href={href} className="-my-2 -mr-2 inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-accent hover:bg-surface-2">
            Open <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {state.status === "loading" && <Skeleton />}
      {state.status === "success" && (isEmpty(state.data) ? <EmptyState>{emptyText}</EmptyState> : children(state.data))}
    </section>
  );
}
