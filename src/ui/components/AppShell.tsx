import type { ReactNode } from "react";
import { SessionRefresh } from "../auth/SessionRefresh";
import { Spotlight } from "../motion/Spotlight";
import { Logo } from "./Logo";
import { NavLinks } from "./NavLinks";

/**
 * One shell, three layouts: a floating tab bar under 640px, an icon rail from 640px, a labelled sidebar
 * from 1024px. Content cards adapt to their own width with container queries.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh sm:grid sm:grid-cols-[5.5rem_1fr] lg:grid-cols-[16rem_1fr]">
      <nav
        aria-label="Main"
        data-tabbar
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-10 rounded-[1.75rem] border border-line bg-surface/95 p-1.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.6)] sm:sticky sm:inset-auto sm:top-0 sm:h-dvh sm:rounded-none sm:border-y-0 sm:border-l-0 sm:bg-transparent sm:px-0 sm:pt-6 sm:shadow-none"
      >
        <Logo className="mb-8 hidden justify-center sm:flex lg:justify-start lg:px-6" />
        <NavLinks />
      </nav>
      <SessionRefresh />
      <Spotlight />
      <main className="mx-auto w-full max-w-6xl px-4 pb-[calc(var(--tabbar)+1.5rem)] pt-6 sm:px-6 sm:pb-12 lg:px-10 lg:pt-10">{children}</main>
    </div>
  );
}
