"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, NAV_ITEMS, type NavItem } from "../nav";

const ICON_PATHS: Record<NavItem["icon"], string> = {
  today: "M4 7h16M4 7v12h16V7M4 7l2-3h12l2 3M9 12h6",
  nutrition: "M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 2-2 6 0 8v10",
  training: "M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12",
  progress: "M4 19h16M6 15l4-4 3 3 5-6",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};

export function NavLinks() {
  const pathname = usePathname();
  return (
    <ul className="flex justify-around sm:flex-col sm:justify-start sm:gap-1 sm:px-2 lg:px-3">
      {NAV_ITEMS.map((item) => {
        const active = isActive(item.href, pathname);
        return (
          <li key={item.href} className="flex-1 sm:flex-none">
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-14 min-w-11 flex-col items-center justify-center gap-1 rounded-xl px-2 text-xs font-medium transition-colors lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm ${
                active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-ink"
              }`}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 shrink-0 fill-none stroke-current" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d={ICON_PATHS[item.icon]} />
              </svg>
              <span>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
