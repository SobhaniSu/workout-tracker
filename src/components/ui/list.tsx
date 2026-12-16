import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

// Inset-grouped lists (the "quiet lists" design, v1.2): a quiet label above
// one rounded group whose rows are separated by hairlines — instead of one
// bordered card per item.

export function ListSection({
  id,
  title,
  action,
  className,
  children,
}: {
  /** Anchor target, e.g. /insights#insights. */
  id?: string;
  title?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={cn("mb-7 scroll-mt-6", className)}>
      {(title || action) && (
        <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
          {title && <h2 className="text-[0.8125rem] font-medium text-fg-muted">{title}</h2>}
          {action && <div className="text-[0.8125rem] text-fg-muted">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function ListGroup({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("overflow-hidden rounded-card bg-surface", className)} {...props} />;
}

const ICON_TONES = {
  neutral: "bg-surface-2 text-fg-muted",
  positive: "bg-success-soft text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-danger/10 text-danger",
  // Porphyry is for a record moment (a new best), never a standing best.
  record: "bg-record text-on-record",
} as const;

export type ListIconTone = keyof typeof ICON_TONES;

export function ListRow({
  href,
  download,
  onClick,
  submit,
  icon: Icon,
  leading,
  tone = "neutral",
  title,
  subtitle,
  trailing,
  chevron,
}: {
  href?: string;
  /** A file download (plain <a>, never prefetched) instead of a page link. */
  download?: boolean;
  /** A row that acts in place (a button) instead of navigating. */
  onClick?: () => void;
  /** Submits the surrounding <form> (e.g. a server action). */
  submit?: boolean;
  icon?: LucideIcon;
  /** Custom 2rem-wide leading element (e.g. a date column) instead of an icon. */
  leading?: React.ReactNode;
  tone?: ListIconTone;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  /** Defaults to shown for page links and buttons. */
  chevron?: boolean;
}) {
  const content = (
    <>
      {Icon && (
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-lg",
            ICON_TONES[tone],
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
      )}
      {!Icon && leading && <span className="flex w-8 shrink-0 justify-center">{leading}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] leading-snug">{title}</span>
        {subtitle && (
          <span className="mt-0.5 block text-[0.8125rem] leading-snug text-fg-muted">
            {subtitle}
          </span>
        )}
      </span>
      {trailing}
      {(chevron ?? Boolean((href && !download) || onClick)) && (
        <ChevronRight className="size-4 shrink-0 text-fg-subtle" aria-hidden />
      )}
    </>
  );

  // Hairline between rows, inset to where the text starts (iOS style).
  const className = cn(
    "relative flex min-h-12 items-center gap-3 px-4 py-3",
    "before:absolute before:top-0 before:right-0 before:h-px before:bg-border first:before:hidden",
    Icon || leading ? "before:left-15" : "before:left-4",
  );

  const interactive = "transition-colors hover:bg-surface-2/60 active:bg-surface-2";
  if (href && download) {
    return (
      <a href={href} download className={cn(className, interactive)}>
        {content}
      </a>
    );
  }
  if (href) {
    return (
      <Link href={href} className={cn(className, interactive)}>
        {content}
      </Link>
    );
  }
  if (onClick || submit) {
    return (
      <button
        type={submit ? "submit" : "button"}
        onClick={onClick}
        className={cn(className, interactive, "w-full text-left")}
      >
        {content}
      </button>
    );
  }
  return <div className={className}>{content}</div>;
}
