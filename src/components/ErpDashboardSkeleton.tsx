import React from 'react';

interface ErpDashboardSkeletonProps {
  /** Render only the inner dashboard content (for Suspense boundaries inside the ERP shell). */
  contentOnly?: boolean;
}

const Bone: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`rounded-md bg-slate-200/80 dark:bg-slate-800/80 motion-safe:animate-pulse ${className}`}
  />
);

const DashboardInnerSkeleton: React.FC = () => (
  <div className="space-y-6">
    {/* Greeting & Quick Actions row */}
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div className="space-y-2">
        <Bone className="h-3.5 w-32" />
        <Bone className="h-7 w-56 sm:w-72" />
        <Bone className="h-4 w-64 sm:w-96" />
      </div>
      <div className="flex items-center gap-2.5 shrink-0">
        <Bone className="h-9 w-28 rounded-lg" />
        <Bone className="h-9 w-32 rounded-lg" />
      </div>
    </div>

    {/* 4 KPI Summary Cards */}
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <Bone className="h-3.5 w-24" />
            <Bone className="h-9 w-9 rounded-xl" />
          </div>
          <Bone className="h-7 w-28" />
          <Bone className="h-3 w-36" />
        </div>
      ))}
    </div>

    {/* Department Workflow Hub + Activity Rail */}
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div className="xl:col-span-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Bone className="h-4 w-44" />
            <Bone className="h-3 w-64" />
          </div>
          <div className="flex gap-1.5">
            <Bone className="h-7 w-14 rounded-md" />
            <Bone className="h-7 w-14 rounded-md" />
            <Bone className="h-7 w-16 rounded-md" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[var(--border-subtle)] p-4 space-y-3"
            >
              <div className="flex items-center gap-3">
                <Bone className="h-9 w-9 rounded-lg shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <Bone className="h-3.5 w-32" />
                  <Bone className="h-3 w-20" />
                </div>
              </div>
              <Bone className="h-3 w-full" />
              <div className="flex gap-2">
                <Bone className="h-6 w-20 rounded-md" />
                <Bone className="h-6 w-20 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="xl:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
        <Bone className="h-4 w-36" />
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[var(--border-subtle)] p-3.5 flex items-start gap-3"
            >
              <Bone className="h-8 w-8 rounded-lg shrink-0" />
              <div className="space-y-1.5 flex-1">
                <Bone className="h-3.5 w-3/4" />
                <Bone className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

/**
 * Structured skeleton loader matching the MinMax ERP shell and dashboard layout
 * so initial /core loads and lazy module transitions render smoothly without CLS.
 */
export const ErpDashboardSkeleton: React.FC<ErpDashboardSkeletonProps> = ({ contentOnly = false }) => {
  if (contentOnly) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading dashboard module"
        data-testid="erp-dashboard-skeleton"
      >
        <DashboardInnerSkeleton />
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading MinMax ERP workspace"
      data-testid="erp-dashboard-skeleton"
      className="min-h-screen w-full bg-[var(--surface-canvas)] flex"
    >
      {/* Desktop Sidebar Rail Skeleton */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--surface-sidebar)] p-4 gap-5">
        <div className="flex items-center gap-2.5 px-1">
          <Bone className="h-9 w-9 rounded-lg shrink-0" />
          <div className="space-y-1.5 flex-1">
            <Bone className="h-3.5 w-28" />
            <Bone className="h-2.5 w-20" />
          </div>
        </div>
        <div className="space-y-4">
          {[0, 1, 2].map((group) => (
            <div key={group} className="space-y-2">
              <Bone className="h-2.5 w-24 mx-2" />
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="flex items-center gap-2.5 px-2 py-1.5">
                  <Bone className="h-4 w-4 rounded shrink-0" />
                  <Bone className="h-3.5 w-32" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Bar Skeleton */}
        <header className="h-16 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Bone className="h-8 w-8 rounded-md lg:hidden" />
            <Bone className="h-9 w-48 sm:w-64 rounded-lg" />
          </div>
          <div className="flex items-center gap-2.5">
            <Bone className="h-8 w-20 rounded-md hidden sm:block" />
            <Bone className="h-8 w-8 rounded-full" />
            <Bone className="h-8 w-8 rounded-full" />
          </div>
        </header>

        {/* Inner Dashboard Skeleton */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <DashboardInnerSkeleton />
        </main>
      </div>
    </div>
  );
};
