"use server"

import { startOfDay, endOfDay, addDays, startOfWeek, startOfMonth, endOfMonth, subMonths } from "date-fns"
import { toZonedTime, fromZonedTime } from "date-fns-tz"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/session"
import { Prisma } from "@prisma/client"

/**
 * Analytics queries. Asia/Dhaka is used for day boundaries and shift hours.
 * All Decimals are converted to numbers at the boundary so server actions can
 * return them.
 *
 * Filter rules (consistent across every function):
 *   - Only non-ReDeposit COMPLETED deposits and PAID redeems count.
 *   - Deposits: anchor on createdAt.
 *   - Redeems: anchor on redeemCompletedAt (must be non-null).
 *   - Exclude rows in CANCELLED / DECLINED / PENDING / APPROVED states.
 */

const TZ = "Asia/Dhaka"

async function requireSession() {
  const session = await getSession()
  if (!session?.user) throw new Error("Unauthorized")
}

// ============================================================================
// Date helpers — convert a Dhaka YYYY-MM-DD range into UTC Date boundaries.
// ============================================================================

export type DateRange = { from: Date; to: Date }

/** Dhaka day-window [00:00, next day 00:00) for a given offset back in days. */
export async function dhakaDayWindow(daysAgo = 0): Promise<DateRange> {
  const nowDhaka = toZonedTime(new Date(), TZ)
  const dayDhaka = addDays(nowDhaka, -daysAgo)
  return {
    from: fromZonedTime(startOfDay(dayDhaka), TZ),
    to: fromZonedTime(endOfDay(dayDhaka), TZ),
  }
}

/** Dhaka window covering N days ending today. */
export async function dhakaRollingWindow(days: number): Promise<DateRange> {
  const nowDhaka = toZonedTime(new Date(), TZ)
  const firstDay = addDays(nowDhaka, -(days - 1))
  return {
    from: fromZonedTime(startOfDay(firstDay), TZ),
    to: new Date(),
  }
}

/** Calendar week so far (Dhaka): this Monday 00:00 -> now. Mon-only = 1 day. */
export async function dhakaWeekWindow(): Promise<DateRange> {
  const nowDhaka = toZonedTime(new Date(), TZ)
  const weekStart = startOfWeek(nowDhaka, { weekStartsOn: 1 })
  return {
    from: fromZonedTime(startOfDay(weekStart), TZ),
    to: new Date(),
  }
}

/** Calendar month so far (Dhaka): the 1st 00:00 -> now. 2nd = 2 days. */
export async function dhakaMonthWindow(): Promise<DateRange> {
  const nowDhaka = toZonedTime(new Date(), TZ)
  const monthStart = startOfMonth(nowDhaka)
  return {
    from: fromZonedTime(startOfDay(monthStart), TZ),
    to: new Date(),
  }
}

/** Previous calendar month (Dhaka): 1st 00:00 -> last day 23:59:59. */
export async function dhakaLastMonthWindow(): Promise<DateRange> {
  const nowDhaka = toZonedTime(new Date(), TZ)
  const lastMonth = subMonths(nowDhaka, 1)
  return {
    from: fromZonedTime(startOfDay(startOfMonth(lastMonth)), TZ),
    to: fromZonedTime(endOfDay(endOfMonth(lastMonth)), TZ),
  }
}

/**
 * Custom Dhaka window from two YYYY-MM-DD strings (inclusive both ends).
 * Returns null if either string fails to parse so callers can fall back.
 */
export async function dhakaCustomWindow(
  fromYMD: string,
  toYMD: string,
): Promise<DateRange | null> {
  const fromMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromYMD)
  const toMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toYMD)
  if (!fromMatch || !toMatch) return null

  const parse = (m: RegExpExecArray) =>
    new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const fromLocal = parse(fromMatch)
  const toLocal = parse(toMatch)
  const [a, b] = fromLocal <= toLocal ? [fromLocal, toLocal] : [toLocal, fromLocal]

  return {
    from: fromZonedTime(startOfDay(a), TZ),
    to: fromZonedTime(endOfDay(b), TZ),
  }
}

// ============================================================================
// 1. Overall totals — single-row summary
// ============================================================================

export type OverallTotals = {
  depositCount: number
  depositTotal: number
  redeemCount: number
  redeemTotal: number
  // ReDeposits are tracked separately: NOT counted in depositTotal and NOT in net.
  redepositCount: number
  redepositTotal: number
  net: number
}

export async function getOverallTotals(range: DateRange): Promise<OverallTotals> {
  await requireSession()
  const rows = await prisma.$queryRaw<
    {
      deposit_count: bigint
      deposit_total: Prisma.Decimal | null
      redeem_count: bigint
      redeem_total: Prisma.Decimal | null
      redeposit_count: bigint
      redeposit_total: Prisma.Decimal | null
    }[]
  >`
    SELECT
      COUNT(*) FILTER (
        WHERE "type" = 'DEPOSIT'
          AND "status" = 'COMPLETED'
          AND "isRedeposit" = false AND "offLedger" = false
          AND "createdAt" >= ${range.from}
          AND "createdAt" <= ${range.to}
      )::bigint AS deposit_count,
      COALESCE(SUM("finalAmount") FILTER (
        WHERE "type" = 'DEPOSIT'
          AND "status" = 'COMPLETED'
          AND "isRedeposit" = false AND "offLedger" = false
          AND "createdAt" >= ${range.from}
          AND "createdAt" <= ${range.to}
      ), 0)::numeric AS deposit_total,
      COUNT(*) FILTER (
        WHERE "type" = 'REDEEM'
          AND "status" = 'PAID'
          AND "redeemCompletedAt" >= ${range.from}
          AND "redeemCompletedAt" <= ${range.to}
      )::bigint AS redeem_count,
      COALESCE(SUM("finalAmount") FILTER (
        WHERE "type" = 'REDEEM'
          AND "status" = 'PAID'
          AND "redeemCompletedAt" >= ${range.from}
          AND "redeemCompletedAt" <= ${range.to}
      ), 0)::numeric AS redeem_total,
      COUNT(*) FILTER (
        WHERE "type" = 'DEPOSIT'
          AND "status" = 'COMPLETED'
          AND "isRedeposit" = true
          AND "createdAt" >= ${range.from}
          AND "createdAt" <= ${range.to}
      )::bigint AS redeposit_count,
      COALESCE(SUM("finalAmount") FILTER (
        WHERE "type" = 'DEPOSIT'
          AND "status" = 'COMPLETED'
          AND "isRedeposit" = true
          AND "createdAt" >= ${range.from}
          AND "createdAt" <= ${range.to}
      ), 0)::numeric AS redeposit_total
    FROM "Transaction"
  `
  const totals = rows[0]
  const depositTotal = Number(totals?.deposit_total ?? 0)
  const redeemTotal = Number(totals?.redeem_total ?? 0)
  return {
    depositCount: Number(totals?.deposit_count ?? 0),
    depositTotal,
    redeemCount: Number(totals?.redeem_count ?? 0),
    redeemTotal,
    redepositCount: Number(totals?.redeposit_count ?? 0),
    redepositTotal: Number(totals?.redeposit_total ?? 0),
    net: depositTotal - redeemTotal,
  }
}

// ============================================================================
// 2. Breakdown by axis (page / platform / game / agent)
// ============================================================================

export type BreakdownAxis = "page" | "platform" | "game" | "agent"

export type BreakdownRow = {
  id: string
  label: string
  depositCount: number
  depositTotal: number
  redeemCount: number
  redeemTotal: number
  net: number
}

const AXIS_FIELD: Record<BreakdownAxis, string> = {
  page: "facebookPageId",
  platform: "paymentPlatformId",
  game: "gameId",
  agent: "processedByUserId",
}

const AXIS_TABLE: Record<BreakdownAxis, string> = {
  page: '"FacebookPage"',
  platform: '"PaymentPlatform"',
  game: '"Game"',
  agent: '"User"',
}

const AXIS_LABEL_FIELD: Record<BreakdownAxis, string> = {
  page: "name",
  platform: "name",
  game: "name",
  agent: "username",
}

export async function getBreakdown(
  axis: BreakdownAxis,
  range: DateRange,
): Promise<BreakdownRow[]> {
  await requireSession()

  const field = AXIS_FIELD[axis]
  const table = AXIS_TABLE[axis]
  const labelField = AXIS_LABEL_FIELD[axis]

  // Two raw queries (deposits + redeems each grouped by the axis), then join
  // in TS. Cheaper than a single union in SQL and easier to type-narrow.
  const rows = await prisma.$queryRawUnsafe<
    {
      id: string
      label: string
      deposit_count: bigint
      deposit_total: Prisma.Decimal | null
      redeem_count: bigint
      redeem_total: Prisma.Decimal | null
    }[]
  >(`
    WITH deposits AS (
      SELECT "${field}" AS id,
             COUNT(*)::bigint AS deposit_count,
             COALESCE(SUM("finalAmount"), 0)::numeric AS deposit_total
      FROM "Transaction"
      WHERE "type" = 'DEPOSIT'
        AND "status" = 'COMPLETED'
        AND "isRedeposit" = false AND "offLedger" = false
        AND "createdAt" >= $1
        AND "createdAt" <= $2
        AND "${field}" IS NOT NULL
      GROUP BY "${field}"
    ),
    redeems AS (
      SELECT "${field}" AS id,
             COUNT(*)::bigint AS redeem_count,
             COALESCE(SUM("finalAmount"), 0)::numeric AS redeem_total
      FROM "Transaction"
      WHERE "type" = 'REDEEM'
        AND "status" = 'PAID'
        AND "redeemCompletedAt" >= $1
        AND "redeemCompletedAt" <= $2
        AND "${field}" IS NOT NULL
      GROUP BY "${field}"
    )
    SELECT COALESCE(d.id, r.id) AS id,
           t."${labelField}" AS label,
           COALESCE(d.deposit_count, 0)::bigint AS deposit_count,
           COALESCE(d.deposit_total, 0) AS deposit_total,
           COALESCE(r.redeem_count, 0)::bigint AS redeem_count,
           COALESCE(r.redeem_total, 0) AS redeem_total
    FROM deposits d
    FULL OUTER JOIN redeems r ON d.id = r.id
    JOIN ${table} t ON t."id" = COALESCE(d.id, r.id)
    ORDER BY (
      COALESCE(d.deposit_total, 0) + COALESCE(r.redeem_total, 0)
    ) DESC
  `, range.from, range.to)

  return rows.map((r) => {
    const dep = Number(r.deposit_total)
    const red = Number(r.redeem_total)
    return {
      id: r.id,
      label: r.label,
      depositCount: Number(r.deposit_count),
      depositTotal: dep,
      redeemCount: Number(r.redeem_count),
      redeemTotal: red,
      net: dep - red,
    }
  })
}

// ============================================================================
// 3. Time-series by Dhaka day
// ============================================================================

export type DailySeriesRow = {
  date: string // YYYY-MM-DD in Dhaka
  depositTotal: number
  redeemTotal: number
  net: number
}

export async function getDailySeries(range: DateRange): Promise<DailySeriesRow[]> {
  await requireSession()

  const rows = await prisma.$queryRaw<
    {
      d: Date
      deposit_total: Prisma.Decimal | null
      redeem_total: Prisma.Decimal | null
    }[]
  >`
    WITH days AS (
      SELECT generate_series(
        date_trunc('day', ${range.from}::timestamptz AT TIME ZONE 'Asia/Dhaka'),
        date_trunc('day', ${range.to}::timestamptz AT TIME ZONE 'Asia/Dhaka'),
        interval '1 day'
      ) AS d
    ),
    deposits AS (
      SELECT date_trunc('day', "createdAt" AT TIME ZONE 'Asia/Dhaka') AS d,
             COALESCE(SUM("finalAmount"), 0)::numeric AS deposit_total
      FROM "Transaction"
      WHERE "type" = 'DEPOSIT'
        AND "status" = 'COMPLETED'
        AND "isRedeposit" = false AND "offLedger" = false
        AND "createdAt" >= ${range.from}
        AND "createdAt" <= ${range.to}
      GROUP BY d
    ),
    redeems AS (
      SELECT date_trunc('day', "redeemCompletedAt" AT TIME ZONE 'Asia/Dhaka') AS d,
             COALESCE(SUM("finalAmount"), 0)::numeric AS redeem_total
      FROM "Transaction"
      WHERE "type" = 'REDEEM'
        AND "status" = 'PAID'
        AND "redeemCompletedAt" >= ${range.from}
        AND "redeemCompletedAt" <= ${range.to}
      GROUP BY d
    )
    SELECT days.d AS d,
           COALESCE(deposits.deposit_total, 0) AS deposit_total,
           COALESCE(redeems.redeem_total, 0) AS redeem_total
    FROM days
    LEFT JOIN deposits ON deposits.d = days.d
    LEFT JOIN redeems ON redeems.d = days.d
    ORDER BY days.d ASC
  `

  return rows.map((r) => {
    const dep = Number(r.deposit_total)
    const red = Number(r.redeem_total)
    return {
      date: toZonedTime(r.d, TZ).toISOString().slice(0, 10),
      depositTotal: dep,
      redeemTotal: red,
      net: dep - red,
    }
  })
}

// ============================================================================
// 3b. Filtered overall totals (per page/platform/game ID arrays)
// ============================================================================

export type FilterIds = {
  pageIds?: string[] | null
  platformIds?: string[] | null
  gameIds?: string[] | null
}

function filterFragment(filters: FilterIds) {
  const parts: Prisma.Sql[] = []
  if (filters.pageIds && filters.pageIds.length > 0) {
    parts.push(
      Prisma.sql`"facebookPageId" IN (${Prisma.join(filters.pageIds)})`,
    )
  }
  if (filters.platformIds && filters.platformIds.length > 0) {
    // platformIds carry payment SERVICE ids (parents). A transaction links to a
    // wallet (child), so match the service itself OR any wallet under it.
    parts.push(
      Prisma.sql`"paymentPlatformId" IN (
        SELECT pp."id" FROM "PaymentPlatform" pp
        WHERE pp."id" IN (${Prisma.join(filters.platformIds)})
           OR pp."parentId" IN (${Prisma.join(filters.platformIds)})
      )`,
    )
  }
  if (filters.gameIds && filters.gameIds.length > 0) {
    parts.push(Prisma.sql`"gameId" IN (${Prisma.join(filters.gameIds)})`)
  }
  return parts.length ? Prisma.sql` AND ${Prisma.join(parts, " AND ")}` : Prisma.empty
}

export async function getFilteredOverallTotals(
  range: DateRange,
  filters: FilterIds,
): Promise<OverallTotals> {
  await requireSession()
  const f = filterFragment(filters)
  const rows = await prisma.$queryRaw<
    {
      deposit_count: bigint
      deposit_total: Prisma.Decimal | null
      redeem_count: bigint
      redeem_total: Prisma.Decimal | null
      redeposit_count: bigint
      redeposit_total: Prisma.Decimal | null
    }[]
  >(Prisma.sql`
    WITH deposits AS (
      SELECT COUNT(*)::bigint AS c, COALESCE(SUM("finalAmount"),0)::numeric AS t
      FROM "Transaction"
      WHERE "type"='DEPOSIT' AND "status"='COMPLETED' AND "isRedeposit" = false AND "offLedger" = false
        AND "createdAt" >= ${range.from} AND "createdAt" <= ${range.to}${f}
    ),
    redeems AS (
      SELECT COUNT(*)::bigint AS c, COALESCE(SUM("finalAmount"),0)::numeric AS t
      FROM "Transaction"
      WHERE "type"='REDEEM' AND "status"='PAID'
        AND "redeemCompletedAt" >= ${range.from}
        AND "redeemCompletedAt" <= ${range.to}${f}
    ),
    redeposits AS (
      SELECT COUNT(*)::bigint AS c, COALESCE(SUM("finalAmount"),0)::numeric AS t
      FROM "Transaction"
      WHERE "type"='DEPOSIT' AND "status"='COMPLETED' AND "isRedeposit" = true
        AND "createdAt" >= ${range.from} AND "createdAt" <= ${range.to}${f}
    )
    SELECT
      deposits.c AS deposit_count,
      deposits.t AS deposit_total,
      redeems.c AS redeem_count,
      redeems.t AS redeem_total,
      redeposits.c AS redeposit_count,
      redeposits.t AS redeposit_total
    FROM deposits CROSS JOIN redeems CROSS JOIN redeposits
  `)
  const totals = rows[0]
  const depositTotal = Number(totals?.deposit_total ?? 0)
  const redeemTotal = Number(totals?.redeem_total ?? 0)
  return {
    depositCount: Number(totals?.deposit_count ?? 0),
    depositTotal,
    redeemCount: Number(totals?.redeem_count ?? 0),
    redeemTotal,
    redepositCount: Number(totals?.redeposit_count ?? 0),
    redepositTotal: Number(totals?.redeposit_total ?? 0),
    net: depositTotal - redeemTotal,
  }
}

export async function getFilteredDailySeries(
  range: DateRange,
  filters: FilterIds,
): Promise<DailySeriesRow[]> {
  await requireSession()
  const f = filterFragment(filters)
  const rows = await prisma.$queryRaw<
    { d: Date; deposit_total: Prisma.Decimal | null; redeem_total: Prisma.Decimal | null }[]
  >(Prisma.sql`
    WITH days AS (
      SELECT generate_series(
        date_trunc('day', ${range.from}::timestamptz AT TIME ZONE 'Asia/Dhaka'),
        date_trunc('day', ${range.to}::timestamptz AT TIME ZONE 'Asia/Dhaka'),
        interval '1 day'
      ) AS d
    ),
    deposits AS (
      SELECT date_trunc('day', "createdAt" AT TIME ZONE 'Asia/Dhaka') AS d,
             COALESCE(SUM("finalAmount"),0)::numeric AS deposit_total
      FROM "Transaction"
      WHERE "type"='DEPOSIT' AND "status"='COMPLETED' AND "isRedeposit" = false AND "offLedger" = false
        AND "createdAt" >= ${range.from} AND "createdAt" <= ${range.to}${f}
      GROUP BY d
    ),
    redeems AS (
      SELECT date_trunc('day', "redeemCompletedAt" AT TIME ZONE 'Asia/Dhaka') AS d,
             COALESCE(SUM("finalAmount"),0)::numeric AS redeem_total
      FROM "Transaction"
      WHERE "type"='REDEEM' AND "status"='PAID'
        AND "redeemCompletedAt" >= ${range.from}
        AND "redeemCompletedAt" <= ${range.to}${f}
      GROUP BY d
    )
    SELECT days.d AS d,
           COALESCE(deposits.deposit_total, 0) AS deposit_total,
           COALESCE(redeems.redeem_total, 0) AS redeem_total
    FROM days
    LEFT JOIN deposits ON deposits.d = days.d
    LEFT JOIN redeems ON redeems.d = days.d
    ORDER BY days.d ASC
  `)
  return rows.map((r) => {
    const dep = Number(r.deposit_total)
    const red = Number(r.redeem_total)
    return {
      date: toZonedTime(r.d, TZ).toISOString().slice(0, 10),
      depositTotal: dep,
      redeemTotal: red,
      net: dep - red,
    }
  })
}

export async function getFilteredBreakdown(
  axis: BreakdownAxis,
  range: DateRange,
  filters: FilterIds,
): Promise<BreakdownRow[]> {
  await requireSession()
  const field = AXIS_FIELD[axis]
  const table = AXIS_TABLE[axis]
  const labelField = AXIS_LABEL_FIELD[axis]
  const f = filterFragment(filters)
  const rows = await prisma.$queryRaw<
    {
      id: string
      label: string
      deposit_count: bigint
      deposit_total: Prisma.Decimal | null
      redeem_count: bigint
      redeem_total: Prisma.Decimal | null
    }[]
  >(Prisma.sql`
    WITH deposits AS (
      SELECT "${Prisma.raw(field)}" AS id,
             COUNT(*)::bigint AS deposit_count,
             COALESCE(SUM("finalAmount"),0)::numeric AS deposit_total
      FROM "Transaction"
      WHERE "type"='DEPOSIT' AND "status"='COMPLETED' AND "isRedeposit" = false AND "offLedger" = false
        AND "createdAt" >= ${range.from} AND "createdAt" <= ${range.to}
        AND "${Prisma.raw(field)}" IS NOT NULL${f}
      GROUP BY "${Prisma.raw(field)}"
    ),
    redeems AS (
      SELECT "${Prisma.raw(field)}" AS id,
             COUNT(*)::bigint AS redeem_count,
             COALESCE(SUM("finalAmount"),0)::numeric AS redeem_total
      FROM "Transaction"
      WHERE "type"='REDEEM' AND "status"='PAID'
        AND "redeemCompletedAt" >= ${range.from}
        AND "redeemCompletedAt" <= ${range.to}
        AND "${Prisma.raw(field)}" IS NOT NULL${f}
      GROUP BY "${Prisma.raw(field)}"
    )
    SELECT COALESCE(d.id, r.id) AS id,
           t."${Prisma.raw(labelField)}" AS label,
           COALESCE(d.deposit_count, 0)::bigint AS deposit_count,
           COALESCE(d.deposit_total, 0) AS deposit_total,
           COALESCE(r.redeem_count, 0)::bigint AS redeem_count,
           COALESCE(r.redeem_total, 0) AS redeem_total
    FROM deposits d
    FULL OUTER JOIN redeems r ON d.id = r.id
    JOIN ${Prisma.raw(table)} t ON t."id" = COALESCE(d.id, r.id)
    ORDER BY (COALESCE(d.deposit_total,0) + COALESCE(r.redeem_total,0)) DESC
  `)
  return rows.map((r) => {
    const dep = Number(r.deposit_total)
    const red = Number(r.redeem_total)
    return {
      id: r.id,
      label: r.label,
      depositCount: Number(r.deposit_count),
      depositTotal: dep,
      redeemCount: Number(r.redeem_count),
      redeemTotal: red,
      net: dep - red,
    }
  })
}

// ============================================================================
// 3b-bis. Combined analysis payload — lets the Analysis page refetch on the
// client (preset / custom range / filters) without putting state in the URL.
// ============================================================================

export type AnalysisData = {
  totals: OverallTotals
  series: DailySeriesRow[]
  /** Hour-by-hour deposits/redeems — only present when the range is one Dhaka day. */
  hourly: HourlySeriesRow[] | null
  byPage: BreakdownRow[]
  byPlatform: BreakdownRow[]
  byGame: BreakdownRow[]
}

/** Resolve a preset (+ optional custom YMD bounds) into a Dhaka DateRange. */
async function windowForPreset(
  preset: string,
  from?: string | null,
  to?: string | null,
): Promise<DateRange> {
  if (preset === "custom" && from && to) {
    return (await dhakaCustomWindow(from, to)) ?? (await dhakaDayWindow(0))
  }
  if (preset === "yesterday") return dhakaDayWindow(1)
  if (preset === "week") return dhakaWeekWindow()
  if (preset === "month") return dhakaMonthWindow()
  if (preset === "lastMonth") return dhakaLastMonthWindow()
  return dhakaDayWindow(0)
}

export async function getAnalysisData(input: {
  preset: string
  from?: string | null
  to?: string | null
  pageIds?: string[]
  platformIds?: string[]
  gameIds?: string[]
}): Promise<AnalysisData> {
  await requireSession()

  const window = await windowForPreset(input.preset, input.from, input.to)

  const filters: FilterIds = {
    pageIds: input.pageIds?.length ? input.pageIds : null,
    platformIds: input.platformIds?.length ? input.platformIds : null,
    gameIds: input.gameIds?.length ? input.gameIds : null,
  }

  // Same Dhaka calendar day at both ends -> the window is a single day, so
  // the hourly breakdown is meaningful (matches getShiftAnalysisData).
  const dayOf = (d: Date) => toZonedTime(d, TZ).toISOString().slice(0, 10)
  const isSingleDay = dayOf(window.from) === dayOf(window.to)

  const [totals, series, hourly, byPage, byPlatform, byGame] = await Promise.all([
    getFilteredOverallTotals(window, filters),
    getFilteredDailySeries(window, filters),
    isSingleDay ? getHourlySeries(window, filters) : Promise.resolve(null),
    getFilteredBreakdown("page", window, filters),
    getFilteredBreakdown("platform", window, filters),
    getFilteredBreakdown("game", window, filters),
  ])
  return { totals, series, hourly, byPage, byPlatform, byGame }
}

// Per Dhaka day, deposits and redeems each split across the 3 shifts — for a
// stacked over-time bar chart (each day's deposit/redeem bar divided by shift).
export type ShiftSeriesRow = {
  date: string
  depNight: number
  depMorning: number
  depEvening: number
  redNight: number
  redMorning: number
  redEvening: number
}

export async function getShiftDailySeries(
  range: DateRange,
  filters: FilterIds = {},
): Promise<ShiftSeriesRow[]> {
  await requireSession()
  const rows = await prisma.$queryRaw<
    {
      date: string
      shift: "night" | "morning" | "evening"
      dep_total: Prisma.Decimal | null
      red_total: Prisma.Decimal | null
    }[]
  >`
    WITH days AS (
      SELECT generate_series(
        date_trunc('day', ${range.from}::timestamptz AT TIME ZONE 'Asia/Dhaka'),
        date_trunc('day', ${range.to}::timestamptz AT TIME ZONE 'Asia/Dhaka'),
        interval '1 day'
      )::date AS d
    ),
    shifts AS ( SELECT unnest(ARRAY['night','morning','evening']) AS shift ),
    grid AS ( SELECT d, shift FROM days CROSS JOIN shifts ),
    dep AS (
      SELECT date_trunc('day', "createdAt" AT TIME ZONE 'Asia/Dhaka')::date AS d,
        CASE
          WHEN extract(hour from "createdAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 0 AND 7 THEN 'night'
          WHEN extract(hour from "createdAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 8 AND 15 THEN 'morning'
          ELSE 'evening'
        END AS shift,
        COALESCE(SUM("finalAmount"),0)::numeric AS total
      FROM "Transaction"
      WHERE "type"='DEPOSIT' AND "status"='COMPLETED' AND "isRedeposit"=false AND "offLedger" = false
        AND "createdAt" >= ${range.from} AND "createdAt" <= ${range.to}${filterFragment(filters)}
      GROUP BY 1, 2
    ),
    red AS (
      SELECT date_trunc('day', "redeemCompletedAt" AT TIME ZONE 'Asia/Dhaka')::date AS d,
        CASE
          WHEN extract(hour from "redeemCompletedAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 0 AND 7 THEN 'night'
          WHEN extract(hour from "redeemCompletedAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 8 AND 15 THEN 'morning'
          ELSE 'evening'
        END AS shift,
        COALESCE(SUM("finalAmount"),0)::numeric AS total
      FROM "Transaction"
      WHERE "type"='REDEEM' AND "status"='PAID'
        AND "redeemCompletedAt" >= ${range.from} AND "redeemCompletedAt" <= ${range.to}${filterFragment(filters)}
      GROUP BY 1, 2
    )
    SELECT to_char(grid.d, 'YYYY-MM-DD') AS date, grid.shift AS shift,
      COALESCE(dep.total, 0) AS dep_total,
      COALESCE(red.total, 0) AS red_total
    FROM grid
    LEFT JOIN dep ON dep.d = grid.d AND dep.shift = grid.shift
    LEFT JOIN red ON red.d = grid.d AND red.shift = grid.shift
    ORDER BY grid.d ASC, grid.shift
  `
  const map = new Map<string, ShiftSeriesRow>()
  for (const r of rows) {
    if (!map.has(r.date)) {
      map.set(r.date, {
        date: r.date,
        depNight: 0, depMorning: 0, depEvening: 0,
        redNight: 0, redMorning: 0, redEvening: 0,
      })
    }
    const row = map.get(r.date)!
    const dep = Number(r.dep_total)
    const red = Number(r.red_total)
    if (r.shift === "night") { row.depNight = dep; row.redNight = red }
    else if (r.shift === "morning") { row.depMorning = dep; row.redMorning = red }
    else { row.depEvening = dep; row.redEvening = red }
  }
  return Array.from(map.values())
}

// Per Dhaka hour (0-23), deposit and redeem totals — for the single-day
// hourly chart. Only meaningful when the range covers one Dhaka day.
export type HourlySeriesRow = {
  hour: number // 0-23 in Dhaka
  depositTotal: number
  redeemTotal: number
  net: number
}

export async function getHourlySeries(
  range: DateRange,
  filters: FilterIds = {},
): Promise<HourlySeriesRow[]> {
  await requireSession()
  const f = filterFragment(filters)
  const rows = await prisma.$queryRaw<
    {
      h: number
      deposit_total: Prisma.Decimal | null
      redeem_total: Prisma.Decimal | null
    }[]
  >(Prisma.sql`
    WITH hours AS ( SELECT generate_series(0, 23) AS h ),
    deposits AS (
      SELECT extract(hour from "createdAt" AT TIME ZONE 'Asia/Dhaka')::int AS h,
             COALESCE(SUM("finalAmount"), 0)::numeric AS deposit_total
      FROM "Transaction"
      WHERE "type" = 'DEPOSIT' AND "status" = 'COMPLETED' AND "isRedeposit" = false AND "offLedger" = false
        AND "createdAt" >= ${range.from} AND "createdAt" <= ${range.to}${f}
      GROUP BY h
    ),
    redeems AS (
      SELECT extract(hour from "redeemCompletedAt" AT TIME ZONE 'Asia/Dhaka')::int AS h,
             COALESCE(SUM("finalAmount"), 0)::numeric AS redeem_total
      FROM "Transaction"
      WHERE "type" = 'REDEEM' AND "status" = 'PAID'
        AND "redeemCompletedAt" >= ${range.from}
        AND "redeemCompletedAt" <= ${range.to}${f}
      GROUP BY h
    )
    SELECT hours.h AS h,
           COALESCE(deposits.deposit_total, 0) AS deposit_total,
           COALESCE(redeems.redeem_total, 0) AS redeem_total
    FROM hours
    LEFT JOIN deposits ON deposits.h = hours.h
    LEFT JOIN redeems ON redeems.h = hours.h
    ORDER BY hours.h ASC
  `)
  return rows.map((r) => {
    const dep = Number(r.deposit_total)
    const red = Number(r.redeem_total)
    return {
      hour: Number(r.h),
      depositTotal: dep,
      redeemTotal: red,
      net: dep - red,
    }
  })
}

export type ShiftAnalysisData = {
  shiftTotals: ShiftBreakdown
  series: ShiftSeriesRow[]
  /** Hour-by-hour deposits/redeems — only present when the range is one Dhaka day. */
  hourly: HourlySeriesRow[] | null
  byPage: ShiftAxisRow[]
  byPlatform: ShiftAxisRow[]
  byGame: ShiftAxisRow[]
}

export async function getShiftAnalysisData(input: {
  preset: string
  from?: string | null
  to?: string | null
  pageIds?: string[]
  platformIds?: string[]
  gameIds?: string[]
}): Promise<ShiftAnalysisData> {
  await requireSession()
  const window = await windowForPreset(input.preset, input.from, input.to)
  const filters: FilterIds = {
    pageIds: input.pageIds?.length ? input.pageIds : null,
    platformIds: input.platformIds?.length ? input.platformIds : null,
    gameIds: input.gameIds?.length ? input.gameIds : null,
  }
  // Same Dhaka calendar day at both ends -> the window is a single day, so
  // the hourly breakdown is meaningful (matches the daily-series day mapping).
  const dayOf = (d: Date) => toZonedTime(d, TZ).toISOString().slice(0, 10)
  const isSingleDay = dayOf(window.from) === dayOf(window.to)
  const [shiftTotals, series, hourly, byPage, byPlatform, byGame] = await Promise.all([
    getShiftBreakdown(window, filters),
    getShiftDailySeries(window, filters),
    isSingleDay ? getHourlySeries(window, filters) : Promise.resolve(null),
    getShiftBreakdownByAxis("page", window, filters),
    getShiftBreakdownByAxis("platform", window, filters),
    getShiftBreakdownByAxis("game", window, filters),
  ])
  return { shiftTotals, series, hourly, byPage, byPlatform, byGame }
}

// ============================================================================
// 3c. Single-player analytics (player profile "Analyze" panel)
// ============================================================================

export type PlayerAnalytics = {
  /** ISO timestamp of the player's most recent PAID redeem, or null if none. */
  lastPaidRedeemAt: string | null
  /** finalAmount of that last paid redeem (0 when none). */
  lastPaidRedeemAmount: number
  /**
   * Sum of fresh deposits (COMPLETED, non-ReDeposit) made after the last paid
   * redeem. When the player has never had a paid redeem, this is their all-time
   * fresh-deposit total (everything counts as "after" nothing).
   */
  depositAfterLastRedeem: number
  depositThisWeek: number
  redeemThisWeek: number
  depositThisMonth: number
  redeemThisMonth: number
}

/** Deposit (fresh) + paid-redeem totals for one player within a window. */
async function playerWindowTotals(
  playerId: string,
  range: DateRange,
): Promise<{ deposit: number; redeem: number }> {
  const rows = await prisma.$queryRaw<
    { deposit_total: Prisma.Decimal | null; redeem_total: Prisma.Decimal | null }[]
  >`
    SELECT
      COALESCE(SUM("finalAmount") FILTER (
        WHERE "type" = 'DEPOSIT'
          AND "status" = 'COMPLETED'
          AND "isRedeposit" = false
          AND "createdAt" >= ${range.from}
          AND "createdAt" <= ${range.to}
      ), 0)::numeric AS deposit_total,
      COALESCE(SUM("finalAmount") FILTER (
        WHERE "type" = 'REDEEM'
          AND "status" = 'PAID'
          AND "redeemCompletedAt" >= ${range.from}
          AND "redeemCompletedAt" <= ${range.to}
      ), 0)::numeric AS redeem_total
    FROM "Transaction"
    WHERE "playerId" = ${playerId}
  `
  return {
    deposit: Number(rows[0]?.deposit_total ?? 0),
    redeem: Number(rows[0]?.redeem_total ?? 0),
  }
}

export async function getPlayerAnalytics(
  playerId: string,
): Promise<PlayerAnalytics> {
  await requireSession()

  const [weekWindow, monthWindow] = await Promise.all([
    dhakaRollingWindow(7),
    dhakaRollingWindow(30),
  ])

  // Most recent paid redeem — anchor for the "deposit after last redeem" figure.
  const lastRedeemRows = await prisma.$queryRaw<
    { at: Date | null; amt: Prisma.Decimal | null }[]
  >`
    SELECT "redeemCompletedAt" AS at, "finalAmount" AS amt
    FROM "Transaction"
    WHERE "playerId" = ${playerId}
      AND "type" = 'REDEEM'
      AND "status" = 'PAID'
      AND "redeemCompletedAt" IS NOT NULL
    ORDER BY "redeemCompletedAt" DESC
    LIMIT 1
  `
  const lastPaidRedeemAt = lastRedeemRows[0]?.at ?? null
  const lastPaidRedeemAmount = Number(lastRedeemRows[0]?.amt ?? 0)

  const [afterRedeemRows, week, month] = await Promise.all([
    prisma.$queryRaw<{ total: Prisma.Decimal | null }[]>`
      SELECT COALESCE(SUM("finalAmount"), 0)::numeric AS total
      FROM "Transaction"
      WHERE "playerId" = ${playerId}
        AND "type" = 'DEPOSIT'
        AND "status" = 'COMPLETED'
        AND "isRedeposit" = false
        ${lastPaidRedeemAt ? Prisma.sql`AND "createdAt" > ${lastPaidRedeemAt}` : Prisma.empty}
    `,
    playerWindowTotals(playerId, weekWindow),
    playerWindowTotals(playerId, monthWindow),
  ])

  return {
    lastPaidRedeemAt: lastPaidRedeemAt ? lastPaidRedeemAt.toISOString() : null,
    lastPaidRedeemAmount,
    depositAfterLastRedeem: Number(afterRedeemRows[0]?.total ?? 0),
    depositThisWeek: week.deposit,
    redeemThisWeek: week.redeem,
    depositThisMonth: month.deposit,
    redeemThisMonth: month.redeem,
  }
}

// ============================================================================
// 4. Shift-hour breakdown (Dhaka shifts: night 0-8, morning 8-16, evening 16-24)
// ============================================================================

export type Shift = "night" | "morning" | "evening"

export type ShiftBreakdown = Record<
  Shift,
  { depositTotal: number; redepositTotal: number; redeemTotal: number; net: number }
>

export async function getShiftBreakdown(
  range: DateRange,
  filters: FilterIds = {},
): Promise<ShiftBreakdown> {
  await requireSession()

  const rows = await prisma.$queryRaw<
    {
      shift: Shift
      deposit_total: Prisma.Decimal | null
      redeposit_total: Prisma.Decimal | null
      redeem_total: Prisma.Decimal | null
    }[]
  >`
    WITH deposits AS (
      SELECT
        CASE
          WHEN extract(hour from "createdAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 0 AND 7 THEN 'night'
          WHEN extract(hour from "createdAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 8 AND 15 THEN 'morning'
          ELSE 'evening'
        END AS shift,
        COALESCE(SUM("finalAmount"), 0)::numeric AS deposit_total
      FROM "Transaction"
      WHERE "type" = 'DEPOSIT' AND "status" = 'COMPLETED' AND "isRedeposit" = false AND "offLedger" = false
        AND "createdAt" >= ${range.from} AND "createdAt" <= ${range.to}${filterFragment(filters)}
      GROUP BY shift
    ),
    redeposits AS (
      SELECT
        CASE
          WHEN extract(hour from "createdAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 0 AND 7 THEN 'night'
          WHEN extract(hour from "createdAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 8 AND 15 THEN 'morning'
          ELSE 'evening'
        END AS shift,
        COALESCE(SUM("finalAmount"), 0)::numeric AS redeposit_total
      FROM "Transaction"
      WHERE "type" = 'DEPOSIT' AND "status" = 'COMPLETED' AND "isRedeposit" = true
        AND "createdAt" >= ${range.from} AND "createdAt" <= ${range.to}${filterFragment(filters)}
      GROUP BY shift
    ),
    redeems AS (
      SELECT
        CASE
          WHEN extract(hour from "redeemCompletedAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 0 AND 7 THEN 'night'
          WHEN extract(hour from "redeemCompletedAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 8 AND 15 THEN 'morning'
          ELSE 'evening'
        END AS shift,
        COALESCE(SUM("finalAmount"), 0)::numeric AS redeem_total
      FROM "Transaction"
      WHERE "type" = 'REDEEM' AND "status" = 'PAID'
        AND "redeemCompletedAt" >= ${range.from} AND "redeemCompletedAt" <= ${range.to}${filterFragment(filters)}
      GROUP BY shift
    )
    SELECT s.shift AS shift,
           COALESCE(deposits.deposit_total, 0) AS deposit_total,
           COALESCE(redeposits.redeposit_total, 0) AS redeposit_total,
           COALESCE(redeems.redeem_total, 0) AS redeem_total
    FROM (SELECT unnest(ARRAY['night','morning','evening']) AS shift) s
    LEFT JOIN deposits ON deposits.shift = s.shift
    LEFT JOIN redeposits ON redeposits.shift = s.shift
    LEFT JOIN redeems ON redeems.shift = s.shift
  `

  const result: ShiftBreakdown = {
    night: { depositTotal: 0, redepositTotal: 0, redeemTotal: 0, net: 0 },
    morning: { depositTotal: 0, redepositTotal: 0, redeemTotal: 0, net: 0 },
    evening: { depositTotal: 0, redepositTotal: 0, redeemTotal: 0, net: 0 },
  }
  for (const r of rows) {
    const dep = Number(r.deposit_total)
    const red = Number(r.redeem_total)
    result[r.shift] = {
      depositTotal: dep,
      redepositTotal: Number(r.redeposit_total),
      redeemTotal: red,
      net: dep - red,
    }
  }
  return result
}

// ============================================================================
// 5. Shift breakdown by axis (each entity, sub-divided into night/morning/evening)
// ============================================================================

export type ShiftAxisRow = {
  id: string
  label: string
  night: { depositTotal: number; redeemTotal: number; depositCount: number; redeemCount: number; net: number }
  morning: { depositTotal: number; redeemTotal: number; depositCount: number; redeemCount: number; net: number }
  evening: { depositTotal: number; redeemTotal: number; depositCount: number; redeemCount: number; net: number }
}

export async function getShiftBreakdownByAxis(
  axis: BreakdownAxis,
  range: DateRange,
  filters: FilterIds = {},
): Promise<ShiftAxisRow[]> {
  await requireSession()
  const field = AXIS_FIELD[axis]
  const table = AXIS_TABLE[axis]
  const labelField = AXIS_LABEL_FIELD[axis]
  const f = filterFragment(filters)

  const rows = await prisma.$queryRaw<
    {
      id: string
      label: string
      shift: Shift
      dep_count: bigint
      dep_total: Prisma.Decimal | null
      red_count: bigint
      red_total: Prisma.Decimal | null
    }[]
  >(Prisma.sql`
    WITH deposits AS (
      SELECT "${Prisma.raw(field)}" AS id,
             CASE
               WHEN extract(hour from "createdAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 0 AND 7 THEN 'night'
               WHEN extract(hour from "createdAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 8 AND 15 THEN 'morning'
               ELSE 'evening'
             END AS shift,
             COUNT(*)::bigint AS dep_count,
             COALESCE(SUM("finalAmount"),0)::numeric AS dep_total
      FROM "Transaction"
      WHERE "type"='DEPOSIT' AND "status"='COMPLETED' AND "isRedeposit" = false AND "offLedger" = false
        AND "createdAt" >= ${range.from} AND "createdAt" <= ${range.to}
        AND "${Prisma.raw(field)}" IS NOT NULL${f}
      GROUP BY "${Prisma.raw(field)}", shift
    ),
    redeems AS (
      SELECT "${Prisma.raw(field)}" AS id,
             CASE
               WHEN extract(hour from "redeemCompletedAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 0 AND 7 THEN 'night'
               WHEN extract(hour from "redeemCompletedAt" AT TIME ZONE 'Asia/Dhaka') BETWEEN 8 AND 15 THEN 'morning'
               ELSE 'evening'
             END AS shift,
             COUNT(*)::bigint AS red_count,
             COALESCE(SUM("finalAmount"),0)::numeric AS red_total
      FROM "Transaction"
      WHERE "type"='REDEEM' AND "status"='PAID'
        AND "redeemCompletedAt" >= ${range.from} AND "redeemCompletedAt" <= ${range.to}
        AND "${Prisma.raw(field)}" IS NOT NULL${f}
      GROUP BY "${Prisma.raw(field)}", shift
    )
    SELECT COALESCE(d.id, r.id) AS id,
           t."${Prisma.raw(labelField)}" AS label,
           COALESCE(d.shift, r.shift) AS shift,
           COALESCE(d.dep_count, 0)::bigint AS dep_count,
           COALESCE(d.dep_total, 0) AS dep_total,
           COALESCE(r.red_count, 0)::bigint AS red_count,
           COALESCE(r.red_total, 0) AS red_total
    FROM deposits d
    FULL OUTER JOIN redeems r ON d.id = r.id AND d.shift = r.shift
    JOIN ${Prisma.raw(table)} t ON t."id" = COALESCE(d.id, r.id)
  `)

  // Group rows by entity ID into per-shift breakdown.
  const map = new Map<string, ShiftAxisRow>()
  for (const r of rows) {
    if (!map.has(r.id)) {
      map.set(r.id, {
        id: r.id,
        label: r.label,
        night: { depositTotal: 0, redeemTotal: 0, depositCount: 0, redeemCount: 0, net: 0 },
        morning: { depositTotal: 0, redeemTotal: 0, depositCount: 0, redeemCount: 0, net: 0 },
        evening: { depositTotal: 0, redeemTotal: 0, depositCount: 0, redeemCount: 0, net: 0 },
      })
    }
    const entry = map.get(r.id)!
    const dep = Number(r.dep_total)
    const red = Number(r.red_total)
    entry[r.shift].depositTotal += dep
    entry[r.shift].redeemTotal += red
    entry[r.shift].depositCount += Number(r.dep_count)
    entry[r.shift].redeemCount += Number(r.red_count)
    entry[r.shift].net = entry[r.shift].depositTotal - entry[r.shift].redeemTotal
  }

  return Array.from(map.values()).sort((a, b) => {
    const aTotal = a.night.depositTotal + a.morning.depositTotal + a.evening.depositTotal +
      a.night.redeemTotal + a.morning.redeemTotal + a.evening.redeemTotal
    const bTotal = b.night.depositTotal + b.morning.depositTotal + b.evening.depositTotal +
      b.night.redeemTotal + b.morning.redeemTotal + b.evening.redeemTotal
    return bTotal - aTotal
  })
}
