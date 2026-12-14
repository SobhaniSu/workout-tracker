import { ChevronLeft } from "lucide-react";
import Link from "next/link";

// iOS-style "‹ Parent" link above a detail page's header.
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="-ml-2 flex items-center rounded-lg py-1 pr-2 text-[0.9375rem] text-accent hover:text-accent-hover"
    >
      <ChevronLeft className="size-5" aria-hidden />
      {label}
    </Link>
  );
}
