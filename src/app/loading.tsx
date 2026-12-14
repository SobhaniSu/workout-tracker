import { Skeleton } from "@/components/ui/skeleton";

// Instant route-level skeleton in the grouped-list anatomy (title, one
// prominent block, a labelled list), so navigation feels immediate.
export default function Loading() {
  return (
    <div className="mx-auto max-w-2xl" aria-busy="true">
      <div className="mb-6 space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-56" />
      </div>
      <Skeleton className="mb-7 h-24 w-full rounded-card" />
      <Skeleton className="mb-2 ml-1 h-3.5 w-24" />
      <div className="overflow-hidden rounded-card bg-surface">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex items-center gap-3 px-4 py-3.5">
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
