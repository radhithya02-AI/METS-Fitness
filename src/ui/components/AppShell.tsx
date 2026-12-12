import type { ReactNode } from "react";
import { SessionRefresh } from "../auth/SessionRefresh";
import { NavLinks } from "./NavLinks";

/**
 * One shell, three layouts: bottom tab bar under 640px, icon rail from 640px, labelled sidebar
 * from 1024px. Content cards adapt to their own width with container queries.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh sm:grid sm:grid-cols-[5.5rem_1fr] lg:grid-cols-[15rem_1fr]">
      <nav
        aria-label="Main"
        data-tabbar
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:sticky sm:top-0 sm:h-dvh sm:border-t-0 sm:border-r sm:pb-0 sm:pt-4"
      >
        <p className="mb-6 hidden text-center text-sm font-bold tracking-wide text-accent sm:block lg:px-6 lg:text-left lg:text-base">METS</p>
        <NavLinks />
      </nav>
      <SessionRefresh />
      <main className="mx-auto w-full max-w-6xl px-4 pb-[calc(5.5rem+1px+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pb-10 lg:px-10 lg:pt-10">{children}</main>
    </div>
  );
}
