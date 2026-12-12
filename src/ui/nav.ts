export type NavItem = { href: string; label: string; icon: "today" | "nutrition" | "training" | "progress" | "more" };

/** Primary destinations: bottom tabs on mobile, a rail on tablet, a sidebar on laptop. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Today", icon: "today" },
  { href: "/nutrition", label: "Nutrition", icon: "nutrition" },
  { href: "/training", label: "Training", icon: "training" },
  { href: "/progress", label: "Progress", icon: "progress" },
  { href: "/more", label: "More", icon: "more" },
];

export function isActive(href: string, pathname: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
