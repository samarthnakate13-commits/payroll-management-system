import React from 'react';

/**
 * Skeleton component with soft opacity pulse (not a gradient).
 * Zero ternary operators.
 */
export default function Skeleton({
  className = 'h-6 w-full',
  rounded = 'rounded-xl',
}) {
  return (
    <div
      className={
        'bg-[#E8DCC4]/50 animate-pulse ' + rounded + ' ' + className
      }
    />
  );
}

export function SkeletonCard({ height = 'h-40', className = '' }) {
  return (
    <div
      className={
        'bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between ' +
        height + ' ' + className
      }
    >
      <div className="flex items-center justify-between mb-4">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>
      <Skeleton className="h-8 w-24 my-2" />
      <Skeleton className="h-4 w-40 mt-auto" />
    </div>
  );
}
