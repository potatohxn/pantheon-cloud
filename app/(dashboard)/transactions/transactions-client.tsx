"use client"

import {
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react"
import { formatInTimeZone } from "date-fns-tz"
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Gamepad2,
  ListChecks,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  UserRound,
  Users,
  X,
} from "lucide-react"
import { NUM, useC } from "@/lib/design/palette"
import { formatAmount } from "@/lib/format-amount"
import { TransactionDetailModal } from "@/components/transactions/transaction-detail-modal"
import { searchPlayers } from "@/lib/player-search"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { usePusher } from "@/lib/pusher-client"
import { channels, events } from "@/lib/pusher-events"
import type { TransactionChangedPayload } from "@/lib/pusher-events"
import { fetchTransactions } from "./actions"
import type { ListScope, TxStatus, TxType } from "./transaction-list-query"

// Canonical grid for transaction cards — square, dense, scannable.
const TX_GRID =
  "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-8"

export type FilterOption = { id: string; name: string; subtitle?: string }

export type FilterOptions = {
  games: FilterOption[]
  pages: FilterOption[]
  staff: FilterOption[]
}

export type TxRow = {
  id: string
  type: string
  status: string
  isRedeposit: boolean
  amount: number
  playerName: string
  agentUsername: string
  createdAt: string
  gameId?: string | null
  gameName?: string | null
}

// All filter state lives here (no URL). Sent to the server action on change.
type FilterState = {
  type: TxType
  status: TxStatus
  playerId: string | null
  gameId: string | null
  facebookPageId: string | null
  staffId: string | null
}

const TYPE_OPTIONS: { id: TxType; name: string }[] = [
  { id: "all", name: "All" },
  { id: "DEPOSIT", name: "Deposit" },
  { id: "REDEEM", name: "Redeem" },
]

// Status options are type-specific. Type "All" (the combined view) has no
// shared status set, so it shows none.
function statusOptionsFor(
  scope: ListScope,
  type: TxType,
): { id: TxStatus; name: string }[] {
  if (scope === "DEPOSIT" || type === "DEPOSIT") {
    return [
      { id: "all", name: "All" },
      { id: "COMPLETED", name: "Completed" },
      { id: "REDEPOSIT", name: "ReDeposit" },
      { id: "CANCELLED", name: "Cancelled" },
    ]
  }
  if (scope === "REDEEM" || type === "REDEEM") {
    return [
      { id: "all", name: "All" },
      { id: "PENDING", name: "Pending" },
      { id: "APPROVED", name: "Approved" },
      { id: "PAID", name: "Paid" },
      { id: "DECLINED", name: "Declined" },
    ]
  }
  return []
}

export function TransactionsClient({
  scope,
  recentTwoDaysOnly,
  title,
  subtitle,
  resultsLabel,
  filterOptions,
  defaultStaff,
  agentView = false,
  initialRows,
  initialHasMore,
  canCancelDeposits,
  realtimeEnabled,
}: {
  scope: ListScope
  recentTwoDaysOnly: boolean
  title: string
  subtitle: string
  resultsLabel: string
  filterOptions: FilterOptions
  defaultStaff: FilterOption | null
  // Agents are hard-scoped to their own transactions and whitelisted pages, so
  // the Staff and Facebook Page filters are hidden for them (the server
  // enforces both regardless of what the client sends).
  agentView?: boolean
  initialRows: TxRow[]
  initialHasMore: boolean
  canCancelDeposits: boolean
  realtimeEnabled: boolean
}) {
  const C = useC()
  const includeType = scope === "all"
  const { reconnectVersion, subscribe } = usePusher()
  const [selectedTransactionId, setSelectedTransactionId] = useState<
    string | null
  >(null)

  const [filters, setFilters] = useState<FilterState>({
    type: includeType ? "all" : scope,
    status: "all",
    playerId: null,
    gameId: null,
    facebookPageId: null,
    // Agents start scoped to themselves; the initial server query already
    // matched this, so there's no refetch flash on load.
    staffId: defaultStaff?.id ?? null,
  })
  // Selected option objects, kept for display in the dropdown triggers/headers.
  const [selected, setSelected] = useState<{
    player: FilterOption | null
    game: FilterOption | null
    page: FilterOption | null
    staff: FilterOption | null
  }>({ player: null, game: null, page: null, staff: defaultStaff })

  const [rows, setRows] = useState<TxRow[]>(initialRows)
  const [hasMore, setHasMore] = useState(initialHasMore)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [isPending, startTransition] = useTransition()
  const isFirstRun = useRef(true)
  // Bumped on every reload so a slower in-flight request (a reload or a
  // loadMore for the previous filters) can detect it's stale and discard its
  // result instead of polluting the new list.
  const reloadEpochRef = useRef(0)

  // Latest filters in a ref so the realtime handler can refetch with the
  // current selection without re-binding the Pusher channel on every change.
  const filtersRef = useRef(filters)
  filtersRef.current = filters
  // Whether the viewer has scrolled past the first page since the last reload.
  // In a ref for the same reason as filtersRef — the realtime handler needs it
  // without re-binding the channel every time the list grows.
  const hasPagedRef = useRef(false)

  // Re-run the server query from the first page with whatever filters are
  // currently selected. This is the authoritative resync: it adds rows that now
  // match and drops ones that no longer do. Reads filters through the ref so
  // its identity stays stable — the Pusher effect below must not rebind on
  // every filter change.
  const reload = useCallback(() => {
    reloadEpochRef.current += 1
    const epoch = reloadEpochRef.current
    hasPagedRef.current = false
    startTransition(async () => {
      const res = await fetchTransactions({
        scope,
        recentTwoDaysOnly,
        ...filtersRef.current,
        offset: 0,
      })
      if (epoch !== reloadEpochRef.current) return
      setRows(res.rows)
      setHasMore(res.hasMore)
    })
  }, [scope, recentTwoDaysOnly])

  // Infinite scroll: append the next page. Guarded so it never runs during a
  // reload (isPending) or while a page is already in flight.
  const loadMore = useCallback(() => {
    if (isLoadingMore || isPending || !hasMore) return
    const epoch = reloadEpochRef.current
    setIsLoadingMore(true)
    void (async () => {
      try {
        const res = await fetchTransactions({
          scope,
          recentTwoDaysOnly,
          ...filtersRef.current,
          offset: rows.length,
        })
        // Filters changed while this page was loading — discard the stale page.
        if (epoch !== reloadEpochRef.current) return
        // De-dupe by id: with offset paging, rows inserted by other staff
        // mid-scroll can shift a boundary row into the next page.
        setRows((prev) => {
          const seen = new Set(prev.map((r) => r.id))
          return [...prev, ...res.rows.filter((r) => !seen.has(r.id))]
        })
        setHasMore(res.hasMore)
        hasPagedRef.current = true
      } finally {
        setIsLoadingMore(false)
      }
    })()
  }, [scope, recentTwoDaysOnly, rows, hasMore, isLoadingMore, isPending])

  // Observe a sentinel at the end of the list; when it scrolls near the
  // viewport, load the next page. The observer reads the latest loadMore through
  // a ref kept in sync by an effect, so it isn't rebuilt on every append.
  const loadMoreRef = useRef(loadMore)
  useEffect(() => {
    loadMoreRef.current = loadMore
  }, [loadMore])
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const el = sentinelRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMoreRef.current()
      },
      { rootMargin: "600px" },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore])

  // Re-query whenever the filters change. The initial render already has its
  // server-fetched rows, so skip the first pass.
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false
      return
    }
    reload()
  }, [filters, reload])

  // Realtime: when a transaction's status changes (e.g. a deposit is cancelled
  // elsewhere), flip the matching card in place immediately for instant
  // feedback, then refetch so filters stay authoritative (a cancelled deposit
  // drops out of a "Completed" view, appears in a "Cancelled" one, etc.).
  const resyncTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!realtimeEnabled) return
    const channel = subscribe(channels.transactions)
    const handleChange = (payload: TransactionChangedPayload) => {
      setRows((current) =>
        current.map((r) =>
          r.id === payload.transactionId
            ? { ...r, status: payload.status }
            : r,
        ),
      )
      // ponytail: only resync while still on the first page. Reloading a
      // deep-scrolled list would snap it back to 100 rows on every event; the
      // in-place status flip above already covers the common case, and the
      // Refresh button / any filter change does a full resync on demand.
      if (hasPagedRef.current) return
      if (resyncTimer.current) clearTimeout(resyncTimer.current)
      resyncTimer.current = setTimeout(reload, 150)
    }
    channel?.bind(events.transactionChanged, handleChange)
    return () => {
      if (resyncTimer.current) clearTimeout(resyncTimer.current)
      channel?.unbind(events.transactionChanged, handleChange)
    }
  }, [realtimeEnabled, subscribe, reload])

  // After a dropped-then-restored connection, catch up on anything missed.
  useEffect(() => {
    if (!realtimeEnabled || reconnectVersion === 0) return
    reload()
  }, [realtimeEnabled, reconnectVersion, reload])

  const statusOptions = statusOptionsFor(scope, filters.type)

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Header */}
      <div className="flex flex-col items-center gap-1 text-center">
        <h1
          className="text-2xl font-semibold tracking-tight"
          style={{ color: C.ink }}
        >
          {title}
        </h1>
        <p className="text-sm" style={{ color: C.inkMuted }}>
          {subtitle}
        </p>
      </div>

          {/* Filters */}
          <div
            className="flex flex-col gap-3 rounded-xl border p-3 lg:flex-row lg:items-center"
            style={{ background: C.surface, borderColor: C.border }}
          >
            <div className="flex max-w-full flex-wrap items-center gap-3">
              {includeType && (
                <ChipStrip
                  items={TYPE_OPTIONS}
                  activeId={filters.type}
                  // Switching type resets status — each type has its own set.
                  onSelect={(type) =>
                    setFilters((f) => ({ ...f, type, status: "all" }))
                  }
                />
              )}
              {statusOptions.length > 0 && (
                <ChipStrip
                  items={statusOptions}
                  activeId={filters.status}
                  onSelect={(status) => setFilters((f) => ({ ...f, status }))}
                />
              )}
            </div>
            <div className="flex items-center gap-1.5 lg:ml-auto">
              <PlayerFilterDropdown
                selected={selected.player}
                onSelect={(opt) => {
                  setSelected((s) => ({ ...s, player: opt }))
                  setFilters((f) => ({ ...f, playerId: opt?.id ?? null }))
                }}
              />
              <EntityFilterDropdown
                label="Game"
                icon={<Gamepad2 className="h-4 w-4" />}
                options={filterOptions.games}
                selected={selected.game}
                onSelect={(opt) => {
                  setSelected((s) => ({ ...s, game: opt }))
                  setFilters((f) => ({ ...f, gameId: opt?.id ?? null }))
                }}
              />
              {!agentView && (
                <EntityFilterDropdown
                  label="Facebook Page"
                  icon={<FacebookIcon className="h-4 w-4" />}
                  options={filterOptions.pages}
                  selected={selected.page}
                  onSelect={(opt) => {
                    setSelected((s) => ({ ...s, page: opt }))
                    setFilters((f) => ({ ...f, facebookPageId: opt?.id ?? null }))
                  }}
                />
              )}
              {!agentView && (
                <EntityFilterDropdown
                  label="Staff"
                  icon={<Users className="h-4 w-4" />}
                  options={filterOptions.staff}
                  selected={selected.staff}
                  onSelect={(opt) => {
                    setSelected((s) => ({ ...s, staff: opt }))
                    setFilters((f) => ({ ...f, staffId: opt?.id ?? null }))
                  }}
                />
              )}
              <FilterIconButton
                icon={
                  <RefreshCw
                    className={`h-4 w-4 ${isPending ? "animate-spin" : ""}`}
                  />
                }
                active={false}
                title="Refresh"
                onClick={() => reload()}
                disabled={isPending}
              />
            </div>
          </div>

          {/* Results */}
          <div
            className="rounded-xl border p-4"
            style={{ background: C.surface, borderColor: C.border }}
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ListChecks className="h-4 w-4" style={{ color: C.inkMuted }} />
                <h2 className="text-sm font-semibold" style={{ color: C.ink }}>
                  {resultsLabel}
                </h2>
                {isPending && (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    style={{ color: C.inkSubtle }}
                  />
                )}
              </div>
            </div>

            {rows.length === 0 ? (
              <div
                className="rounded-lg border border-dashed py-16 text-center text-sm"
                style={{ borderColor: C.border, color: C.inkSubtle }}
              >
                No transactions match the current filters.
              </div>
            ) : (
              <>
                <div
                  className={`grid gap-3 transition-opacity ${TX_GRID}`}
                  style={{ opacity: isPending ? 0.55 : 1 }}
                >
                  {rows.map((t) => (
                    <TransactionCard
                      key={t.id}
                      t={t}
                      onOpen={() => setSelectedTransactionId(t.id)}
                    />
                  ))}
                </div>
                {hasMore && (
                  <div
                    ref={sentinelRef}
                    className="flex items-center justify-center py-6"
                  >
                    {isLoadingMore && (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        style={{ color: C.inkSubtle }}
                      />
                    )}
                  </div>
                )}
              </>
            )}
          </div>
      <TransactionDetailModal
        transactionId={selectedTransactionId}
        onClose={() => setSelectedTransactionId(null)}
        canCancelDeposits={canCancelDeposits}
        onChanged={reload}
      />
    </div>
  )
}

function ChipStrip<T extends string>({
  items,
  activeId,
  onSelect,
}: {
  items: { id: T; name: string }[]
  activeId: T
  onSelect: (id: T) => void
}) {
  const C = useC()
  return (
    <div
      className="inline-flex max-w-full flex-nowrap overflow-x-auto rounded-lg border p-0.5"
      style={{ borderColor: C.border, background: C.sunken }}
    >
      {items.map((it) => {
        const active = it.id === activeId
        return (
          <button
            key={it.id}
            type="button"
            onClick={() => onSelect(it.id)}
            className="rounded-md px-3 py-1.5 text-xs font-medium transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
            style={
              active
                ? {
                    background: C.elevated,
                    color: C.elevatedInk,
                    boxShadow: C.activeShadow,
                  }
                : { color: C.inkMuted, background: "transparent" }
            }
          >
            {it.name}
          </button>
        )
      })}
    </div>
  )
}

// Lucide-style outline Facebook "f". Lucide 1.x dropped brand marks, so this
// re-creates the icon with the same stroke treatment (fill:none, currentColor,
// strokeWidth 2) as the other line icons in this row.
function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  )
}

// Minimum characters before any search results are shown (no hint text — the
// list simply stays empty until reached).
const MIN_SEARCH_CHARS = 3

// Square icon-only trigger for a filter dropdown. Active state is signalled by
// the elevated fill; the selected value lives inside the popover (with hover
// tooltip on the trigger). forwardRef + prop spread so Radix's <PopoverTrigger
// asChild> can inject its ref and click handlers.
const FilterIconButton = forwardRef<
  HTMLButtonElement,
  {
    icon: React.ReactNode
    active: boolean
    title: string
  } & React.ButtonHTMLAttributes<HTMLButtonElement>
>(function FilterIconButton({ icon, active, title, ...props }, ref) {
  const C = useC()
  return (
    <button
      ref={ref}
      type="button"
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors"
      style={{
        background: active ? C.elevated : C.sunken,
        borderColor: active ? C.borderStrong : C.border,
        color: active ? C.elevatedInk : C.inkMuted,
        boxShadow: active ? C.activeShadow : undefined,
      }}
      title={title}
      aria-label={title}
      {...props}
    >
      {icon}
    </button>
  )
})

// Eyebrow label that gives each open dropdown its own identity.
function DropdownLabel({
  icon,
  label,
}: {
  icon: React.ReactNode
  label: string
}) {
  const C = useC()
  return (
    <div
      className="mb-1.5 flex items-center gap-1.5 px-1.5 pt-0.5"
      style={{ color: C.inkSubtle }}
    >
      <span className="flex h-3.5 w-3.5 items-center justify-center [&_svg]:h-3.5 [&_svg]:w-3.5">
        {icon}
      </span>
      <span className="text-[10px] font-semibold uppercase tracking-wide">
        {label}
      </span>
    </div>
  )
}

// Header shown inside an open popover when a value is already selected. Reads as
// the active selection (elevated tier) and offers a one-click Clear.
function SelectedHeader({
  name,
  subtitle,
  onClear,
}: {
  name: string
  subtitle?: string
  onClear: () => void
}) {
  const C = useC()
  return (
    <div
      className="mb-1.5 flex items-center gap-2 rounded-lg px-2.5 py-2"
      style={{
        background: C.elevated,
        color: C.elevatedInk,
        boxShadow: C.activeShadow,
      }}
    >
      <Check className="h-3.5 w-3.5 shrink-0 opacity-70" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">{name}</p>
        {subtitle && (
          <p className="truncate text-[11px] opacity-70">{subtitle}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onClear}
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-opacity hover:opacity-70"
        aria-label="Clear filter"
        title="Clear filter"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

// A single selectable row. Hover lifts a `sunken` overlay; the selected row sits
// on the `elevated` tier with the active shadow — per the surface hierarchy.
function DropdownRow({
  name,
  subtitle,
  selected,
  onClick,
}: {
  name: string
  subtitle?: string
  selected: boolean
  onClick: () => void
}) {
  const C = useC()
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors"
      style={{
        background: selected ? C.elevated : "transparent",
        color: selected ? C.elevatedInk : C.ink,
        boxShadow: selected ? C.activeShadow : undefined,
      }}
    >
      {!selected && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-lg opacity-0 transition-opacity duration-150 group-hover:opacity-100"
          style={{ background: C.sunken }}
        />
      )}
      <span className="relative z-10 min-w-0 flex-1 truncate font-medium">
        {name}
      </span>
      {subtitle && (
        <span
          className="relative z-10 shrink-0 truncate text-[11px]"
          style={{ color: selected ? C.elevatedInk : C.inkMuted, opacity: selected ? 0.7 : 1 }}
        >
          {subtitle}
        </span>
      )}
      {selected && <Check className="relative z-10 h-3.5 w-3.5 shrink-0" />}
    </button>
  )
}

// Icon-only button that opens a searchable dropdown over a preloaded list.
// Plain incremental filter (capped at 50 rows). Selecting an option (or
// clearing) fires onSelect; the parent navigates.
function EntityFilterDropdown({
  label,
  icon,
  options,
  selected,
  onSelect,
}: {
  label: string
  icon: React.ReactNode
  options: FilterOption[]
  selected: FilterOption | null
  onSelect: (option: FilterOption | null) => void
}) {
  const C = useC()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")

  const trimmed = query.trim().toLowerCase()
  const enoughChars = trimmed.length >= MIN_SEARCH_CHARS
  const matches = useMemo(() => {
    if (trimmed.length < MIN_SEARCH_CHARS) return []
    return options
      .filter((option) => option.name.toLowerCase().includes(trimmed))
      .slice(0, 50)
  }, [options, trimmed])

  const active = !!selected

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery("")
      }}
    >
      <PopoverTrigger asChild>
        <FilterIconButton
          icon={icon}
          active={active}
          title={active ? `${label}: ${selected!.name}` : `Filter by ${label}`}
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-64 rounded-xl border p-1.5 shadow-none"
        style={{
          background: C.surface,
          borderColor: C.border,
          boxShadow: C.tooltipShadow,
        }}
      >
        <DropdownLabel icon={icon} label={label} />
        {selected && (
          <SelectedHeader
            name={selected.name}
            subtitle={selected.subtitle}
            onClear={() => {
              onSelect(null)
              setOpen(false)
            }}
          />
        )}
        <div className="relative">
          <Search
            className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: C.inkSubtle }}
          />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${label.toLowerCase()}…`}
            className="h-9 w-full rounded-lg border bg-transparent pl-8 pr-3 text-xs outline-none"
            style={{ background: C.sunken, borderColor: C.border, color: C.ink }}
          />
        </div>

        {enoughChars && (
          <div className="mt-1.5 max-h-56 overflow-y-auto">
            {matches.length === 0 ? (
              <p
                className="px-2 py-6 text-center text-xs"
                style={{ color: C.inkMuted }}
              >
                No {label.toLowerCase()} found.
              </p>
            ) : (
              <div className="space-y-0.5">
                {matches.map((option) => (
                  <DropdownRow
                    key={option.id}
                    name={option.name}
                    subtitle={option.subtitle}
                    selected={selected?.id === option.id}
                    onClick={() => {
                      onSelect(option)
                      setOpen(false)
                      setQuery("")
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

// Icon-only player filter. Players can't be preloaded, so it searches the
// server (debounced), but renders with the exact same chrome as the other
// dropdowns — search box, eyebrow label, and DropdownRow results.
function PlayerFilterDropdown({
  selected,
  onSelect,
}: {
  selected: FilterOption | null
  onSelect: (option: FilterOption | null) => void
}) {
  const C = useC()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<FilterOption[]>([])
  const [isPending, startTransition] = useTransition()
  const lastQuery = useRef("")
  const active = !!selected

  const trimmed = query.trim()
  const enoughChars = trimmed.length >= MIN_SEARCH_CHARS

  useEffect(() => {
    // Results below the threshold are never rendered (gated on enoughChars),
    // so there's no need to clear them here.
    if (trimmed.length < MIN_SEARCH_CHARS) return
    const handle = setTimeout(() => {
      lastQuery.current = trimmed
      startTransition(async () => {
        const data = await searchPlayers(trimmed, { scopeAllPages: true })
        // Ignore stale responses if the query moved on.
        if (lastQuery.current !== trimmed) return
        setResults(
          data.map((p) => ({
            id: p.playerId,
            name: p.playerName,
            subtitle: p.playerUsername ? `@${p.playerUsername}` : undefined,
          })),
        )
      })
    }, 200)
    return () => clearTimeout(handle)
  }, [trimmed])

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setQuery("")
          setResults([])
        }
      }}
    >
      <PopoverTrigger asChild>
        <FilterIconButton
          icon={<UserRound className="h-4 w-4" />}
          active={active}
          title={active ? `Player: ${selected!.name}` : "Filter by player"}
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-72 rounded-xl border p-1.5 shadow-none"
        style={{
          background: C.surface,
          borderColor: C.border,
          boxShadow: C.tooltipShadow,
        }}
      >
        <DropdownLabel icon={<UserRound className="h-4 w-4" />} label="Player" />
        {selected && (
          <SelectedHeader
            name={selected.name}
            subtitle={selected.subtitle}
            onClear={() => {
              onSelect(null)
              setOpen(false)
            }}
          />
        )}
        <div className="relative">
          <Search
            className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: C.inkSubtle }}
          />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search player…"
            className="h-9 w-full rounded-lg border bg-transparent pl-8 pr-8 text-xs outline-none"
            style={{ background: C.sunken, borderColor: C.border, color: C.ink }}
          />
          {isPending && (
            <Loader2
              className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin"
              style={{ color: C.inkSubtle }}
            />
          )}
        </div>

        {enoughChars && (
          <div className="mt-1.5 max-h-56 overflow-y-auto">
            {results.length === 0 ? (
              <p
                className="px-2 py-6 text-center text-xs"
                style={{ color: C.inkMuted }}
              >
                {isPending ? "Searching…" : "No players found."}
              </p>
            ) : (
              <div className="space-y-0.5">
                {results.map((option) => (
                  <DropdownRow
                    key={option.id}
                    name={option.name}
                    subtitle={option.subtitle}
                    selected={selected?.id === option.id}
                    onClick={() => {
                      onSelect(option)
                      setOpen(false)
                      setQuery("")
                      setResults([])
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

type CardCtx = {
  isDeposit: boolean
  voided: boolean
  amountColor: string
  time: string
  date: string
  amount: string
  statusLabel: string
  statusColor: string
  typeLabel: string
  typeColor: string
}

// Map DB status → human label per type.
// Deposit: COMPLETED→Completed, CANCELLED→Cancelled
// Redeem:  PAID→Paid,           DECLINED→Declined
function useCardCtx(t: TxRow): CardCtx {
  const C = useC()
  const isDeposit = t.type === "DEPOSIT"
  const isActiveRedeposit = isDeposit && t.isRedeposit && t.status === "COMPLETED"
  const voided =
    (isDeposit && t.status === "CANCELLED") ||
    (!isDeposit && t.status === "DECLINED")
  const amountColor = voided ? C.inkSubtle : isDeposit ? C.pos : C.neg
  const typeColor = isDeposit ? C.pos : C.neg
  const typeLabel = isDeposit ? "Deposit" : "Redeem"

  let statusLabel: string = t.status
  if (isDeposit) {
    if (isActiveRedeposit) statusLabel = "ReDeposit"
    else if (t.status === "COMPLETED") statusLabel = "Completed"
    else if (t.status === "CANCELLED") statusLabel = "Cancelled"
    else if (t.status === "PENDING") statusLabel = "Pending"
    else if (t.status === "APPROVED") statusLabel = "Approved"
  } else {
    if (t.status === "PAID") statusLabel = "Paid"
    else if (t.status === "DECLINED") statusLabel = "Declined"
    else if (t.status === "PENDING") statusLabel = "Pending"
    else if (t.status === "APPROVED") statusLabel = "Approved"
  }

  const statusColor =
    t.status === "COMPLETED" || t.status === "PAID"
      ? C.pos
      : t.status === "DECLINED" || t.status === "CANCELLED"
        ? C.neg
        : t.status === "APPROVED"
          ? C.inkMuted
          : C.inkSubtle

  const createdAt = new Date(t.createdAt)
  const date = formatInTimeZone(createdAt, "Asia/Dhaka", "d MMM yyyy")
  const time = formatInTimeZone(createdAt, "Asia/Dhaka", "h:mm a")
  const amount = formatAmount(t.amount)
  return {
    isDeposit,
    voided,
    amountColor,
    time,
    date,
    amount,
    statusLabel,
    statusColor,
    typeLabel,
    typeColor,
  }
}

// Canonical transaction card — reuse it rather than building a new card shape.
// Square aspect, hairline border, centered. Silver-chip arrow as type indicator
// (ArrowDownLeft for deposits, RotateCcw for redeposits, ArrowUpRight for
// redeems). Status is a
// color-coded dot in the top-right corner only (no text — hover for label).
export function TransactionCard({
  t,
  onOpen,
  showDate = false,
  showStatusLabel = false,
}: {
  t: TxRow
  onOpen?: () => void
  showDate?: boolean
  showStatusLabel?: boolean
}) {
  const C = useC()
  const {
    isDeposit,
    voided,
    amountColor,
    date,
    time,
    amount,
    statusColor,
    statusLabel,
    typeLabel,
    typeColor,
  } = useCardCtx(t)
  // ReDeposit reuses the deposit's green chip but swaps the straight arrow for a
  // return-loop glyph — money went out (redeem) and came back in.
  const isReDeposit = isDeposit && statusLabel === "ReDeposit"
  const Icon = isReDeposit ? RotateCcw : isDeposit ? ArrowDownLeft : ArrowUpRight
  const statusDisplayLabel = isDeposit
    ? statusLabel === "ReDeposit"
      ? statusLabel
      : typeLabel
    : `${typeLabel} - ${statusLabel}`
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex aspect-square flex-col items-center justify-center rounded-xl border p-3 text-center transition-all duration-150 ease-out hover:-translate-y-px focus-visible:-translate-y-px focus-visible:outline-none"
      style={{
        background: "var(--tx-card-bg)",
        borderColor: "var(--tx-card-border)",
        boxShadow: C.cardShadow,
        ["--tx-card-bg" as string]: C.surface,
        ["--tx-card-border" as string]: C.borderStrong,
        ["--tx-card-hover-bg" as string]: C.sunken,
        ["--tx-card-hover-border" as string]: C.inkSubtle,
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{
          background: "var(--tx-card-hover-bg)",
          boxShadow: `inset 0 0 0 1px var(--tx-card-hover-border), ${C.activeShadow}`,
        }}
      />

      {/* Color-coded status dot — top-right corner */}
      <span
        className="absolute right-2.5 top-2.5 z-10 h-2 w-2 rounded-full"
        style={{ background: isReDeposit ? C.ink : statusColor }}
        title={statusLabel}
      />

      {/* Silver-chip type icon */}
      <span
        className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full"
        style={{
          background: C.elevated,
          color: voided ? C.inkSubtle : isReDeposit ? C.elevatedInk : typeColor,
          boxShadow: C.activeShadow,
        }}
      >
        <Icon className="h-4 w-4" />
      </span>

      <p
        className={`relative z-10 mt-2 text-lg tracking-tight ${NUM}`}
        style={{
          color: amountColor,
          textDecoration: voided ? "line-through" : undefined,
        }}
      >
        {amount}
      </p>
      <p
        className="relative z-10 mt-1 w-full max-w-full truncate text-xs"
        style={{ color: voided ? C.inkMuted : C.ink }}
        title={showStatusLabel ? statusDisplayLabel : t.playerName}
      >
        {showStatusLabel ? statusDisplayLabel : t.playerName}
      </p>
      <div
        className="relative z-10 mt-1 text-[10px] tabular-nums"
        style={{ color: C.inkSubtle }}
      >
        {showDate && <p>{date}</p>}
        <p>{time}</p>
      </div>
    </button>
  )
}
