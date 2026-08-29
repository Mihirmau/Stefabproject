/**
 * Skeleton placeholder components to prevent layout shift during asynchronous data fetches.
 */

export function KpiCardSkeleton() {
  return (
    <div className="card p-5">
      <div className="shimmer h-3 w-28 rounded mb-3 bg-gray-200" />
      <div className="shimmer h-7 w-20 rounded mb-2 bg-gray-200" />
      <div className="shimmer h-3 w-36 rounded bg-gray-100" />
    </div>
  );
}

export function ChartSkeleton({ height = 280 }) {
  return (
    <div className="card p-5">
      <div className="flex justify-between items-center mb-5">
        <div>
          <div className="shimmer h-4 w-40 rounded mb-1 bg-gray-200" />
          <div className="shimmer h-3 w-56 rounded bg-gray-100" />
        </div>
        <div className="shimmer h-7 w-24 rounded bg-gray-200" />
      </div>
      <div
        className="shimmer w-full rounded-xl bg-gray-100 flex items-center justify-center text-xs text-gray-400"
        style={{ height }}
      >
        Loading chart visualizer...
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }) {
  return (
    <div className="card overflow-hidden">
      <div className="p-4 border-b border-gray-100">
        <div className="shimmer h-4 w-36 rounded bg-gray-200" />
      </div>
      <div className="p-4 space-y-3">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex gap-4">
            {Array.from({ length: cols }).map((_, c) => (
              <div
                key={c}
                className="shimmer h-4 rounded bg-gray-100"
                style={{ width: `${100 / cols}%` }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-6">
      {/* Header skeleton */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <div className="shimmer h-6 w-48 rounded mb-2 bg-gray-200" />
          <div className="shimmer h-3 w-72 rounded bg-gray-100" />
        </div>
      </div>

      {/* KPI grid skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCardSkeleton />
        <KpiCardSkeleton />
        <KpiCardSkeleton />
        <KpiCardSkeleton />
      </div>

      {/* Main chart skeleton */}
      <ChartSkeleton height={320} />
    </div>
  );
}
