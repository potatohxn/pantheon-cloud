import "server-only"

import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { isExecutive } from "@/lib/permission-types"
import {
  type ApproachHistoryEvent,
  type OutreachContactFilter,
  type OutreachPage,
  type OutreachRow,
  type OutreachSegment,
  type OutreachSort,
} from "@/lib/marketing/outreach-constants"

// Re-export the pure constants/types so server callers can keep importing from
// this module (the values themselves live in ./outreach-constants for client use).
export * from "@/lib/marketing/outreach-constants"

// ---------------------------------------------------------------------------
// Page access: executives see only their whitelisted pages; every other role
// (the oversight roles) sees every active page.
// ---------------------------------------------------------------------------

function isOversightRole(role: string): boolean {
  return !isExecutive(role)
}

export async function getOutreachPages(
  userId: string,
  role: string,
): Promise<OutreachPage[]> {
  if (isOversightRole(role)) {
    return prisma.facebookPage.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    })
  }
  const rows = await prisma.agentFacebookWhitelist.findMany({
    where: { agentUserId: userId, facebookPage: { isActive: true } },
    select: { facebookPage: { select: { id: true, name: true } } },
  })
  return rows
    .map((r) => r.facebookPage)
    .sort((a, b) => a.name.localeCompare(b.name))
}

export async function canAccessPage(
  userId: string,
  role: string,
  pageId: string,
): Promise<boolean> {
  if (isOversightRole(role)) return true
  const row = await prisma.agentFacebookWhitelist.findUnique({
    where: {
      agentUserId_facebookPageId: { agentUserId: userId, facebookPageId: pageId },
    },
  })
  return Boolean(row)
}

// ---------------------------------------------------------------------------
// The queue query.
// ---------------------------------------------------------------------------

type OutreachRowRaw = OutreachRow & { totalCount: number }

export type OutreachQueryParams = {
  facebookPageId: string
  segment: OutreachSegment
  sort: OutreachSort
  minDeposit: number
  contactFilter: OutreachContactFilter
  limit?: number
  offset?: number
}

// A player is a "New Arrival" when they have exactly one real (non-redeposit)
// deposit and it happened within the last 3 days — a fresh first-timer we want
// to convert into a second deposit. Reused by `active` so the two buckets stay
// mutually exclusive.
const NEW_ARRIVALS_CONDITION = Prisma.sql`rd.real_count = 1 AND rd.first_real >= now() - interval '3 days'`

// Recency buckets key off the cached lastDepositAt (which, by design, is
// advanced by redeposits too) and require at least one real deposit so that
// redeposit-only players stay in the "leads" bucket instead of leaking in here.
function segmentCondition(segment: OutreachSegment): Prisma.Sql {
  switch (segment) {
    case "new_arrivals":
      return NEW_ARRIVALS_CONDITION
    case "active":
      return Prisma.sql`rd.real_count >= 1 AND p."lastDepositAt" >= now() - interval '5 days' AND NOT (${NEW_ARRIVALS_CONDITION})`
    case "at_risk":
      return Prisma.sql`rd.real_count >= 1 AND p."lastDepositAt" < now() - interval '5 days' AND p."lastDepositAt" >= now() - interval '10 days'`
    case "cooling":
      return Prisma.sql`rd.real_count >= 1 AND p."lastDepositAt" < now() - interval '10 days' AND p."lastDepositAt" >= now() - interval '20 days'`
    case "dormant":
      return Prisma.sql`rd.real_count >= 1 AND p."lastDepositAt" < now() - interval '20 days' AND p."lastDepositAt" >= now() - interval '60 days'`
    case "inactive":
      return Prisma.sql`rd.real_count >= 1 AND p."lastDepositAt" < now() - interval '60 days' AND p."lastDepositAt" >= now() - interval '80 days'`
    case "lost":
      return Prisma.sql`rd.real_count >= 1 AND p."lastDepositAt" < now() - interval '80 days'`
    case "leads":
      // No real deposit ever — includes redeposit-only players.
      return Prisma.sql`rd.real_count = 0`
    case "high_rollers":
      return Prisma.sql`p."allTimeDeposits" > 0`
    case "top_net":
    case "all":
    default:
      return Prisma.sql`TRUE`
  }
}

function contactCondition(filter: OutreachContactFilter): Prisma.Sql {
  switch (filter) {
    case "contacted":
      return Prisma.sql`AND ol."contactedAt" IS NOT NULL`
    case "not_contacted":
      return Prisma.sql`AND ol."contactedAt" IS NULL`
    case "all":
    default:
      return Prisma.empty
  }
}

function orderClause(sort: OutreachSort): Prisma.Sql {
  switch (sort) {
    case "deposits_desc":
      return Prisma.sql`ORDER BY p."allTimeDeposits" DESC`
    case "stale_desc":
      return Prisma.sql`ORDER BY p."lastDepositAt" ASC NULLS LAST`
    case "recent_desc":
      return Prisma.sql`ORDER BY p."lastDepositAt" DESC NULLS LAST`
    case "net_desc":
    default:
      return Prisma.sql`ORDER BY (p."allTimeDeposits" - p."allTimeRedeems") DESC`
  }
}

export async function queryOutreach(
  params: OutreachQueryParams,
): Promise<{ rows: OutreachRow[]; total: number }> {
  const limit = Math.min(params.limit ?? 100, 1000)
  const offset = Math.max(params.offset ?? 0, 0)

  const rows = await prisma.$queryRaw<OutreachRowRaw[]>(Prisma.sql`
    SELECT
      p.id,
      p.name,
      p.username,
      p."allTimeDeposits"::float8 AS "allTimeDeposits",
      p."allTimeRedeems"::float8 AS "allTimeRedeems",
      (p."allTimeDeposits" - p."allTimeRedeems")::float8 AS "netRevenue",
      p."lastDepositAt",
      p."lastRedeemAt",
      ol.outcome AS "lastOutcome",
      ol."contactedAt" AS "lastContactedAt",
      ol."suppressUntil" AS "suppressUntil",
      ol.note AS "lastNote",
      ag.username AS "lastAgent",
      -- Auto-detected conversion: deposited after the most recent outreach.
      COALESCE(
        p."lastDepositAt" IS NOT NULL
          AND ol."contactedAt" IS NOT NULL
          AND p."lastDepositAt" > ol."contactedAt",
        false
      ) AS "converted",
      count(*) OVER()::int AS "totalCount"
    FROM "Player" p
    -- Real (non-redeposit) deposit facts, powering the New Arrivals / Active /
    -- Leads buckets. Off-ledger deposits count — they're still real player money.
    LEFT JOIN LATERAL (
      SELECT count(*)::int AS real_count, min(t."createdAt") AS first_real
      FROM "Transaction" t
      WHERE t."playerId" = p.id
        AND t.type = 'DEPOSIT'
        AND t.status = 'COMPLETED'
        AND t."isRedeposit" = false
    ) rd ON true
    LEFT JOIN LATERAL (
      SELECT o.outcome, o."contactedAt", o."suppressUntil", o."agentId", o.note
      FROM "OutreachLog" o
      WHERE o."playerId" = p.id
      ORDER BY o."contactedAt" DESC
      LIMIT 1
    ) ol ON true
    LEFT JOIN "User" ag ON ag.id = ol."agentId"
    WHERE p."facebookPageId" = ${params.facebookPageId}
      AND p."allTimeDeposits" >= ${params.minDeposit}
      AND (${segmentCondition(params.segment)})
      ${contactCondition(params.contactFilter)}
    ${orderClause(params.sort)}, p.id
    LIMIT ${limit} OFFSET ${offset}
  `)

  return { rows, total: rows[0]?.totalCount ?? 0 }
}

// ---------------------------------------------------------------------------
// Approach history: every outreach attempt against a player interleaved with
// their completed deposits, newest first, so agents can follow the
// approach → deposit → quiet → approach-again cycle.
// ---------------------------------------------------------------------------

// Per-source cap; if a player somehow exceeds it, the newest events win.
const HISTORY_EVENT_CAP = 200

export async function getApproachHistory(
  playerId: string,
): Promise<ApproachHistoryEvent[]> {
  const [logs, deposits] = await Promise.all([
    prisma.outreachLog.findMany({
      where: { playerId },
      orderBy: { contactedAt: "desc" },
      take: HISTORY_EVENT_CAP,
      select: {
        outcome: true,
        note: true,
        contactedAt: true,
        agent: { select: { username: true } },
      },
    }),
    prisma.transaction.findMany({
      where: { playerId, type: "DEPOSIT", status: "COMPLETED" },
      orderBy: { createdAt: "desc" },
      take: HISTORY_EVENT_CAP,
      select: { createdAt: true, finalAmount: true, isRedeposit: true },
    }),
  ])

  const events: ApproachHistoryEvent[] = [
    ...logs.map(
      (l): ApproachHistoryEvent => ({
        kind: "outreach",
        at: l.contactedAt,
        outcome: l.outcome,
        note: l.note,
        agent: l.agent.username,
      }),
    ),
    ...deposits.map(
      (d): ApproachHistoryEvent => ({
        kind: "deposit",
        at: d.createdAt,
        amount: Number(d.finalAmount),
        isRedeposit: d.isRedeposit,
      }),
    ),
  ]

  return events.sort((a, b) => b.at.getTime() - a.at.getTime())
}
