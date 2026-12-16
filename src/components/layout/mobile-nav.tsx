"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { hasAppChrome } from "./app-chrome";
import { isActivePath, PRIMARY_NAV } from "./nav-items";

// Four tabs, no "More": Templates, Import and Settings are reached from the
// initial button on Today (see nav-items.ts).
export function MobileNav() {
  const pathname = usePathname();
  if (!hasAppChrome(pathname)) return null;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <div className="grid h-16 grid-cols-4">
        {PRIMARY_NAV.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium transition-colors",
                active ? "text-accent" : "text-fg-subtle",
              )}
            >
              <item.icon className="size-[1.375rem]" strokeWidth={active ? 2.1 : 1.8} aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
