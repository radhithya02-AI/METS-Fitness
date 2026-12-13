import Link from "next/link";
import type { ReactNode } from "react";
import type { AppError } from "@/domain/result";
import type { RequestState } from "../request-state";

export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight lg:text-3xl">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
    </header>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</p>;
}

export function ErrorState({ error, onRetry }: { error: AppError; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 text-sm">
      <p className="text-danger">{error.message}</p>
      {error.code === "unauthorized" && (
        <a href="/signin" className="inline-flex min-h-11 items-center rounded-xl bg-accent px-4 font-medium text-white dark:text-canvas">
          Sign in
        </a>
      )}
      {error.retryable && (
        <button type="button" onClick={onRetry} className="min-h-11 rounded-xl border border-line px-4 font-medium hover:bg-surface-2">
          Try again
        </button>
      )}
    </div>
  );
}

export function Skeleton() {
  return (
    <div className="animate-pulse space-y-2" aria-hidden="true">
      <div className="h-7 w-1/2 rounded bg-surface-2" />
      <div className="h-4 w-3/4 rounded bg-surface-2" />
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
  /** Where to log or see more. */
  href?: string;
  /** Errors are shown once for the whole page, so a card only sees loading or data. */
  state: Exclude<RequestState<T>, { status: "error" }>;
  isEmpty: (data: T) => boolean;
  emptyText: string;
  children: (data: T) => ReactNode;
};

/** A card that always shows one of: skeleton, empty message, or content. */
export function AsyncCard<T>({ title, href, state, isEmpty, emptyText, children }: CardProps<T>) {
  return (
    <section className="@container rounded-2xl border border-line bg-surface p-4 sm:p-5" aria-busy={state.status === "loading"}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-muted">{title}</h2>
        {href && (
          <Link href={href} className="-my-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-accent hover:bg-surface-2">
            Open
          </Link>
        )}
      </div>
      {state.status === "loading" && <Skeleton />}
      {state.status === "success" && (isEmpty(state.data) ? <EmptyState>{emptyText}</EmptyState> : children(state.data))}
    </section>
  );
}
