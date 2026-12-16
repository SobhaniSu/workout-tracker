"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Whether a page shows the app chrome (desktop sidebar, phone tab bar).
 * Sign-in stands alone: there is nowhere to go yet, and it carries the
 * wordmark itself, which the sidebar would otherwise repeat.
 */
export function hasAppChrome(pathname: string): boolean {
  return pathname !== "/signin";
}

/** The page frame. It leaves room for the sidebar and tab bar only when they show. */
export function AppMain({ children }: { children: React.ReactNode }) {
  const chrome = hasAppChrome(usePathname());

  return (
    <main className={cn("min-h-dvh", chrome && "md:pl-60")}>
      <div
        className={cn(
          "mx-auto w-full max-w-5xl px-5 pt-8 md:px-10 md:py-12",
          chrome ? "pb-28" : "pb-8",
        )}
      >
        {children}
      </div>
    </main>
  );
}
