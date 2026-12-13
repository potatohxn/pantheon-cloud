import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { dhakaDayWindow } from "@/lib/analytics"
import { isExecutive } from "@/lib/agent-scope"
import { getSession } from "@/lib/session"

export const VALID_TYPES = ["all", "DEPOSIT", "REDEEM"] as const
export const VALID_STATUSES = [
  "all",
  "PENDING",
  "APPROVED",
  "COMPLETED",
  "PAID",
  "DECLINED",
  "CANCELLED",
  "REDEPOSIT",
] as const

export type TxType = (typeof VALID_TYPES)[number]
export type TxStatus = (typeof VALID_STATUSES)[number]
export type ListScope = "all" | "DEPOSIT" | "REDEEM"

// Page size for the transactions list. Infinite scroll loads one page per
// request as the viewer reaches the bottom.
export const TX_PAGE_SIZE = 100

// Everything the list needs to run a query. Held in client state and sent to
// the server action on every change — the URL stays clean.
export type TxFilterInput = {
  scope: ListScope
  recentTwoDaysOnly: boolean
  type: TxType
  status: TxStatus
  playerId: string | null
  gameId: string | null
  facebookPageId: string | null
  staffId: string | null
  // Rows already loaded; the next page starts after this. 0/omitted = first page.
  offset?: number
}

export type TxRowData = {
  id: string
  type: string
  status: string
  isRedeposit: boolean
  amount: number
  playerName: string
  agentUsername: string
  createdAt: string
}

type TransactionRecord = {
  id: string
  type: string
  status: string
  finalAmount: Prisma.Decimal
  isRedeposit: boolean
  createdAt: Date
  playerName: string
  agentUsername: string | null
}

/**
 * Runs the transaction-list query for the given filters. Plain async (not a
 * server action) so it can be called both from the initial server render and
 * from the `fetchTransactions` action. Scope clamps the type: a DEPOSIT/REDEEM
 * page can never widen to other types regardless of the requested `type`.
 */
export async function queryTransactions(
  input: TxFilterInput,
): Promise<{ rows: TxRowData[]; hasMore: boolean }> {
  const includeType = input.scope === "all"
  const type: TxType = !includeType
    ? input.scope
    : (VALID_TYPES as readonly string[]).includes(input.type)
      ? input.type
      : "all"
  const status: TxStatus = (VALID_STATUSES as readonly string[]).includes(
    input.status,
  )
    ? input.status
    : "all"

  const window = input.recentTwoDaysOnly
    ? {
        from: (await dhakaDayWindow(1)).from,
        to: (await dhakaDayWindow(0)).to,
      }
    : await dhakaDayWindow(0)

  const filtersSql: Prisma.Sql[] = [
    Prisma.sql`t."createdAt" >= ${window.from}`,
    Prisma.sql`t."createdAt" <= ${window.to}`,
  ]
  if (type !== "all") {
    filtersSql.push(Prisma.sql`t."type" = CAST(${type} AS "TransactionType")`)
  }
  if (status === "REDEPOSIT") {
    filtersSql.push(Prisma.sql`t."type" = 'DEPOSIT'`)
    filtersSql.push(Prisma.sql`t."status" = 'COMPLETED'`)
    filtersSql.push(Prisma.sql`t."isRedeposit" = true`)
  } else if (status !== "all") {
    filtersSql.push(
      Prisma.sql`t."status" = CAST(${status} AS "TransactionStatus")`,
    )
    if (status === "COMPLETED") {
      filtersSql.push(Prisma.sql`t."isRedeposit" = false`)
    }
  }
  if (input.playerId) {
    filtersSql.push(Prisma.sql`t."playerId" = ${input.playerId}`)
  }
  if (input.gameId) {
    filtersSql.push(Prisma.sql`t."gameId" = ${input.gameId}`)
  }
  if (input.facebookPageId) {
    filtersSql.push(Prisma.sql`t."facebookPageId" = ${input.facebookPageId}`)
  }

  // Authoritative executive scoping: an EXECUTIVE can only ever see transactions they
  // created. This is enforced here (the single chokepoint for /transactions,
  // the deposit/redeem list pages, and the client-driven fetchTransactions
  // action) so the client-supplied staffId cannot widen the view. Other roles
  // honour staffId as a normal filter.
  const session = await getSession()
  if (session?.user && isExecutive(session.user.role)) {
    filtersSql.push(Prisma.sql`t."createdByUserId" = ${session.user.id}`)
  } else if (input.staffId) {
    filtersSql.push(Prisma.sql`t."createdByUserId" = ${input.staffId}`)
  }

  const offset = Math.max(0, Math.trunc(input.offset ?? 0))

  // Fetch one extra row to detect whether another page exists, without a
  // separate COUNT(*). A stable secondary sort on id keeps paging deterministic
  // when several rows share the same createdAt.
  const transactions = await prisma.$queryRaw<TransactionRecord[]>(Prisma.sql`
    SELECT
      t."id",
      t."type"::text AS "type",
      t."status"::text AS "status",
      t."finalAmount",
      t."isRedeposit",
      t."createdAt",
      p."name" AS "playerName",
      u."username" AS "agentUsername"
    FROM "Transaction" t
    JOIN "Player" p ON p."id" = t."playerId"
    LEFT JOIN "User" u ON u."id" = t."createdByUserId"
    WHERE ${Prisma.join(filtersSql, " AND ")}
    ORDER BY t."createdAt" DESC, t."id" DESC
    LIMIT ${TX_PAGE_SIZE + 1} OFFSET ${offset}
  `)

  const hasMore = transactions.length > TX_PAGE_SIZE
  const page = hasMore ? transactions.slice(0, TX_PAGE_SIZE) : transactions
  const rows: TxRowData[] = page.map((t) => ({
    id: t.id,
    type: t.type,
    status: t.status,
    isRedeposit: t.isRedeposit,
    amount: Number(t.finalAmount),
    playerName: t.playerName,
    agentUsername: t.agentUsername ?? "Unknown",
    createdAt: t.createdAt.toISOString(),
  }))

  return { rows, hasMore }
}
