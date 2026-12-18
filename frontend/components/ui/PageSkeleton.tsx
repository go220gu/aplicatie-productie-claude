"use client";

export default function PageSkeleton() {
  return (
    <div className="ui-skeleton animate-pulse space-y-6 p-8">
      <div className="h-9 w-64 bg-slate-200 rounded-lg" />
      <div className="flex gap-4">
        <div className="h-12 flex-1 bg-slate-200 rounded-xl" />
        <div className="h-12 w-32 bg-slate-200 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 bg-slate-100 rounded-xl border border-slate-200" />
        ))}
      </div>
      <div className="space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-16 bg-slate-100 rounded-lg border border-slate-200" />
        ))}
      </div>
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="ui-skeleton animate-pulse bg-white rounded-xl border border-slate-200 p-6 space-y-4">
      <div className="h-5 w-3/4 bg-slate-200 rounded" />
      <div className="h-4 w-1/2 bg-slate-100 rounded" />
      <div className="h-4 w-full bg-slate-100 rounded" />
    </div>
  );
}
