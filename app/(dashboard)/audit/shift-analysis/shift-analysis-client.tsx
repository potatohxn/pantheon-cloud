"use client"

import { useMemo, useState } from "react"
import {
  Clock,
  CreditCard,
  Globe,
  Gamepad2,
  BarChart3,
  SlidersHorizontal,
} from "lucide-react"
import { NUM, useC } from "@/lib/design/palette"
import { DateRangePicker } from "@/components/design/date-range-picker"
import { format } from "date-fns"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { MultiSelectFilter } from "@/components/multi-select-filter"
import type { AnalysisPreset } from "@/lib/analysis-presets"
import { PresetsControl } from "../analysis/presets-control"
import {
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
} from "recharts"
import { getShiftAnalysisData } from "@/lib/analytics"
import type { ShiftAxisRow, ShiftAnalysisData } from "@/lib/analytics"
import { formatAmount, formatCompactAmount } from "@/lib/format-amount"

const tooltipFmt = (v: unknown) =>
  typeof v === "number" ? formatAmount(v) : String(v ?? "")

type Preset = "today" | "yesterday" | "week" | "month" | "lastMonth" | "custom"

const PRESETS: { value: Preset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "lastMonth", label: "Last Month" },
]

const SHIFTS = [
  { key: "night" as const, title: "Night Shift", time: "12:00 AM – 8:00 AM" },
  { key: "morning" as const, title: "Morning Shift", time: "8:00 AM – 4:00 PM" },
  { key: "evening" as const, title: "Evening Shift", time: "4:00 PM – 12:00 AM" },
]

type FilterOption = { id: string; name: string }

/** 0-23 -> "12 AM", "1 AM", …, "11 PM" for the hourly chart axis. */
function hourLabel(hour: number) {
  const h = hour % 12 === 0 ? 12 : hour % 12
  return `${h} ${hour < 12 ? "AM" : "PM"}`
}

export function ShiftAnalysisClient({
  pages,
  platforms,
  games,
  initialData,
  presets,
  canManagePresets,
}: {
  pages: FilterOption[]
  platforms: FilterOption[]
  games: FilterOption[]
  initialData: ShiftAnalysisData
  presets: AnalysisPreset[]
  canManagePresets: boolean
}) {
  const C = useC()

  // All view state lives on the client — the URL stays clean (no query params).
  const [preset, setPresetValue] = useState<Preset>("today")
  const [customFrom, setCustomFrom] = useState<string | null>(null)
  const [customTo, setCustomTo] = useState<string | null>(null)
  const [data, setData] = useState<ShiftAnalysisData>(initialData)
  const [loading, setLoading] = useState(false)
  const { shiftTotals, series, hourly, byPage, byPlatform, byGame } = data

  // Filter state (Facebook Pages / Payment Services / Games), mirroring the
  // Financial Analysis page.
  const [appliedPages, setAppliedPages] = useState<string[]>([])
  const [appliedPlatforms, setAppliedPlatforms] = useState<string[]>([])
  const [appliedGames, setAppliedGames] = useState<string[]>([])
  const [filterOpen, setFilterOpen] = useState(false)
  const [pendingPages, setPendingPages] = useState<string[]>([])
  const [pendingPlatforms, setPendingPlatforms] = useState<string[]>([])
  const [pendingGames, setPendingGames] = useState<string[]>([])
  const activeFilterCount =
    appliedPages.length + appliedPlatforms.length + appliedGames.length

  const showCharts = series.length > 1
  const hourlySeries = useMemo(
    () => hourly?.map((h) => ({ ...h, label: hourLabel(h.hour) })) ?? null,
    [hourly],
  )
  const tooltipContentStyle = {
    background: C.surface,
    border: `1px solid ${C.border}`,
    borderRadius: 8,
    fontSize: 12,
    color: C.ink,
    boxShadow: C.tooltipShadow,
  }
  const tooltipLabelStyle = { color: C.ink, fontWeight: 600 }

  async function refresh(next: {
    preset?: Preset
    customFrom?: string | null
    customTo?: string | null
    pages?: string[]
    platforms?: string[]
    games?: string[]
  }) {
    setLoading(true)
    try {
      const fresh = await getShiftAnalysisData({
        preset: next.preset ?? preset,
        from: next.customFrom !== undefined ? next.customFrom : customFrom,
        to: next.customTo !== undefined ? next.customTo : customTo,
        pageIds: next.pages ?? appliedPages,
        platformIds: next.platforms ?? appliedPlatforms,
        gameIds: next.games ?? appliedGames,
      })
      setData(fresh)
    } finally {
      setLoading(false)
    }
  }

  function setPreset(p: Preset) {
    if (p === preset && p !== "custom") return
    setPresetValue(p)
    setCustomFrom(null)
    setCustomTo(null)
    void refresh({ preset: p, customFrom: null, customTo: null })
  }

  function setCustomRange(from: Date, to: Date) {
    const f = format(from, "yyyy-MM-dd")
    const t = format(to, "yyyy-MM-dd")
    setPresetValue("custom")
    setCustomFrom(f)
    setCustomTo(t)
    void refresh({ preset: "custom", customFrom: f, customTo: t })
  }

  function applyFilters(next: { pages: string[]; platforms: string[]; games: string[] }) {
    setAppliedPages(next.pages)
    setAppliedPlatforms(next.platforms)
    setAppliedGames(next.games)
    setFilterOpen(false)
    void refresh({ pages: next.pages, platforms: next.platforms, games: next.games })
  }

  // Applying a preset narrows the view to exactly its Facebook pages — platform
  // and game filters are cleared so the result is purely the preset. Passing []
  // clears the preset (back to all pages).
  function applyPresetPages(pageIds: string[]) {
    setAppliedPages(pageIds)
    setAppliedPlatforms([])
    setAppliedGames([])
    setPendingPages(pageIds)
    setPendingPlatforms([])
    setPendingGames([])
    void refresh({ pages: pageIds, platforms: [], games: [] })
  }

  const customFromDate = parseYMD(customFrom)
  const customToDate = parseYMD(customTo)

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight" style={{ color: C.ink }}>
            Shift Audit
          </h1>
          <p className="text-sm" style={{ color: C.inkMuted }}>
            Comprehensive shift audit with complete data validation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <PresetsControl
            pages={pages}
            initialPresets={presets}
            canManage={canManagePresets}
            appliedPageIds={appliedPages}
            onApply={applyPresetPages}
          />
          <button
            type="button"
            onClick={() => {
              setPendingPages(appliedPages)
              setPendingPlatforms(appliedPlatforms)
              setPendingGames(appliedGames)
              setFilterOpen(true)
            }}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors"
            style={
              activeFilterCount > 0
                ? { background: C.elevated, color: C.elevatedInk, borderColor: "transparent", boxShadow: C.activeShadow }
                : { background: C.surface, color: C.ink, borderColor: C.border }
            }
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filtered Analysis
          </button>
        </div>
      </div>

      <Dialog open={filterOpen} onOpenChange={setFilterOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Filtered Analysis</DialogTitle>
            <DialogDescription>
              Narrow the shift audit by Facebook Pages, Payment Platforms, and Games.
              You can select multiple in each.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide" style={{ color: C.inkSubtle }}>
                Facebook Pages
              </p>
              <MultiSelectFilter
                icon={Globe}
                emptyLabel="All Facebook Pages"
                options={pages}
                selected={pendingPages}
                onChange={setPendingPages}
              />
            </div>
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide" style={{ color: C.inkSubtle }}>
                Payment Services
              </p>
              <MultiSelectFilter
                icon={CreditCard}
                emptyLabel="All Payment Services"
                options={platforms}
                selected={pendingPlatforms}
                onChange={setPendingPlatforms}
              />
            </div>
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide" style={{ color: C.inkSubtle }}>
                Games
              </p>
              <MultiSelectFilter
                icon={Gamepad2}
                emptyLabel="All Games"
                options={games}
                selected={pendingGames}
                onChange={setPendingGames}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <button
              type="button"
              onClick={() => applyFilters({ pages: [], platforms: [], games: [] })}
              className="rounded-lg border px-3 py-2 text-sm font-medium transition-colors"
              style={{ background: C.surface, color: C.inkMuted, borderColor: C.border }}
            >
              Clear all
            </button>
            <button
              type="button"
              onClick={() =>
                applyFilters({ pages: pendingPages, platforms: pendingPlatforms, games: pendingGames })
              }
              className="rounded-lg px-3 py-2 text-sm font-medium transition-colors"
              style={{ background: C.elevated, color: C.elevatedInk, boxShadow: C.activeShadow }}
            >
              Apply filters
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Controls bar */}
      <div
        className="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wide" style={{ color: C.inkSubtle }}>
            Range
          </span>
          <div className="flex max-w-full overflow-x-auto rounded-lg border p-0.5" style={{ borderColor: C.border, background: C.sunken }}>
            {PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setPreset(p.value)}
                className="shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
                style={
                  preset === p.value
                    ? { background: C.elevated, color: C.elevatedInk, boxShadow: C.activeShadow }
                    : { color: C.inkMuted, background: "transparent" }
                }
              >
                {p.label}
              </button>
            ))}
          </div>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: C.inkMuted }}>
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
              Updating…
            </span>
          )}
        </div>
        <DateRangePicker
          from={customFromDate}
          to={customToDate}
          onApply={setCustomRange}
          placeholder="Custom range"
        />
      </div>

      {/* 3 Shift KPI cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {SHIFTS.map((shift) => {
          const s = shiftTotals[shift.key]
          return (
            <ShiftKpiCard
              key={shift.key}
              title={shift.title}
              time={shift.time}
              depositTotal={s.depositTotal}
              redepositTotal={s.redepositTotal}
              redeemTotal={s.redeemTotal}
              net={s.net}
            />
          )
        })}
      </div>

      {/* Graph: single-day view — deposits vs redeems for each Dhaka hour */}
      {hourlySeries && (
        <FlatCard title="Deposits vs. Redeems by Hour">
          <div className="h-56 sm:h-64 md:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlySeries} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} vertical={false} />
                <XAxis dataKey="label" stroke={C.inkSubtle} tick={{ fontSize: 11, fill: C.inkMuted }} tickLine={false} axisLine={{ stroke: C.border }} minTickGap={20} />
                <YAxis stroke={C.inkSubtle} tick={{ fontSize: 11, fill: C.inkMuted }} tickFormatter={formatCompactAmount} tickLine={false} axisLine={false} />
                <RechartsTooltip
                  cursor={{ fill: C.cursorFill }}
                  contentStyle={tooltipContentStyle}
                  labelStyle={tooltipLabelStyle}
                  formatter={tooltipFmt}
                />
                <Bar dataKey="depositTotal" name="Deposits" fill={C.chartDeposit} radius={[3, 3, 0, 0]} />
                <Bar dataKey="redeemTotal" name="Redeems" fill={C.chartRedeem} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </FlatCard>
      )}

      {/* Graph: deposits vs redeems over time, each bar split by shift */}
      {showCharts && (
        <FlatCard title="Deposits vs Redeems Over Time (split by shift)">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} vertical={false} />
                <XAxis dataKey="date" stroke={C.inkSubtle} tick={{ fontSize: 11, fill: C.inkMuted }} tickLine={false} axisLine={{ stroke: C.border }} minTickGap={20} />
                <YAxis stroke={C.inkSubtle} tick={{ fontSize: 11, fill: C.inkMuted }} tickFormatter={formatCompactAmount} tickLine={false} axisLine={false} />
                <RechartsTooltip cursor={{ fill: C.cursorFill }} contentStyle={tooltipContentStyle} labelStyle={tooltipLabelStyle} formatter={tooltipFmt} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {/* Deposit bar — stacked into the 3 shift sections */}
                <Bar dataKey="depNight" stackId="dep" name="Dep · Night" fill={C.chartDeposit} fillOpacity={1} />
                <Bar dataKey="depMorning" stackId="dep" name="Dep · Morning" fill={C.chartDeposit} fillOpacity={0.66} />
                <Bar dataKey="depEvening" stackId="dep" name="Dep · Evening" fill={C.chartDeposit} fillOpacity={0.4} radius={[3, 3, 0, 0]} />
                {/* Redeem bar — stacked into the 3 shift sections */}
                <Bar dataKey="redNight" stackId="red" name="Red · Night" fill={C.chartRedeem} fillOpacity={1} />
                <Bar dataKey="redMorning" stackId="red" name="Red · Morning" fill={C.chartRedeem} fillOpacity={0.66} />
                <Bar dataKey="redEvening" stackId="red" name="Red · Evening" fill={C.chartRedeem} fillOpacity={0.4} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </FlatCard>
      )}

      {/* Detailed breakdown by shift */}
      <div className="rounded-xl border p-4" style={{ background: C.surface, borderColor: C.border }}>
        <div className="mb-4 flex items-center gap-2">
          <BarChart3 className="h-4 w-4" style={{ color: C.inkMuted }} />
          <h2 className="text-sm font-semibold" style={{ color: C.ink }}>
            Detailed Breakdown by Shift
          </h2>
        </div>
        <Tabs defaultValue="pages">
          <div className="overflow-x-auto">
            <TabsList
              className="grid w-full min-w-[320px] grid-cols-3 rounded-lg border p-0.5 sm:min-w-[420px]"
              style={
                {
                  background: C.sunken,
                  borderColor: C.border,
                  "--tab-inactive-color": C.inkMuted,
                  "--tab-active-bg": C.elevated,
                  "--tab-active-color": C.elevatedInk,
                  "--tab-active-shadow": C.activeShadow,
                } as React.CSSProperties
              }
            >
              <ThemedTab value="pages">
                <Globe className="mr-1.5 hidden h-3.5 w-3.5 sm:block" />
                <span className="hidden sm:inline">Facebook&nbsp;</span>
                Pages ({byPage.length})
              </ThemedTab>
              <ThemedTab value="platforms">
                <CreditCard className="mr-1.5 hidden h-3.5 w-3.5 sm:block" />
                <span className="hidden sm:inline">Payment&nbsp;</span>
                Platforms ({byPlatform.length})
              </ThemedTab>
              <ThemedTab value="games">
                <Gamepad2 className="mr-1.5 hidden h-3.5 w-3.5 sm:block" />
                Games ({byGame.length})
              </ThemedTab>
            </TabsList>
          </div>

          <TabsContent value="pages">
            <ShiftBreakdownTable rows={byPage} emptyLabel="Facebook Page" />
          </TabsContent>
          <TabsContent value="platforms">
            <ShiftBreakdownTable rows={byPlatform} emptyLabel="Payment Platform" />
          </TabsContent>
          <TabsContent value="games">
            <ShiftBreakdownTable rows={byGame} emptyLabel="Game" />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

function parseYMD(s: string | null): Date | null {
  if (!s) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

function FlatCard({ title, children }: { title: string; children: React.ReactNode }) {
  const C = useC()
  return (
    <div className="rounded-xl border" style={{ background: C.surface, borderColor: C.border }}>
      <div className="border-b px-4 py-3" style={{ borderColor: C.border }}>
        <p className="text-sm font-semibold" style={{ color: C.ink }}>
          {title}
        </p>
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

function ThemedTab({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <TabsTrigger
      value={value}
      className="rounded-md text-xs font-medium transition-colors text-(--tab-inactive-color) data-[state=active]:[background:var(--tab-active-bg)] data-[state=active]:text-(--tab-active-color) data-[state=active]:shadow-(--tab-active-shadow)"
    >
      {children}
    </TabsTrigger>
  )
}

function ShiftKpiCard({
  title,
  time,
  depositTotal,
  redepositTotal,
  redeemTotal,
  net,
}: {
  title: string
  time: string
  depositTotal: number
  redepositTotal: number
  redeemTotal: number
  net: number
}) {
  const C = useC()
  return (
    <div className="rounded-xl border p-4" style={{ background: C.surface, borderColor: C.border }}>
      <div className="mb-3 flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-xs font-medium uppercase tracking-wide" style={{ color: C.inkMuted }}>
            {title}
          </span>
          <span className="mt-0.5 text-[10px] tabular-nums" style={{ color: C.inkSubtle }}>
            {time}
          </span>
        </div>
        <Clock className="h-4 w-4" style={{ color: C.inkSubtle }} />
      </div>
      <div className="space-y-2 text-sm">
        <div className="flex items-center justify-between">
          <span style={{ color: C.inkMuted }}>Deposits</span>
          <span className={NUM} style={{ color: C.pos }}>{formatAmount(depositTotal)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span style={{ color: C.inkMuted }}>ReDeposits</span>
          <span className={NUM} style={{ color: C.inkMuted }}>{formatAmount(redepositTotal)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span style={{ color: C.inkMuted }}>Redeems</span>
          <span className={NUM} style={{ color: C.neg }}>{formatAmount(redeemTotal)}</span>
        </div>
        <div className="my-2 h-px" style={{ background: C.border }} />
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium" style={{ color: C.ink }}>Net Revenue</span>
          <span className={`text-base ${NUM}`} style={{ color: net >= 0 ? C.pos : C.neg }}>
            {formatAmount(net)}
          </span>
        </div>
      </div>
    </div>
  )
}

type ShiftKey = "night" | "morning" | "evening"
type SortKey = "label" | ShiftKey | "volume" | "txns"

const shiftVolume = (d: ShiftAxisRow["night"]) => d.depositTotal + d.redeemTotal
const totalVolume = (r: ShiftAxisRow) => shiftVolume(r.night) + shiftVolume(r.morning) + shiftVolume(r.evening)
const txCounts = (r: ShiftAxisRow) => ({
  dep: r.night.depositCount + r.morning.depositCount + r.evening.depositCount,
  red: r.night.redeemCount + r.morning.redeemCount + r.evening.redeemCount,
})

function ShiftBreakdownTable({ rows, emptyLabel }: { rows: ShiftAxisRow[]; emptyLabel: string }) {
  const C = useC()
  const [sortKey, setSortKey] = useState<SortKey>("volume")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")

  const sorted = useMemo(() => {
    const val = (r: ShiftAxisRow): number | string =>
      sortKey === "label"
        ? r.label.toLowerCase()
        : sortKey === "volume"
          ? totalVolume(r)
          : sortKey === "txns"
            ? txCounts(r).dep + txCounts(r).red
            : shiftVolume(r[sortKey])
    const dir = sortDir === "asc" ? 1 : -1
    return [...rows].sort((a, b) => {
      const av = val(a)
      const bv = val(b)
      if (av < bv) return -1 * dir
      if (av > bv) return 1 * dir
      return 0
    })
  }, [rows, sortKey, sortDir])

  const totals = useMemo(
    () =>
      sorted.reduce(
        (acc, r) => {
          acc.night.dep += r.night.depositTotal
          acc.night.red += r.night.redeemTotal
          acc.morning.dep += r.morning.depositTotal
          acc.morning.red += r.morning.redeemTotal
          acc.evening.dep += r.evening.depositTotal
          acc.evening.red += r.evening.redeemTotal
          const c = txCounts(r)
          acc.txDep += c.dep
          acc.txRed += c.red
          return acc
        },
        {
          night: { dep: 0, red: 0 },
          morning: { dep: 0, red: 0 },
          evening: { dep: 0, red: 0 },
          txDep: 0,
          txRed: 0,
        },
      ),
    [sorted],
  )

  function toggle(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    else {
      setSortKey(key)
      setSortDir(key === "label" ? "asc" : "desc")
    }
  }

  const Header = ({ label, sortByKey, align = "right" }: { label: string; sortByKey: SortKey; align?: "left" | "right" }) => {
    const active = sortKey === sortByKey
    const arrow = active ? (sortDir === "asc" ? " ↑" : " ↓") : ""
    return (
      <th
        className={`sticky top-0 z-10 cursor-pointer select-none whitespace-nowrap px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide ${
          align === "right" ? "text-right" : "text-left"
        }`}
        style={{ background: C.sunken, color: active ? C.ink : C.inkMuted }}
        onClick={() => toggle(sortByKey)}
      >
        {label}
        {arrow}
      </th>
    )
  }

  const ShiftCell = ({ d }: { d: ShiftAxisRow["night"] }) => (
    <td
      className={`whitespace-nowrap px-3 py-2.5 text-right text-sm font-medium ${NUM}`}
      title={`Deposits ${formatAmount(d.depositTotal)} / Redeems ${formatAmount(d.redeemTotal)}`}
    >
      <span style={{ color: C.pos }}>{formatAmount(d.depositTotal)}</span>
      <span style={{ color: C.inkSubtle }}> / </span>
      <span style={{ color: C.neg }}>{formatAmount(d.redeemTotal)}</span>
    </td>
  )

  const FooterCell = ({ t }: { t: { dep: number; red: number } }) => (
    <td
      className={`whitespace-nowrap px-3 py-2.5 text-right text-sm font-semibold ${NUM}`}
      title={`Deposits ${formatAmount(t.dep)} / Redeems ${formatAmount(t.red)}`}
    >
      <span style={{ color: C.pos }}>{formatAmount(t.dep)}</span>
      <span style={{ color: C.inkSubtle }}> / </span>
      <span style={{ color: C.neg }}>{formatAmount(t.red)}</span>
    </td>
  )

  if (rows.length === 0) {
    return (
      <div
        className="mt-4 rounded-lg border border-dashed py-12 text-center text-sm"
        style={{ borderColor: C.border, color: C.inkSubtle }}
      >
        No {emptyLabel} data for this period.
      </div>
    )
  }

  return (
    <div className="mt-4">
      <div className="overflow-x-auto">
        <div className="max-h-[560px] overflow-y-auto rounded-lg border" style={{ borderColor: C.border }}>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr>
                <th className="sticky top-0 z-10 w-10 px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide" style={{ background: C.sunken, color: C.inkMuted }}>
                  #
                </th>
                <Header label={emptyLabel} sortByKey="label" align="left" />
                <Header label="Night" sortByKey="night" />
                <Header label="Morning" sortByKey="morning" />
                <Header label="Evening" sortByKey="evening" />
                <Header label="Txns" sortByKey="txns" />
              </tr>
            </thead>
            <tbody>
              {sorted.map((r, idx) => (
                <tr
                  key={r.id}
                  className="border-t transition-colors hover:bg-(--row-hover)"
                  style={{ borderColor: C.border, ["--row-hover" as string]: C.sunken } as React.CSSProperties}
                >
                  <td className={`px-3 py-2.5 text-left text-xs ${NUM}`} style={{ color: C.inkSubtle }}>
                    {String(idx + 1).padStart(2, "0")}
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="truncate text-sm font-medium" style={{ color: C.ink }} title={r.label}>
                      {r.label}
                    </p>
                  </td>
                  <ShiftCell d={r.night} />
                  <ShiftCell d={r.morning} />
                  <ShiftCell d={r.evening} />
                  <td
                    className={`whitespace-nowrap px-3 py-2.5 text-right text-sm ${NUM}`}
                    title="Completed deposits / Paid redeems"
                  >
                    <span style={{ color: C.pos }}>{txCounts(r).dep.toLocaleString()}</span>
                    <span style={{ color: C.inkSubtle }}> / </span>
                    <span style={{ color: C.neg }}>{txCounts(r).red.toLocaleString()}</span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ background: C.sunken }}>
                <td className="px-3 py-2.5" />
                <td className="px-3 py-2.5 text-sm font-semibold" style={{ color: C.ink }}>
                  Total ({sorted.length})
                </td>
                <FooterCell t={totals.night} />
                <FooterCell t={totals.morning} />
                <FooterCell t={totals.evening} />
                <td className={`whitespace-nowrap px-3 py-2.5 text-right text-sm font-semibold ${NUM}`}>
                  <span style={{ color: C.pos }}>{totals.txDep.toLocaleString()}</span>
                  <span style={{ color: C.inkSubtle }}> / </span>
                  <span style={{ color: C.neg }}>{totals.txRed.toLocaleString()}</span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  )
}
