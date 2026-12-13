"use client"

import { useEffect, useState, useTransition } from "react"
import Link from "next/link"
import {
  Ban,
  BanknoteArrowDown,
  History,
  Info,
  Loader2,
  Megaphone,
  MessageSquare,
  Users,
} from "lucide-react"
import type { OutreachOutcome } from "@prisma/client"
import { NUM, useC } from "@/lib/design/palette"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatAmount } from "@/lib/format-amount"
import { formatRelativeTime } from "@/lib/format-relative-time"
import {
  OUTCOME_LABELS,
  OUTREACH_CONTACT_FILTERS,
  OUTREACH_SEGMENTS,
  OUTREACH_SORTS,
  type ApproachHistoryEvent,
  type OutreachContactFilter,
  type OutreachPage,
  type OutreachRow,
  type OutreachSegment,
  type OutreachSort,
} from "@/lib/marketing/outreach-constants"
import { fetchApproachHistory, fetchOutreach, logOutreach } from "./actions"

type Props = {
  pages: OutreachPage[]
}

const PAGE_SIZE = 200

type OutreachQuery = {
  facebookPageId: string
  segment: OutreachSegment
  sort: OutreachSort
  minDeposit: number
  contactFilter: OutreachContactFilter
}

// "Last active" = the most recent real money movement, deposit or redeem.
function mostRecent(a: Date | null, b: Date | null): Date | null {
  if (!a) return b
  if (!b) return a
  return new Date(a) > new Date(b) ? a : b
}

export function OutreachClient({ pages }: Props) {
  const C = useC()
  const [pending, startTransition] = useTransition()

  // Filter selections — purely local until "Fetch Data" is pressed.
  const [pageId, setPageId] = useState<string | null>(null)
  const [segment, setSegment] = useState<OutreachSegment>("at_risk")
  const [sort, setSort] = useState<OutreachSort>("net_desc")
  const [minDeposit, setMinDeposit] = useState("")
  const [contactFilter, setContactFilter] = useState<OutreachContactFilter>("all")

  // Results — null until the first fetch.
  const [rows, setRows] = useState<OutreachRow[] | null>(null)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState<string | null>(null)
  // Filters behind the current results, so "Load more" and post-log refreshes
  // don't pick up unfetched edits to the controls.
  const [query, setQuery] = useState<OutreachQuery | null>(null)

  const [actionTarget, setActionTarget] = useState<{
    row: OutreachRow
    outcome: OutreachOutcome
  } | null>(null)
  const [historyTarget, setHistoryTarget] = useState<OutreachRow | null>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)

  function runFetch() {
    if (!pageId) {
      setError("Select a Facebook page first.")
      return
    }
    setError(null)
    load(
      {
        facebookPageId: pageId,
        segment,
        sort,
        minDeposit: Math.max(0, Number(minDeposit) || 0),
        contactFilter,
      },
      0,
      PAGE_SIZE,
    )
  }

  // offset 0 replaces the list; anything else appends the next page.
  function load(q: OutreachQuery, offset: number, limit: number) {
    startTransition(async () => {
      const res = await fetchOutreach({ ...q, offset, limit })
      if ("error" in res) {
        setError(res.error)
        return
      }
      setQuery(q)
      setRows((prev) => (offset === 0 ? res.rows : [...(prev ?? []), ...res.rows]))
      // An empty page past the end reports total 0; the list shrank, so stop at what's loaded.
      setTotal(offset > 0 && res.rows.length === 0 ? offset : res.total)
    })
  }

  const triggerStyle = {
    background: C.sunken,
    borderColor: C.border,
    color: C.ink,
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Header */}
      <div className="flex flex-col items-center gap-1 text-center">
        <h1
          className="flex items-center gap-2 text-2xl font-semibold tracking-tight"
          style={{ color: C.ink }}
        >
          <Megaphone className="h-6 w-6" style={{ color: C.inkMuted }} />
          Marketing — Outreach
        </h1>
        <p className="text-sm" style={{ color: C.inkMuted }}>
          Pick a Facebook page and category, then fetch the players to reach out to.
        </p>
      </div>

      {/* Controls */}
      <div
        className="flex flex-col gap-3 rounded-xl border p-3"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
          <Field label="Facebook page">
            <Select value={pageId ?? undefined} onValueChange={setPageId}>
              <SelectTrigger
                className="h-9 w-full rounded-lg text-xs lg:w-[220px]"
                style={triggerStyle}
              >
                <SelectValue placeholder="Select a page…" />
              </SelectTrigger>
              <SelectContent>
                {pages.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field
            label="Category"
            info={
              <button
                type="button"
                onClick={() => setCategoriesOpen(true)}
                className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full transition-opacity hover:opacity-100"
                style={{ color: C.inkMuted, opacity: 0.8 }}
                title="What do these categories mean?"
                aria-label="What do these categories mean?"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            }
          >
            <Select
              value={segment}
              onValueChange={(v) => setSegment(v as OutreachSegment)}
            >
              <SelectTrigger
                className="h-9 w-full rounded-lg text-xs lg:w-[200px]"
                style={triggerStyle}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OUTREACH_SEGMENTS.map((s) => (
                  <SelectItem key={s.key} value={s.key}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Sort by">
            <Select
              value={sort}
              onValueChange={(v) => setSort(v as OutreachSort)}
            >
              <SelectTrigger
                className="h-9 w-full rounded-lg text-xs lg:w-[200px]"
                style={triggerStyle}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OUTREACH_SORTS.map((s) => (
                  <SelectItem key={s.key} value={s.key}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Contact status">
            <Select
              value={contactFilter}
              onValueChange={(v) => setContactFilter(v as OutreachContactFilter)}
            >
              <SelectTrigger
                className="h-9 w-full rounded-lg text-xs lg:w-[150px]"
                style={triggerStyle}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OUTREACH_CONTACT_FILTERS.map((f) => (
                  <SelectItem key={f.key} value={f.key}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Min deposit">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={minDeposit}
              onChange={(e) => setMinDeposit(e.target.value)}
              placeholder="0"
              className="h-9 w-full rounded-lg border bg-transparent px-3 text-xs outline-none lg:w-[110px]"
              style={triggerStyle}
            />
          </Field>

          <div className="lg:ml-auto">
            <button
              type="button"
              onClick={runFetch}
              disabled={pending}
              className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0 disabled:opacity-60 lg:w-auto"
              style={{
                background: C.elevated,
                color: C.elevatedInk,
                boxShadow: C.activeShadow,
              }}
            >
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Fetch Data
            </button>
          </div>
        </div>

        {error ? (
          <p className="text-xs" style={{ color: C.neg }}>
            {error}
          </p>
        ) : null}
      </div>

      {/* Results */}
      <div
        className="rounded-xl border p-4"
        style={{ background: C.surface, borderColor: C.border }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4" style={{ color: C.inkMuted }} />
            <h2 className="text-sm font-semibold" style={{ color: C.ink }}>
              {rows == null
                ? "Players"
                : `${total} player${total === 1 ? "" : "s"}`}
            </h2>
            {rows != null && total > rows.length ? (
              <span className="text-xs" style={{ color: C.inkSubtle }}>
                showing {rows.length}
              </span>
            ) : null}
            {pending ? (
              <Loader2
                className="h-3.5 w-3.5 animate-spin"
                style={{ color: C.inkSubtle }}
              />
            ) : null}
          </div>
        </div>

        {rows == null ? (
          <EmptyState C={C}>
            Choose a Facebook page and category above, then press{" "}
            <span style={{ color: C.ink }}>Fetch Data</span>.
          </EmptyState>
        ) : rows.length === 0 ? (
          <EmptyState C={C}>No players match this category right now.</EmptyState>
        ) : (
          <div
            className="overflow-x-auto transition-opacity"
            style={{ opacity: pending ? 0.55 : 1 }}
          >
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr style={{ color: C.inkSubtle }}>
                  <Th>Player name</Th>
                  <Th>Username</Th>
                  <Th align="right">Deposits</Th>
                  <Th align="right">Net revenue</Th>
                  <Th>Last active</Th>
                  <Th>Last outreach</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const lastActiveAt = mostRecent(row.lastDepositAt, row.lastRedeemAt)
                  return (
                    <tr
                      key={row.id}
                      className="border-t"
                      style={{ borderColor: C.border }}
                    >
                      <Td>
                        <Link
                          href={`/playerbase/${row.id}`}
                          className="font-medium hover:underline"
                          style={{ color: C.ink }}
                        >
                          {row.name}
                        </Link>
                      </Td>
                      <Td>
                        <span style={{ color: C.inkMuted }}>
                          {row.username ? `@${row.username}` : "—"}
                        </span>
                      </Td>
                      <Td align="right">
                        <span className={NUM} style={{ color: C.ink }}>
                          {formatAmount(row.allTimeDeposits)}
                        </span>
                      </Td>
                      <Td align="right">
                        <span
                          className={NUM}
                          style={{ color: row.netRevenue < 0 ? C.neg : C.ink }}
                        >
                          {formatAmount(row.netRevenue)}
                        </span>
                      </Td>
                      <Td>
                        <span style={{ color: C.inkMuted }}>
                          {lastActiveAt ? formatRelativeTime(lastActiveAt) : "never"}
                        </span>
                      </Td>
                      <Td>
                        {row.lastContactedAt && row.lastOutcome ? (
                          // Notes get cut off in the column — clicking opens
                          // the approach-history dialog where they're shown
                          // in full.
                          <button
                            type="button"
                            onClick={() => setHistoryTarget(row)}
                            title="View full notes & approach history"
                            className="flex flex-col gap-0.5 text-left transition-opacity hover:opacity-75"
                          >
                            <span style={{ color: C.inkMuted }}>
                              {formatRelativeTime(row.lastContactedAt)}
                            </span>
                            <span
                              className="max-w-[280px] truncate text-[11px]"
                              style={{ color: C.inkSubtle }}
                            >
                              {row.converted
                                ? "Deposited after contact ✅"
                                : OUTCOME_LABELS[row.lastOutcome]}
                              {row.lastNote ? ` · ${row.lastNote}` : ""}
                              {row.lastAgent ? ` · ${row.lastAgent}` : ""}
                            </span>
                          </button>
                        ) : (
                          <span
                            className="text-[11px]"
                            style={{ color: C.inkSubtle }}
                          >
                            never contacted
                          </span>
                        )}
                      </Td>
                      <Td align="right">
                        <div className="flex items-center justify-end gap-1.5">
                          <RowAction
                            label="Mark contacted"
                            onClick={() =>
                              setActionTarget({ row, outcome: "REACHED_OUT" })
                            }
                          >
                            <MessageSquare className="h-4 w-4" />
                          </RowAction>
                          <RowAction
                            label="Mark unreachable"
                            onClick={() =>
                              setActionTarget({ row, outcome: "UNREACHABLE" })
                            }
                          >
                            <Ban className="h-4 w-4" />
                          </RowAction>
                          <RowAction
                            label="Approach history"
                            onClick={() => setHistoryTarget(row)}
                          >
                            <History className="h-4 w-4" />
                          </RowAction>
                        </div>
                      </Td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {query && total > rows.length ? (
              <div className="mt-4 flex justify-center">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => load(query, rows.length, PAGE_SIZE)}
                >
                  Load {Math.min(PAGE_SIZE, total - rows.length)} more
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <OutcomeDialog
        target={actionTarget}
        pageId={pageId}
        onClose={() => setActionTarget(null)}
        onLogged={() => {
          setActionTarget(null)
          // ponytail: past 1000 loaded rows the refresh trims back to 1000; "Load more" recovers the rest.
          if (query) load(query, 0, Math.min(Math.max(rows?.length ?? 0, PAGE_SIZE), 1000))
        }}
      />

      <HistoryDialog
        target={historyTarget}
        onClose={() => setHistoryTarget(null)}
      />

      <CategoriesDialog
        open={categoriesOpen}
        onClose={() => setCategoriesOpen(false)}
      />
    </div>
  )
}

function Field({
  label,
  info,
  children,
}: {
  label: string
  info?: React.ReactNode
  children: React.ReactNode
}) {
  const C = useC()
  return (
    <div className="flex flex-col gap-1.5">
      <span
        className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide"
        style={{ color: C.inkSubtle }}
      >
        {label}
        {info}
      </span>
      {children}
    </div>
  )
}

// Plain, everyday wording so an outreach agent can tell at a glance who's in
// each list and what to do about them. "Quiet" = days since their last deposit
// (a redeposit counts as a deposit here). "Real deposit" means actual money in,
// not a replayed win / redeposit.
const CATEGORY_HELP: { label: string; window: string; body: string }[] = [
  {
    label: "New Arrivals",
    window: "1–3 days",
    body: "Just made their first real deposit, within the last 3 days. Reach out fast and get them to deposit a second time before the excitement fades.",
  },
  {
    label: "Active",
    window: "0–5 days",
    body: "Depositing regularly and haven't gone quiet for more than 5 days. No need to win them back — tell them about new offers or thank them for staying.",
  },
  {
    label: "At-Risk",
    window: "5–10 days",
    body: "Haven't deposited for 5 to 10 days. They're starting to slip — a quick, friendly nudge now is the easiest way to keep them.",
  },
  {
    label: "Cooling",
    window: "10–20 days",
    body: "Quiet for 10 to 20 days. Cooling off — reach out with a reason to come back before they drift further.",
  },
  {
    label: "Dormant",
    window: "20–60 days",
    body: "Nothing for 20 to 60 days. Going quiet, but they still know us — a good offer can bring them back.",
  },
  {
    label: "Inactive",
    window: "60–80 days",
    body: "Almost lost — no deposit for 60 to 80 days. Worth one strong win-back attempt before they're gone for good.",
  },
  {
    label: "Lost",
    window: "80+ days",
    body: "Gone for more than 80 days. Hard to win back, so only message them with a big offer or when you're working the whole list.",
  },
  {
    label: "Leads — never deposited",
    window: "no real deposit",
    body: "Never put real money in — including players who only ever redeposited winnings or got paid out. Your goal is that first real deposit; a welcome bonus usually gets them started.",
  },
  {
    label: "High rollers",
    window: "biggest spenders",
    body: "The players who deposit the most overall. Use the “Min deposit” box to set the bar. Treat them like VIPs with personal messages.",
  },
  {
    label: "Highest net revenue",
    window: "most profitable",
    body: "The players we've made the most money from (deposits minus what they cashed out). Our most valuable people — keep them happy.",
  },
  {
    label: "All players",
    window: "everyone",
    body: "Everyone on the chosen Facebook page, no matter how active. Use the sort and filters to build your own list.",
  },
]

function CategoriesDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const C = useC()
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>What the categories mean</DialogTitle>
          <DialogDescription>
            Each category is just a group of players sorted by how recently
            they&apos;ve deposited (or by how much they&apos;re worth). Pick one
            to get a ready-made list to message.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          {CATEGORY_HELP.map((c) => (
            <div
              key={c.label}
              className="rounded-lg border p-3"
              style={{ borderColor: C.border, background: C.sunken }}
            >
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-sm font-semibold" style={{ color: C.ink }}>
                  {c.label}
                </span>
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                  style={{ background: C.surface, color: C.inkMuted }}
                >
                  {c.window}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: C.inkMuted }}>
                {c.body}
              </p>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Th({
  children,
  align = "left",
}: {
  children: React.ReactNode
  align?: "left" | "right"
}) {
  return (
    <th
      className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-wide ${
        align === "right" ? "text-right" : "text-left"
      }`}
    >
      {children}
    </th>
  )
}

function Td({
  children,
  align = "left",
}: {
  children: React.ReactNode
  align?: "left" | "right"
}) {
  return (
    <td
      className={`px-3 py-2.5 align-middle ${
        align === "right" ? "text-right" : "text-left"
      }`}
    >
      {children}
    </td>
  )
}

function EmptyState({
  children,
  C,
}: {
  children: React.ReactNode
  C: ReturnType<typeof useC>
}) {
  return (
    <div
      className="rounded-lg border border-dashed py-16 text-center text-sm"
      style={{ borderColor: C.border, color: C.inkSubtle }}
    >
      {children}
    </div>
  )
}

// A single bordered icon button, matching the redeem queue's action style.
function RowAction({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  const C = useC()
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
      style={{
        background: C.sunken,
        borderColor: C.borderStrong,
        color: C.inkMuted,
      }}
    >
      {children}
    </button>
  )
}

// Per-outcome copy for the confirmation modal. Only the two outcomes we log
// going forward appear as row actions.
const OUTCOME_DIALOG: Record<
  "REACHED_OUT" | "UNREACHABLE",
  { title: string; blurb: string; confirm: string }
> = {
  REACHED_OUT: {
    title: "Mark as contacted",
    blurb:
      "Records that you messaged this player. Your note (what you offered, their response) shows up next to their name and in their approach history.",
    confirm: "Mark contacted",
  },
  UNREACHABLE: {
    title: "Mark as unreachable",
    blurb:
      "Use when the player blocked us or there's no way to reach them. Add a note saying why so the team doesn't waste time retrying.",
    confirm: "Mark unreachable",
  },
}

function OutcomeDialog({
  target,
  pageId,
  onClose,
  onLogged,
}: {
  target: { row: OutreachRow; outcome: OutreachOutcome } | null
  pageId: string | null
  onClose: () => void
  onLogged: () => void
}) {
  const [note, setNote] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Fall back gracefully for any historical outcome that isn't one of the two.
  const copy =
    target && target.outcome in OUTCOME_DIALOG
      ? OUTCOME_DIALOG[target.outcome as "REACHED_OUT" | "UNREACHABLE"]
      : { title: "Log outreach", blurb: "", confirm: "Save" }

  async function submit() {
    if (!target || !pageId) return
    setPending(true)
    setError(null)
    const res = await logOutreach({
      playerId: target.row.id,
      facebookPageId: pageId,
      outcome: target.outcome,
      note: note.trim() || null,
    })
    setPending(false)
    if ("error" in res) {
      setError(res.error)
      return
    }
    setNote("")
    onLogged()
  }

  return (
    <Dialog
      open={target != null}
      onOpenChange={(open) => {
        if (!open) {
          setNote("")
          setError(null)
          onClose()
        }
      }}
    >
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>
            {copy.title}
            {target ? ` — ${target.row.name}` : ""}
          </DialogTitle>
          <DialogDescription>{copy.blurb}</DialogDescription>
        </DialogHeader>

        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional note (what was offered, response, etc.)"
          rows={3}
        />

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            {copy.confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// Absolute dates for the history timeline — "Jul 1, 2026, 5:31 PM". Relative
// times ("3 days ago") would blur together across a months-long cycle.
const HISTORY_DATE = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

// The full approach → deposit timeline for one player, newest first, fetched
// on open. Lets agents see every past approach (and whether it landed) before
// messaging again.
function HistoryDialog({
  target,
  onClose,
}: {
  target: OutreachRow | null
  onClose: () => void
}) {
  const C = useC()
  const [events, setEvents] = useState<ApproachHistoryEvent[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const playerId = target?.id ?? null

  useEffect(() => {
    if (!playerId) return
    let cancelled = false
    fetchApproachHistory({ playerId }).then((res) => {
      if (cancelled) return
      if ("error" in res) setError(res.error)
      else setEvents(res.events)
    })
    return () => {
      cancelled = true
    }
  }, [playerId])

  return (
    <Dialog
      open={target != null}
      onOpenChange={(open) => {
        if (!open) {
          setEvents(null)
          setError(null)
          onClose()
        }
      }}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>
            Approach history{target ? ` — ${target.name}` : ""}
          </DialogTitle>
          <DialogDescription>
            Every approach sent to this player alongside their deposits, most
            recent first.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p className="text-sm" style={{ color: C.neg }}>
            {error}
          </p>
        ) : events == null ? (
          <div className="flex items-center justify-center py-12">
            <Loader2
              className="h-5 w-5 animate-spin"
              style={{ color: C.inkSubtle }}
            />
          </div>
        ) : events.length === 0 ? (
          <EmptyState C={C}>No approaches or deposits yet.</EmptyState>
        ) : (
          <div className="flex flex-col gap-2">
            {events.map((e, i) => (
              <HistoryEvent key={i} event={e} />
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function HistoryEvent({ event }: { event: ApproachHistoryEvent }) {
  const C = useC()
  const isDeposit = event.kind === "deposit"
  const isBlocked =
    !isDeposit &&
    (event.outcome === "UNREACHABLE" || event.outcome === "DO_NOT_CONTACT")

  return (
    <div
      className="flex items-start gap-3 rounded-lg border p-3"
      style={{ borderColor: C.border, background: C.sunken }}
    >
      <span
        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
        style={{
          borderColor: C.borderStrong,
          background: C.surface,
          color: isDeposit ? C.pos : C.inkMuted,
        }}
      >
        {isDeposit ? (
          <BanknoteArrowDown className="h-4 w-4" />
        ) : isBlocked ? (
          <Ban className="h-4 w-4" />
        ) : (
          <MessageSquare className="h-4 w-4" />
        )}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <span className="flex items-baseline gap-2 text-sm font-semibold">
            {isDeposit ? (
              <>
                <span style={{ color: C.pos }}>
                  Deposited <span className={NUM}>{formatAmount(event.amount)}</span>
                </span>
                {event.isRedeposit ? (
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                    style={{ background: C.surface, color: C.inkMuted }}
                  >
                    redeposit
                  </span>
                ) : null}
              </>
            ) : (
              <span style={{ color: C.ink }}>{OUTCOME_LABELS[event.outcome]}</span>
            )}
          </span>
          <span className="text-[11px]" style={{ color: C.inkSubtle }}>
            {HISTORY_DATE.format(new Date(event.at))}
          </span>
        </div>

        {!isDeposit && event.note ? (
          <p
            className="mt-1 break-words text-xs leading-relaxed"
            style={{ color: C.inkMuted }}
          >
            {event.note}
          </p>
        ) : null}
        {!isDeposit ? (
          <p className="mt-0.5 text-[11px]" style={{ color: C.inkSubtle }}>
            {event.agent}
          </p>
        ) : null}
      </div>
    </div>
  )
}
