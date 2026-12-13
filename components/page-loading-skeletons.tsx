import { cn } from "@/lib/utils"

const cardWidths = ["w-24", "w-20", "w-28", "w-16"]
const rowWidths = ["w-40", "w-28", "w-36", "w-24", "w-32"]

function SkeletonPage({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      aria-label="Loading page"
      aria-live="polite"
      className={cn("mx-auto w-full animate-pulse space-y-6", className)}
    >
      {children}
    </div>
  )
}

function SkeletonHeader({
  centered = false,
}: {
  centered?: boolean
}) {
  return (
    <div className={cn("space-y-2", centered && "flex flex-col items-center")}>
      <div className="h-7 w-48 rounded-md bg-muted" />
      <div className="h-4 w-72 max-w-full rounded-md bg-muted/70" />
    </div>
  )
}

function MetricCards({
  count = 4,
}: {
  count?: number
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="rounded-xl border bg-card p-4"
        >
          <div className="h-3 w-20 rounded bg-muted/70" />
          <div
            className={cn(
              "mt-4 h-7 rounded bg-muted",
              cardWidths[index % cardWidths.length],
            )}
          />
        </div>
      ))}
    </div>
  )
}

function ResultRows({
  count = 5,
}: {
  count?: number
}) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="flex items-center gap-3 rounded-lg border p-3"
        >
          <div className="h-10 w-10 shrink-0 rounded-md bg-muted" />
          <div className="min-w-0 flex-1 space-y-2">
            <div
              className={cn(
                "h-4 max-w-full rounded bg-muted",
                rowWidths[index % rowWidths.length],
              )}
            />
            <div className="h-3 w-24 rounded bg-muted/70" />
          </div>
          <div className="h-6 w-16 rounded-full bg-muted/70" />
        </div>
      ))}
    </div>
  )
}

function ResultGrid({
  count = 8,
}: {
  count?: number
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-8">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="rounded-xl border bg-card p-3"
        >
          <div className="h-8 w-8 rounded-md bg-muted" />
          <div className="mt-4 h-4 w-20 rounded bg-muted" />
          <div className="mt-2 h-3 w-14 rounded bg-muted/70" />
        </div>
      ))}
    </div>
  )
}

export function DashboardHomeSkeleton() {
  return (
    <SkeletonPage className="max-w-6xl space-y-5">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-muted" />
          <div className="h-8 w-64 max-w-full rounded-md bg-muted" />
        </div>
        <div className="h-4 w-40 rounded bg-muted/70" />
      </div>

      {Array.from({ length: 3 }).map((_, rowIndex) => (
        <div key={rowIndex} className="grid gap-3 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, cardIndex) => (
            <div
              key={cardIndex}
              className="rounded-xl border bg-card p-5"
            >
              <div className="h-9 w-9 rounded-lg bg-muted" />
              <div className="mt-5 h-4 w-28 rounded bg-muted" />
              <div className="mt-2 h-3 w-40 max-w-full rounded bg-muted/70" />
            </div>
          ))}
        </div>
      ))}
    </SkeletonPage>
  )
}

export function CollectionPageSkeleton() {
  return (
    <SkeletonPage className="max-w-[1400px]">
      <SkeletonHeader centered />

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
        <div className="h-8 w-48 rounded-lg bg-muted" />
        <div className="h-8 w-36 rounded-lg bg-muted/70" />
        <div className="ml-auto h-8 w-44 rounded-lg bg-muted/70" />
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="h-5 w-32 rounded bg-muted" />
          <div className="h-8 w-28 rounded-md bg-muted/70" />
        </div>
        <ResultGrid />
      </div>
    </SkeletonPage>
  )
}

export function QueuePageSkeleton() {
  return (
    <SkeletonPage className="max-w-[1400px]">
      <SkeletonHeader centered />

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
        <div className="h-8 w-52 rounded-lg bg-muted" />
        <div className="ml-auto h-8 w-40 rounded-lg bg-muted/70" />
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="mb-4 h-5 w-36 rounded bg-muted" />
        <ResultRows />
      </div>
    </SkeletonPage>
  )
}

export function AnalyticsPageSkeleton() {
  return (
    <SkeletonPage className="max-w-[1400px]">
      <SkeletonHeader />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3">
        <div className="h-8 w-56 rounded-lg bg-muted" />
        <div className="h-8 w-32 rounded-lg bg-muted/70" />
      </div>

      <MetricCards />

      <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
        <div className="h-72 rounded-xl border bg-card p-4">
          <div className="h-5 w-36 rounded bg-muted" />
          <div className="mt-8 h-48 rounded-lg bg-muted/70" />
        </div>
        <div className="h-72 rounded-xl border bg-card p-4">
          <div className="h-5 w-28 rounded bg-muted" />
          <div className="mx-auto mt-8 h-44 w-44 rounded-full bg-muted/70" />
        </div>
      </div>
    </SkeletonPage>
  )
}

export function FormPageSkeleton() {
  return (
    <SkeletonPage className="max-w-2xl">
      <SkeletonHeader centered />

      <div className="rounded-xl border bg-card p-4">
        <div className="space-y-5">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="space-y-2">
              <div className="h-3 w-24 rounded bg-muted/70" />
              <div className="h-10 w-full rounded-md bg-muted" />
            </div>
          ))}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <div className="h-9 w-24 rounded-md bg-muted/70" />
          <div className="h-9 w-28 rounded-md bg-muted" />
        </div>
      </div>
    </SkeletonPage>
  )
}

export function TransactionFormPageSkeleton() {
  return (
    <SkeletonPage className="flex max-w-2xl flex-col items-center">
      <SkeletonHeader centered />

      <div className="w-full space-y-4">
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center gap-2 border-b px-4 py-3">
            <div className="h-3 w-4 rounded bg-muted/70" />
            <div className="h-4 w-36 rounded bg-muted" />
          </div>
          <div className="space-y-1.5 p-4">
            <div className="h-3 w-24 rounded bg-muted/70" />
            <div className="flex flex-wrap justify-center gap-2">
              {["w-24", "w-28", "w-20", "w-28", "w-24"].map(
                (width, index) => (
                  <div
                    key={index}
                    className={cn("h-7 rounded-lg bg-muted", width)}
                  />
                ),
              )}
            </div>
          </div>
        </div>
      </div>
    </SkeletonPage>
  )
}

export function SearchPageSkeleton() {
  return (
    <SkeletonPage className="max-w-4xl space-y-4">
      <SkeletonHeader centered />

      <div className="rounded-xl border bg-card p-4">
        <div className="mx-auto h-4 w-52 rounded bg-muted" />
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="h-7 w-24 rounded-full bg-muted/70" />
          ))}
        </div>
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="mb-4 h-5 w-40 rounded bg-muted" />
        <div className="h-10 w-full rounded-md bg-muted" />
      </div>
    </SkeletonPage>
  )
}

export function ProfilePageSkeleton() {
  return (
    <SkeletonPage className="max-w-[1400px]">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4">
        <div className="flex items-center gap-4">
          <div className="h-10 w-10 rounded-lg bg-muted" />
          <div className="space-y-2">
            <div className="h-6 w-44 rounded bg-muted" />
            <div className="h-4 w-28 rounded bg-muted/70" />
          </div>
        </div>
        <div className="h-10 w-40 rounded-lg bg-muted/70" />
      </div>

      <MetricCards count={3} />

      <div className="rounded-xl border bg-card p-4">
        <div className="mb-4 h-5 w-36 rounded bg-muted" />
        <ResultRows count={6} />
      </div>
    </SkeletonPage>
  )
}

export function TablePageSkeleton() {
  return (
    <SkeletonPage className="max-w-[1400px]">
      <SkeletonHeader />

      <div className="flex items-center justify-between gap-3">
        <div className="h-8 w-32 rounded-md bg-muted" />
        <div className="h-9 w-28 rounded-md bg-muted/70" />
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="grid grid-cols-6 gap-3 border-b p-4">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-3 rounded bg-muted/70" />
          ))}
        </div>
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="grid grid-cols-6 gap-3 border-b p-4 last:border-b-0">
            {Array.from({ length: 6 }).map((__, cellIndex) => (
              <div
                key={cellIndex}
                className={cn(
                  "h-4 rounded bg-muted",
                  cellIndex === 0 ? "w-28" : "w-full",
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </SkeletonPage>
  )
}

export function SelectionPageSkeleton() {
  return (
    <SkeletonPage className="max-w-6xl space-y-5">
      <SkeletonHeader centered />

      <div className="rounded-xl border bg-card p-4">
        <div className="mb-4 h-5 w-40 rounded bg-muted" />
        <div className="h-10 w-full rounded-md bg-muted" />
      </div>

      {Array.from({ length: 2 }).map((_, index) => (
        <div key={index} className="rounded-xl border bg-card p-4">
          <div className="h-5 w-44 rounded bg-muted" />
          <div className="mt-2 h-4 w-56 rounded bg-muted/70" />
          <div className="mt-4">
            <ResultGrid count={7} />
          </div>
        </div>
      ))}
    </SkeletonPage>
  )
}

export function SettingsPageSkeleton() {
  return (
    <SkeletonPage className="max-w-[1400px]">
      <SkeletonHeader />

      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, index) => (
          <div key={index} className="rounded-xl border bg-card p-4">
            <div className="h-5 w-40 rounded bg-muted" />
            <div className="mt-5 space-y-4">
              {Array.from({ length: 4 }).map((__, rowIndex) => (
                <div key={rowIndex} className="flex items-center justify-between gap-3">
                  <div className="space-y-2">
                    <div className="h-4 w-32 rounded bg-muted" />
                    <div className="h-3 w-44 rounded bg-muted/70" />
                  </div>
                  <div className="h-8 w-20 rounded-md bg-muted/70" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </SkeletonPage>
  )
}

export function DesignBoardSkeleton() {
  return (
    <SkeletonPage className="max-w-[1400px]">
      <SkeletonHeader />

      {Array.from({ length: 2 }).map((_, sectionIndex) => (
        <div key={sectionIndex} className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="h-5 w-36 rounded bg-muted" />
            <div className="h-4 w-48 rounded bg-muted/70" />
          </div>
          {Array.from({ length: 3 }).map((__, rowIndex) => (
            <div key={rowIndex} className="rounded-xl border bg-card p-4">
              <div className="h-4 w-40 rounded bg-muted" />
              <div className="mt-3 h-16 rounded-lg bg-muted/70" />
            </div>
          ))}
        </div>
      ))}
    </SkeletonPage>
  )
}

export function AuthPageSkeleton() {
  return (
    <div
      aria-label="Loading page"
      aria-live="polite"
      className="grid min-h-svh animate-pulse md:grid-cols-2"
    >
      <div className="hidden bg-muted md:block" />
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-5">
          <div className="space-y-2">
            <div className="h-7 w-40 rounded bg-muted" />
            <div className="h-4 w-56 rounded bg-muted/70" />
          </div>
          <div className="space-y-4">
            <div className="h-10 rounded-md bg-muted" />
            <div className="h-10 rounded-md bg-muted" />
            <div className="h-10 rounded-md bg-muted/70" />
          </div>
        </div>
      </div>
    </div>
  )
}
