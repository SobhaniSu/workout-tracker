"use client";

import { Dumbbell } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isActivePath, PRIMARY_NAV, SECONDARY_NAV, type NavItem } from "./nav-items";

function SidebarLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
        active ? "text-fg" : "text-fg-muted hover:bg-surface hover:text-fg",
      )}
    >
      {active && (
        <motion.span
          layoutId="sidebar-active"
          className="absolute inset-0 rounded-lg bg-surface-2"
          transition={{ type: "spring", bounce: 0.15, duration: 0.4 }}
        />
      )}
      <item.icon className="relative size-4" aria-hidden />
      <span className="relative">{item.label}</span>
    </Link>
  );
}

// `version` comes from the server layout, so package.json isn't bundled
// into client code.
export function Sidebar({ version }: { version: string }) {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-border bg-bg md:flex">
      <div className="flex h-16 items-center gap-2.5 px-6">
        <span className="flex size-7 items-center justify-center rounded-lg bg-accent-soft">
          <Dumbbell className="size-4 text-accent" aria-hidden />
        </span>
        <span className="text-sm font-semibold tracking-tight">Workout Tracker</span>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <div className="space-y-0.5">
          {PRIMARY_NAV.map((item) => (
            <SidebarLink key={item.href} item={item} active={isActivePath(pathname, item.href)} />
          ))}
        </div>
        <div className="mt-6 space-y-0.5 border-t border-border pt-4">
          {SECONDARY_NAV.map((item) => (
            <SidebarLink key={item.href} item={item} active={isActivePath(pathname, item.href)} />
          ))}
        </div>
      </nav>

      <div className="border-t border-border px-6 py-4">
        <p className="text-xs text-fg-subtle">v{version}</p>
      </div>
    </aside>
  );
}
