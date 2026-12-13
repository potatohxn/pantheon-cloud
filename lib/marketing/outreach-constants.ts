import type { OutreachOutcome } from "@prisma/client"

// Pure constants/types shared by server query code and client UI. No server
// imports here so client components can use it (the server logic lives in
// ./outreach.ts which re-exports these).

export const OUTREACH_SEGMENTS = [
  { key: "new_arrivals", label: "New Arrivals (1–3d)", hint: "First-time depositor — win the 2nd deposit" },
  { key: "active", label: "Active (0–5d)", hint: "Depositing on a streak" },
  { key: "at_risk", label: "At-Risk (5–10d)", hint: "Slipping — nudge now" },
  { key: "cooling", label: "Cooling (10–20d)", hint: "Cooling off" },
  { key: "dormant", label: "Dormant (20–60d)", hint: "Going quiet — win-back" },
  { key: "inactive", label: "Inactive (60–80d)", hint: "Almost lost" },
  { key: "lost", label: "Lost (80d+)", hint: "Long inactive" },
  { key: "leads", label: "Leads — never deposited", hint: "No real deposit yet (redeposit-only counts here)" },
  { key: "high_rollers", label: "High rollers", hint: "Top depositors (use min deposit)" },
  { key: "top_net", label: "Highest net revenue", hint: "Most profitable players" },
  { key: "all", label: "All players", hint: "Everyone on this page" },
] as const

export type OutreachSegment = (typeof OUTREACH_SEGMENTS)[number]["key"]
export const OUTREACH_SEGMENT_KEYS = OUTREACH_SEGMENTS.map((s) => s.key)

// Contact-status filter shown in the outreach controls. "Contacted" means the
// player has at least one OutreachLog row; "not_contacted" means none. Replaces
// the old suppression-window hide/show toggle.
export const OUTREACH_CONTACT_FILTERS = [
  { key: "all", label: "All" },
  { key: "not_contacted", label: "Not contacted" },
  { key: "contacted", label: "Contacted" },
] as const

export type OutreachContactFilter = (typeof OUTREACH_CONTACT_FILTERS)[number]["key"]
export const OUTREACH_CONTACT_FILTER_KEYS = OUTREACH_CONTACT_FILTERS.map((f) => f.key)

export const OUTREACH_SORTS = [
  { key: "net_desc", label: "Highest net revenue" },
  { key: "deposits_desc", label: "Most deposited" },
  { key: "stale_desc", label: "Longest inactive" },
  { key: "recent_desc", label: "Most recently active" },
] as const

export type OutreachSort = (typeof OUTREACH_SORTS)[number]["key"]
export const OUTREACH_SORT_KEYS = OUTREACH_SORTS.map((s) => s.key)

// Agents only log two things: they contacted the player, or the player is
// unreachable (blocked us / no way to reach). Conversion ("did they deposit
// after we reached out?") is detected automatically by comparing the player's
// cached lastDepositAt to the contact time — agents never log it.

// Labels keep every enum value so historical rows still render, even though
// only REACHED_OUT / UNREACHABLE are logged going forward.
export const OUTCOME_LABELS: Record<OutreachOutcome, string> = {
  REACHED_OUT: "Contacted",
  CONVERTED: "Deposited ✅",
  NOT_INTERESTED: "Not interested",
  UNREACHABLE: "Unreachable",
  DO_NOT_CONTACT: "Do not contact",
}

// Outcomes offered as buttons in the log dialog, in display order.
export const OUTCOME_OPTIONS: { value: OutreachOutcome; label: string; hint: string }[] = [
  { value: "REACHED_OUT", label: "Contacted", hint: "Messaged the player" },
  { value: "UNREACHABLE", label: "Unreachable", hint: "Blocked us / no way to reach" },
]

export type OutreachRow = {
  id: string
  name: string
  username: string | null
  allTimeDeposits: number
  allTimeRedeems: number
  netRevenue: number
  lastDepositAt: Date | null
  lastRedeemAt: Date | null
  lastOutcome: OutreachOutcome | null
  lastContactedAt: Date | null
  suppressUntil: Date | null
  lastAgent: string | null
  // The agent's note from the most recent outreach ("300$ approach",
  // "permanent blocked", …) — shown inline in the Last outreach column.
  lastNote: string | null
  // True when the player deposited after the most recent outreach — i.e. the
  // outreach converted. Computed in SQL, not stored.
  converted: boolean
}

export type OutreachPage = { id: string; name: string }

// One entry in a player's approach-history timeline: an agent contact attempt
// (with its note) or a completed deposit. Merged chronologically so agents can
// follow the approach → deposit → quiet → approach-again cycle.
export type ApproachHistoryEvent =
  | {
      kind: "outreach"
      at: Date
      outcome: OutreachOutcome
      note: string | null
      agent: string
    }
  | {
      kind: "deposit"
      at: Date
      amount: number
      isRedeposit: boolean
    }
