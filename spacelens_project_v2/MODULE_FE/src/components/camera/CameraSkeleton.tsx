import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export function CameraCardSkeleton(): React.JSX.Element {
  return (
    <article className="panel camera">
      {/* 1. Top Header Skeleton */}
      <div className="camera-top">
        <div className="space-y-1.5">
          <Skeleton className="w-28 h-4 rounded" />
          <Skeleton className="w-36 h-3 rounded" />
        </div>
        <Skeleton className="w-20 h-6 rounded-md" />
      </div>

      {/* 2. Video Preview Feed Skeleton */}
      <div
        className="feed flex items-center justify-center p-4"
        style={{ background: 'var(--bg)' }}
      >
        <Skeleton className="w-full h-full rounded-lg" />
      </div>

      {/* 3. Footer Bar Skeleton */}
      <div className="camera-bottom">
        <Skeleton className="w-24 h-3.5 rounded" />
        <div className="flex items-center gap-1.5">
          <Skeleton className="w-16 h-7 rounded-md" />
          <Skeleton className="w-7 h-7 rounded-md" />
          <Skeleton className="w-7 h-7 rounded-md" />
        </div>
      </div>
    </article>
  );
}

export function CameraTableSkeleton(): React.JSX.Element {
  return (
    <div className="panel" style={{ padding: 0 }}>
      <div className="p-4 border-b border-[var(--line)] flex items-center justify-between">
        <Skeleton className="w-44 h-4 rounded" />
        <Skeleton className="w-28 h-4 rounded" />
      </div>
      <div className="divide-y divide-[var(--line)]">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Skeleton className="w-4 h-4 rounded" />
              <Skeleton className="w-20 h-6 rounded-md" />
              <div className="space-y-1.5">
                <Skeleton className="w-40 h-4 rounded" />
                <Skeleton className="w-28 h-3 rounded" />
              </div>
            </div>
            <Skeleton className="w-24 h-4 rounded hidden sm:block" />
            <Skeleton className="w-16 h-6 rounded-md" />
            <div className="flex gap-1.5">
              <Skeleton className="w-8 h-8 rounded-md" />
              <Skeleton className="w-8 h-8 rounded-md" />
              <Skeleton className="w-8 h-8 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
