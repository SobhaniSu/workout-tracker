"use client";

// A ListGroup that shows its first rows and a "Show all" button for the
// rest. Rows are rendered on the server and passed as children.
import { Children, useState } from "react";
import { ListGroup } from "./list";

export function ShowMore({
  initial,
  moreLabel,
  children,
}: {
  initial: number;
  /** "Show all 23 records" */
  moreLabel: string;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const rows = Children.toArray(children);

  return (
    <ListGroup>
      {expanded ? rows : rows.slice(0, initial)}
      {!expanded && rows.length > initial && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="w-full border-t border-border px-4 py-3 text-sm font-medium text-accent hover:bg-surface-2/60"
        >
          {moreLabel}
        </button>
      )}
    </ListGroup>
  );
}
