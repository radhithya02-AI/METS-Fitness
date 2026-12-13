"use client";

import { ChartSpline, CircleUserRound, Dumbbell, Gauge, Salad, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, NAV_ITEMS, type NavItem } from "../nav";

const ICONS: Record<NavItem["icon"], LucideIcon> = {
  today: Gauge,
  nutrition: Salad,
  training: Dumbbell,
  progress: ChartSpline,
  more: CircleUserRound,
};

export function NavLinks() {
  const pathname = usePathname();
  return (
    <ul className="flex justify-around gap-1 sm:flex-col sm:justify-start sm:px-3 lg:px-4">
      {NAV_ITEMS.map((item) => {
        const active = isActive(item.href, pathname);
        const Icon = ICONS[item.icon];
        return (
          <li key={item.href} className="flex-1 sm:flex-none">
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`group flex min-h-14 min-w-11 flex-col items-center justify-center gap-0.5 rounded-[1.375rem] px-1 text-2xs font-semibold transition-[background-color,color,transform] duration-300 ease-(--ease-out-expo) active:scale-95 lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-2xl lg:px-4 lg:text-sm ${
                active ? "bg-accent text-on-accent shadow-[0_8px_24px_-8px_var(--color-accent)]" : "text-muted hover:bg-surface-2 hover:text-ink"
              }`}
            >
              <Icon aria-hidden="true" className="size-[1.375rem] shrink-0 transition-transform duration-300 ease-(--ease-spring) group-hover:scale-110" strokeWidth={active ? 2.25 : 1.75} />
              <span>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
