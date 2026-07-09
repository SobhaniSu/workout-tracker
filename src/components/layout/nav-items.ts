import {
  BicepsFlexed,
  ChartLine,
  ClipboardList,
  Dumbbell,
  LayoutDashboard,
  Ruler,
  Settings,
  Sparkles,
  Upload,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/workouts", label: "Workouts", icon: Dumbbell },
  { href: "/exercises", label: "Exercises", icon: BicepsFlexed },
  { href: "/templates", label: "Templates", icon: ClipboardList },
  { href: "/analytics", label: "Analytics", icon: ChartLine },
  { href: "/insights", label: "Insights", icon: Sparkles },
  { href: "/body", label: "Body", icon: Ruler },
  { href: "/import", label: "Import", icon: Upload },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** The four most-used destinations get mobile bottom-bar tabs; the rest live in "More". */
export const MOBILE_PRIMARY = NAV_ITEMS.slice(0, 4);
export const MOBILE_OVERFLOW = NAV_ITEMS.slice(4);

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
