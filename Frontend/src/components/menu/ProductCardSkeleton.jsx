import React from "react";

export default function ProductCardSkeleton() {
  return (
    <div className="rounded-3xl bg-card border border-border p-4 shadow-sm animate-pulse flex flex-col justify-between h-full">
      <div>
        <div className="h-44 rounded-2xl bg-muted mb-3.5 border border-border/60" />
        <div className="h-3 bg-muted rounded-full w-20 mb-2" />
        <div className="h-5 bg-muted rounded-lg w-3/4 mb-2" />
        <div className="space-y-1.5">
          <div className="h-3 bg-muted rounded w-full" />
          <div className="h-3 bg-muted rounded w-4/5" />
        </div>
      </div>

      <div className="flex items-center justify-between pt-3 mt-4 border-t border-border/70">
        <div className="h-6 bg-muted rounded-lg w-20" />
        <div className="h-9 bg-primary/25 rounded-xl w-28" />
      </div>
    </div>
  );
}
