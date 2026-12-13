"use client"

import { useMemo, useState } from "react"
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CreditCard,
  Globe,
  Gamepad2,
  TrendingDown,
  TrendingUp,
  Activity,
  Repeat,
  SlidersHorizontal,
} from "lucide-react"
import { NUM, useC } from "@/lib/design/palette"
import { DateRangePicker } from "@/components/design/date-range-picker"
import { format } from "date-fns"
import {
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
} from "recharts"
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
import { formatAmount, formatCompactAmount } from "@/lib/format-amount"
import { getAnalysisData } from "@/lib/analytics"
import type {
  OverallTotals,
  DailySeriesRow,
  BreakdownRow,
  AnalysisData,
} from "@/lib/analytics"
import type { AnalysisPreset } from "@/lib/analysis-presets"
import { PresetsControl } from "./presets-control"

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

type FilterOption = { id: string; name: string }

/** 0-23 -> "12 AM", "1 AM", …, "11 PM" for the hourly chart axis. */
function hourLabel(hour: number) {
  const h = hour % 12 === 0 ? 12 : hour % 12
  return `${h} ${hour < 12 ? "AM" : "PM"}`
}

export function AnalysisClient({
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
  initialData: AnalysisData
  presets: AnalysisPreset[]
  canManagePresets: boolean
}) {
  const C = useC()

  // All view state lives on the client — the URL stays clean (no query params).
  const [preset, setPresetValue] = useState<Preset>("today")
  const [customFrom, setCustomFrom] = useState<string | null>(null)
  const [customTo, setCustomTo] = useState<string | null>(null)
  const [appliedPages, setAppliedPages] = useState<string[]>([])
  const [appliedPlatforms, setAppliedPlatforms] = useState<string[]>([])
  const [appliedGames, setAppliedGames] = useState<string[]>([])

  const [data, setData] = useState<AnalysisData>(initialData)
  const [loading, setLoading] = useState(false)
  const { totals, series, hourly, byPage, byPlatform, byGame } = data

  // Filter modal state.
  const [filterOpen, setFilterOpen] = useState(false)
  const [pendingPages, setPendingPages] = useState<string[]>([])
  const [pendingPlatforms, setPendingPlatforms] = useState<string[]>([])
  const [pendingGames, setPendingGames] = useState<string[]>([])
  const activeFilterCount =
    appliedPages.length + appliedPlatforms.length + appliedGames.length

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
      const fresh = await getAnalysisData({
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

  const totalTransactions = totals.depositCount + totals.redeemCount

  const ratioData = useMemo(
    () => [
      { name: "Deposits", value: totals.depositTotal },
      { name: "Redeems", value: totals.redeemTotal },
    ],
    [totals.depositTotal, totals.redeemTotal],
  )

  const showCharts = series.length > 1
  const hourlySeries = useMemo(
    () => hourly?.map((h) => ({ ...h, label: hourLabel(h.hour) })) ?? null,
    [hourly],
  )

  const customFromDate = parseYMD(customFrom)
  const customToDate = parseYMD(customTo)

  const tooltipContentStyle = {
    background: C.surface,
    border: `1px solid ${C.border}`,
    borderRadius: 8,
    fontSize: 12,
    color: C.ink,
    boxShadow: C.tooltipShadow,
  }
  const tooltipLabelStyle = { color: C.ink, fontWeight: 600 }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1
            className="text-2xl font-semibold tracking-tight"
            style={{ color: C.ink }}
          >
            Financial Analysis
          </h1>
          <p className="text-sm" style={{ color: C.inkMuted }}>
            Deposits, redeems, and net position with complete data validation.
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
              Narrow the analysis by Facebook Pages, Payment Platforms, and Games.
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
              <span
                className="text-xs font-medium uppercase tracking-wide"
                style={{ color: C.inkSubtle }}
              >
                Range
              </span>
              <div
                className="flex max-w-full overflow-x-auto rounded-lg border p-0.5"
                style={{ borderColor: C.border, background: C.sunken }}
              >
                {PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setPreset(p.value)}
                    className="shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
                    style={
                      preset === p.value
                        ? {
                            background: C.elevated,
                            color: C.elevatedInk,
                            boxShadow: C.activeShadow,
                          }
                        : { color: C.inkMuted, background: "transparent" }
                    }
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {loading && (
                <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: C.inkMuted }}>
                  <span
                    className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
                    aria-hidden
                  />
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

          {/* KPI cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <KpiCard
              icon={<ArrowDownLeft className="h-4 w-4" />}
              label="Total Deposits"
              value={formatAmount(totals.depositTotal)}
              subtext={`${totals.depositCount.toLocaleString()} completed`}
            />
            <KpiCard
              icon={<Repeat className="h-4 w-4" />}
              label="ReDeposits"
              value={formatAmount(totals.redepositTotal)}
              subtext={`${totals.redepositCount.toLocaleString()} • not in deposits or net`}
            />
            <KpiCard
              icon={<ArrowUpRight className="h-4 w-4" />}
              label="Total Redeems"
              value={formatAmount(totals.redeemTotal)}
              subtext={`${totals.redeemCount.toLocaleString()} adjusted`}
            />
            <KpiCard
              icon={
                totals.net >= 0 ? (
                  <TrendingUp className="h-4 w-4" />
                ) : (
                  <TrendingDown className="h-4 w-4" />
                )
              }
              label="Net Revenue"
              value={formatAmount(totals.net)}
              valueColor={totals.net >= 0 ? C.pos : C.neg}
              subtext="Net position"
            />
            <KpiCard
              icon={<Activity className="h-4 w-4" />}
              label="Transactions"
              value={totalTransactions.toLocaleString()}
              subtext="All activity"
            />
          </div>

          {/* Single-day view — deposits vs redeems for each Dhaka hour */}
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

          {/* Charts */}
          {showCharts && (
            <div className="space-y-3">
              <FlatCard title="Deposits vs. Redeems">
                <div className="h-56 sm:h-64 md:h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={C.border} vertical={false} />
                      <XAxis dataKey="date" stroke={C.inkSubtle} tick={{ fontSize: 11, fill: C.inkMuted }} tickLine={false} axisLine={{ stroke: C.border }} minTickGap={20} />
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

              <div className="grid gap-3 lg:grid-cols-2">
                <FlatCard title="Deposits Over Time">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={C.border} vertical={false} />
                        <XAxis dataKey="date" stroke={C.inkSubtle} tick={{ fontSize: 11, fill: C.inkMuted }} tickLine={false} axisLine={{ stroke: C.border }} minTickGap={20} />
                        <YAxis stroke={C.inkSubtle} tick={{ fontSize: 11, fill: C.inkMuted }} tickFormatter={formatCompactAmount} tickLine={false} axisLine={false} />
                        <RechartsTooltip
                          cursor={{ fill: C.cursorFill }}
                          contentStyle={tooltipContentStyle}
                          labelStyle={tooltipLabelStyle}
                          formatter={tooltipFmt}
                        />
                        <Bar dataKey="depositTotal" name="Deposits" fill={C.chartDeposit} radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </FlatCard>
                <FlatCard title="Redeems Over Time">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={C.border} vertical={false} />
                        <XAxis dataKey="date" stroke={C.inkSubtle} tick={{ fontSize: 11, fill: C.inkMuted }} tickLine={false} axisLine={{ stroke: C.border }} minTickGap={20} />
                        <YAxis stroke={C.inkSubtle} tick={{ fontSize: 11, fill: C.inkMuted }} tickFormatter={formatCompactAmount} tickLine={false} axisLine={false} />
                        <RechartsTooltip
                          cursor={{ fill: C.cursorFill }}
                          contentStyle={tooltipContentStyle}
                          labelStyle={tooltipLabelStyle}
                          formatter={tooltipFmt}
                        />
                        <Bar dataKey="redeemTotal" name="Redeems" fill={C.chartRedeem} radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </FlatCard>
              </div>

              <div className="grid gap-3 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  <FlatCard title="Net Revenue Over Time">
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                          <defs>
                            <linearGradient id="netRevenueGradient" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={C.chartNet} stopOpacity={0.18} />
                              <stop offset="100%" stopColor={C.chartNet} stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke={C.border} vertical={false} />
                          <XAxis dataKey="date" stroke={C.inkSubtle} tick={{ fontSize: 11, fill: C.inkMuted }} tickLine={false} axisLine={{ stroke: C.border }} minTickGap={20} />
                          <YAxis stroke={C.inkSubtle} tick={{ fontSize: 11, fill: C.inkMuted }} tickFormatter={formatCompactAmount} tickLine={false} axisLine={false} />
                          <RechartsTooltip
                            cursor={{ stroke: C.borderStrong, strokeWidth: 1 }}
                            contentStyle={tooltipContentStyle}
                            labelStyle={tooltipLabelStyle}
                            formatter={tooltipFmt}
                          />
                          <Area
                            type="monotone"
                            dataKey="net"
                            stroke={C.chartNet}
                            strokeWidth={2}
                            fill="url(#netRevenueGradient)"
                            dot={{ r: 3, fill: C.chartNet, strokeWidth: 0 }}
                            activeDot={{ r: 5, fill: C.ink, strokeWidth: 0 }}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </FlatCard>
                </div>
                <FlatCard title="Deposit / Redeem Ratio">
                  <div className="flex h-64 items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={ratioData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={48}
                          outerRadius={80}
                          paddingAngle={2}
                          stroke={C.surface}
                          strokeWidth={2}
                        >
                          <Cell fill={C.chartDeposit} />
                          <Cell fill={C.chartRedeem} />
                        </Pie>
                        <RechartsTooltip
                          contentStyle={tooltipContentStyle}
                          labelStyle={tooltipLabelStyle}
                          formatter={tooltipFmt}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </FlatCard>
              </div>
            </div>
          )}

          {/* Detailed breakdown */}
          <div
            className="rounded-xl border p-4"
            style={{ background: C.surface, borderColor: C.border }}
          >
            <div className="mb-4 flex items-center gap-2">
              <BarChart3 className="h-4 w-4" style={{ color: C.inkMuted }} />
              <h2 className="text-sm font-semibold" style={{ color: C.ink }}>
                Detailed Breakdown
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
                      // CSS vars consumed by ThemedTab via Tailwind arbitrary values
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
                <BreakdownTable rows={byPage} emptyLabel="Facebook Page" />
              </TabsContent>
              <TabsContent value="platforms">
                <BreakdownTable rows={byPlatform} emptyLabel="Payment Platform" />
              </TabsContent>
              <TabsContent value="games">
                <BreakdownTable rows={byGame} emptyLabel="Game" />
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

function ThemedTab({
  value,
  children,
}: {
  value: string
  children: React.ReactNode
}) {
  return (
    <TabsTrigger
      value={value}
      // Both inactive and active colors come from CSS vars on the parent
      // TabsList. Inline `style={color}` is avoided because inline styles
      // beat Tailwind classes — that broke the active text color.
      // Use the `background` shorthand via arbitrary-value syntax — Tailwind's
      // `bg-(--var)` and `bg-[var(--var)]` both compile to `background-color`,
      // which silently rejects the gradient string in `C.elevated`.
      className="rounded-md text-xs font-medium transition-colors text-(--tab-inactive-color) data-[state=active]:[background:var(--tab-active-bg)] data-[state=active]:text-(--tab-active-color) data-[state=active]:shadow-(--tab-active-shadow)"
    >
      {children}
    </TabsTrigger>
  )
}

function KpiCard({
  icon,
  label,
  value,
  valueColor,
  subtext,
}: {
  icon: React.ReactNode
  label: string
  value: string
  valueColor?: string
  subtext: string
}) {
  const C = useC()
  return (
    <div
      className="rounded-xl border p-4 transition-colors"
      style={{ background: C.surface, borderColor: C.border }}
    >
      <div className="mb-3 flex items-center justify-between">
        <span
          className="text-xs font-medium uppercase tracking-wide"
          style={{ color: C.inkMuted }}
        >
          {label}
        </span>
        <span style={{ color: C.inkSubtle }}>{icon}</span>
      </div>
      <p
        className={`text-2xl tracking-tight ${NUM}`}
        style={{ color: valueColor ?? C.ink }}
      >
        {value}
      </p>
      <p className="mt-1 text-xs" style={{ color: C.inkSubtle }}>
        {subtext}
      </p>
    </div>
  )
}

function FlatCard({ title, children }: { title: string; children: React.ReactNode }) {
  const C = useC()
  return (
    <div
      className="rounded-xl border"
      style={{ background: C.surface, borderColor: C.border }}
    >
      <div
        className="border-b px-4 py-3"
        style={{ borderColor: C.border }}
      >
        <p className="text-sm font-semibold" style={{ color: C.ink }}>
          {title}
        </p>
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

type SortKey = "label" | "depositTotal" | "redeemTotal" | "net" | "txns"

function BreakdownTable({ rows, emptyLabel }: { rows: BreakdownRow[]; emptyLabel: string }) {
  const C = useC()
  const [sortKey, setSortKey] = useState<SortKey>("depositTotal")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")

  const txns = (r: BreakdownRow) => r.depositCount + r.redeemCount
  const sorted = useMemo(() => {
    const val = (r: BreakdownRow): number | string =>
      sortKey === "label"
        ? r.label.toLowerCase()
        : sortKey === "txns"
          ? txns(r)
          : r[sortKey]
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
      rows.reduce(
        (acc, r) => {
          acc.depositTotal += r.depositTotal
          acc.redeemTotal += r.redeemTotal
          acc.net += r.net
          acc.txns += txns(r)
          return acc
        },
        { depositTotal: 0, redeemTotal: 0, net: 0, txns: 0 },
      ),
    [rows],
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

  const toggle = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    else {
      setSortKey(key)
      setSortDir(key === "label" ? "asc" : "desc")
    }
  }

  const Header = ({
    label,
    sortByKey,
    align = "right",
  }: {
    label: string
    sortByKey: SortKey
    align?: "left" | "right"
  }) => {
    const active = sortKey === sortByKey
    return (
      <th
        className={`sticky top-0 z-10 cursor-pointer select-none whitespace-nowrap px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide ${
          align === "right" ? "text-right" : "text-left"
        }`}
        style={{ background: C.sunken, color: active ? C.ink : C.inkMuted }}
        onClick={() => toggle(sortByKey)}
      >
        <span className="inline-flex items-center gap-1">
          {align === "right" && (active ? (sortDir === "asc" ? "↑" : "↓") : "")}
          {label}
          {align === "left" && (active ? (sortDir === "asc" ? " ↑" : " ↓") : "")}
        </span>
      </th>
    )
  }

  return (
    <div className="mt-4 overflow-x-auto">
      <div
        className="max-h-[560px] overflow-y-auto rounded-lg border"
        style={{ borderColor: C.border }}
      >
        <table className="w-full min-w-[560px] border-collapse">
          <thead>
            <tr>
              <th
                className="sticky top-0 z-10 w-10 px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide"
                style={{ background: C.sunken, color: C.inkMuted }}
              >
                #
              </th>
              <Header label={emptyLabel} sortByKey="label" align="left" />
              <Header label="Deposits" sortByKey="depositTotal" />
              <Header label="Redeems" sortByKey="redeemTotal" />
              <Header label="Net" sortByKey="net" />
              <Header label="Txns" sortByKey="txns" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, idx) => {
              return (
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
                  <td className={`whitespace-nowrap px-3 py-2.5 text-right text-sm ${NUM}`} style={{ color: C.pos }}>
                    {formatAmount(r.depositTotal)}
                    <span className="ml-1 text-[11px]" style={{ color: C.inkSubtle }}>
                      ({r.depositCount})
                    </span>
                  </td>
                  <td className={`whitespace-nowrap px-3 py-2.5 text-right text-sm ${NUM}`} style={{ color: C.neg }}>
                    {formatAmount(r.redeemTotal)}
                    <span className="ml-1 text-[11px]" style={{ color: C.inkSubtle }}>
                      ({r.redeemCount})
                    </span>
                  </td>
                  <td
                    className={`whitespace-nowrap px-3 py-2.5 text-right text-sm font-medium ${NUM}`}
                    style={{ color: r.net >= 0 ? C.pos : C.neg }}
                  >
                    {formatAmount(r.net)}
                  </td>
                  <td className={`whitespace-nowrap px-3 py-2.5 text-right text-sm ${NUM}`} style={{ color: C.ink }}>
                    {txns(r).toLocaleString()}
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr style={{ background: C.sunken }}>
              <td className="px-3 py-2.5" />
              <td className="px-3 py-2.5 text-sm font-semibold" style={{ color: C.ink }}>
                Total ({rows.length})
              </td>
              <td className={`whitespace-nowrap px-3 py-2.5 text-right text-sm font-semibold ${NUM}`} style={{ color: C.pos }}>
                {formatAmount(totals.depositTotal)}
              </td>
              <td className={`whitespace-nowrap px-3 py-2.5 text-right text-sm font-semibold ${NUM}`} style={{ color: C.neg }}>
                {formatAmount(totals.redeemTotal)}
              </td>
              <td
                className={`whitespace-nowrap px-3 py-2.5 text-right text-sm font-semibold ${NUM}`}
                style={{ color: totals.net >= 0 ? C.pos : C.neg }}
              >
                {formatAmount(totals.net)}
              </td>
              <td className={`whitespace-nowrap px-3 py-2.5 text-right text-sm font-semibold ${NUM}`} style={{ color: C.ink }}>
                {totals.txns.toLocaleString()}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
