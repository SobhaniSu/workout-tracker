import {
  BicepsFlexed,
  ChartLine,
  ClipboardList,
  Dumbbell,
  House,
  Settings,
  Upload,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

/** The four tabs: the phone's bottom bar and the top of the desktop sidebar. */
export const PRIMARY_NAV: NavItem[] = [
  { href: "/", label: "Today", icon: House },
  { href: "/workouts", label: "Workouts", icon: Dumbbell },
  { href: "/exercises", label: "Exercises", icon: BicepsFlexed },
  { href: "/insights", label: "Progress", icon: ChartLine },
];

/**
 * Occasional destinations: a quieter group in the desktop sidebar; on the
 * phone they're reached from Settings (the initial button on Today).
 */
export const SECONDARY_NAV: NavItem[] = [
  { href: "/templates", label: "Templates", icon: ClipboardList },
  { href: "/import", label: "Import", icon: Upload },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
