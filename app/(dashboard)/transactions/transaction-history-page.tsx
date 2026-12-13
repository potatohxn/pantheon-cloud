import { Prisma, type TransactionStatus } from "@prisma/client"
import { formatInTimeZone } from "date-fns-tz"
import { prisma } from "@/lib/prisma"
import { dhakaCustomWindow } from "@/lib/analytics"
import { roleHasPermission } from "@/lib/permissions"
import { getSession } from "@/lib/session"
import {
  TransactionHistoryClient,
  type HistoryChoice,
  type HistoryFilters,
  type HistoryRow,
  type HistoryScope,
} from "@/components/transactions/transaction-history-client"

const SHIFT_VALUES = ["all", "night", "morning", "evening"] as const
const DEPOSIT_STATUSES = ["all", "COMPLETED", "REDEPOSIT", "CANCELLED"] as const
const REDEEM_STATUSES = [
  "all",
  "PENDING",
  "APPROVED",
  "PAID",
  "DECLINED",
] as const

type SearchParams = Promise<Record<string, string | string[] | undefined>>

type HistoryOptionsPayload = {
  selected_player: {
    id: string
    name: string
    username: string | null
  } | null
  pages: { id: string; name: string }[]
  wallets: {
    id: string
    name: string
    parentName: string | null
  }[]
  staff: { id: string; username: string }[]
}

type HistoryTransactionRecord = {
  id: string
  type: string
  status: string
  finalAmount: Prisma.Decimal
  isRedeposit: boolean
  playerName: string
  agentUsername: string | null
  createdAt: Date
  occurredAt: Date
}

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

function validYmd(value: string | undefined) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value ?? "")
}

function isShift(value: string): value is HistoryFilters["shift"] {
  return (SHIFT_VALUES as readonly string[]).includes(value)
}

function resolveStatus(scope: HistoryScope, value: string | undefined) {
  const allowed =
    scope === "DEPOSIT"
      ? (DEPOSIT_STATUSES as readonly string[])
      : (REDEEM_STATUSES as readonly string[])
  return allowed.includes(value ?? "") ? (value as HistoryFilters["status"]) : "all"
}

export async function renderTransactionHistoryPage({
  searchParams,
  scope,
  basePath,
}: {
  searchParams: SearchParams
  scope: HistoryScope
  basePath: string
}) {
  const params = await searchParams
  const session = await getSession()
  const todayYmd = formatInTimeZone(new Date(), "Asia/Dhaka", "yyyy-MM-dd")
  const searched = firstValue(params.searched) === "1"
  const from = validYmd(firstValue(params.from)) ? firstValue(params.from)! : todayYmd
  const to = validYmd(firstValue(params.to)) ? firstValue(params.to)! : from
  const status = resolveStatus(scope, firstValue(params.status))
  const rawShift = firstValue(params.shift) ?? "all"
  const shift = isShift(rawShift) ? rawShift : "all"

  const filters: HistoryFilters = {
    from,
    to,
    playerId: firstValue(params.player) ?? null,
    facebookPageId: firstValue(params.page) ?? null,
    paymentWalletId: firstValue(params.wallet) ?? null,
    staffId: firstValue(params.staff) ?? null,
    shift,
    status,
  }

  const [optionsRows, canCancelDeposits] = await Promise.all([
    prisma.$queryRaw<HistoryOptionsPayload[]>(Prisma.sql`
      SELECT
        CASE
          WHEN ${filters.playerId}::text IS NULL THEN NULL
          ELSE (
            SELECT jsonb_build_object(
              'id', p."id",
              'name', p."name",
              'username', p."username"
            )
            FROM "Player" p
            WHERE p."id" = ${filters.playerId}
          )
        END AS selected_player,
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('id', fp."id", 'name', fp."name")
            ORDER BY fp."name"
          )
          FROM "FacebookPage" fp
        ), '[]'::jsonb) AS pages,
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', wallet."id",
              'name', wallet."name",
              'parentName', parent."name"
            )
            ORDER BY wallet."name"
          )
          FROM "PaymentPlatform" wallet
          LEFT JOIN "PaymentPlatform" parent ON parent."id" = wallet."parentId"
          WHERE wallet."parentId" IS NOT NULL
        ), '[]'::jsonb) AS wallets,
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('id', u."id", 'username', u."username")
            ORDER BY u."username"
          )
          FROM "User" u
        ), '[]'::jsonb) AS staff
    `),
    session?.user
      ? roleHasPermission(session.user.role, "deposit.cancel")
      : Promise.resolve(false),
  ])
  const payload = optionsRows[0]
  const selectedPlayer = payload?.selected_player ?? null
  const pages = payload?.pages ?? []
  const wallets = payload?.wallets ?? []
  const staff = payload?.staff ?? []

  const options = {
    pages: pages.map<HistoryChoice>((page) => ({
      id: page.id,
      title: page.name,
    })),
    wallets: wallets.map<HistoryChoice>((wallet) => ({
      id: wallet.id,
      title: wallet.name,
      subtitle: wallet.parentName ?? undefined,
    })),
    staff: staff.map<HistoryChoice>((user) => ({
      id: user.id,
      title: user.username,
    })),
  }
  const selectedChoices = {
    player: selectedPlayer
      ? {
          id: selectedPlayer.id,
          title: selectedPlayer.name,
          subtitle: selectedPlayer.username ? `@${selectedPlayer.username}` : undefined,
        }
      : null,
    page: options.pages.find((page) => page.id === filters.facebookPageId) ?? null,
    wallet: options.wallets.find((wallet) => wallet.id === filters.paymentWalletId) ?? null,
    staff: options.staff.find((user) => user.id === filters.staffId) ?? null,
  }

  let rows: HistoryRow[] = []
  if (searched) {
    const window = await dhakaCustomWindow(from, to)
    if (window) {
      const usePaidDate = scope === "REDEEM" && status === "PAID"
      const occurredAtSql = usePaidDate
        ? Prisma.sql`t."redeemCompletedAt"`
        : Prisma.sql`t."createdAt"`
      const conditions: Prisma.Sql[] = [
        Prisma.sql`t."type" = CAST(${scope} AS "TransactionType")`,
        usePaidDate
          ? Prisma.sql`
              t."redeemCompletedAt" >= ${window.from}
              AND t."redeemCompletedAt" <= ${window.to}
              AND t."redeemCompletedAt" IS NOT NULL
            `
          : Prisma.sql`
              t."createdAt" >= ${window.from}
              AND t."createdAt" <= ${window.to}
            `,
      ]

      if (status === "REDEPOSIT") {
        conditions.push(Prisma.sql`t."status" = 'COMPLETED'`)
        conditions.push(Prisma.sql`t."isRedeposit" = true`)
      } else if (status !== "all") {
        conditions.push(
          Prisma.sql`t."status" = CAST(${status as TransactionStatus} AS "TransactionStatus")`,
        )
        if (scope === "DEPOSIT" && status === "COMPLETED") {
          conditions.push(Prisma.sql`t."isRedeposit" = false`)
        }
      }
      if (filters.playerId) {
        conditions.push(Prisma.sql`t."playerId" = ${filters.playerId}`)
      }
      if (filters.facebookPageId) {
        conditions.push(
          Prisma.sql`t."facebookPageId" = ${filters.facebookPageId}`,
        )
      }
      if (filters.paymentWalletId) {
        conditions.push(
          Prisma.sql`t."paymentPlatformId" = ${filters.paymentWalletId}`,
        )
      }
      if (filters.staffId) {
        conditions.push(Prisma.sql`t."createdByUserId" = ${filters.staffId}`)
      }
      if (shift !== "all") {
        const shiftCondition =
          shift === "night"
            ? Prisma.sql`EXTRACT(HOUR FROM ${occurredAtSql} AT TIME ZONE 'Asia/Dhaka') >= 0
                AND EXTRACT(HOUR FROM ${occurredAtSql} AT TIME ZONE 'Asia/Dhaka') < 8`
            : shift === "morning"
              ? Prisma.sql`EXTRACT(HOUR FROM ${occurredAtSql} AT TIME ZONE 'Asia/Dhaka') >= 8
                  AND EXTRACT(HOUR FROM ${occurredAtSql} AT TIME ZONE 'Asia/Dhaka') < 16`
              : Prisma.sql`EXTRACT(HOUR FROM ${occurredAtSql} AT TIME ZONE 'Asia/Dhaka') >= 16
                  AND EXTRACT(HOUR FROM ${occurredAtSql} AT TIME ZONE 'Asia/Dhaka') < 24`
        conditions.push(shiftCondition)
      }

      const transactions = await prisma.$queryRaw<HistoryTransactionRecord[]>(
        Prisma.sql`
          SELECT
            t."id",
            t."type"::text AS "type",
            t."status"::text AS "status",
            t."finalAmount",
            t."isRedeposit",
            p."name" AS "playerName",
            u."username" AS "agentUsername",
            t."createdAt",
            ${occurredAtSql} AS "occurredAt"
          FROM "Transaction" t
          JOIN "Player" p ON p."id" = t."playerId"
          LEFT JOIN "User" u ON u."id" = t."createdByUserId"
          WHERE ${Prisma.join(conditions, " AND ")}
          ORDER BY "occurredAt" DESC
        `,
      )

      rows = transactions.map<HistoryRow>((transaction) => ({
        id: transaction.id,
        type: transaction.type,
        status: transaction.status,
        isRedeposit: transaction.isRedeposit,
        amount: Number(transaction.finalAmount),
        playerName: transaction.playerName,
        agentUsername: transaction.agentUsername ?? "Unknown",
        createdAt: transaction.createdAt.toISOString(),
        occurredAt: transaction.occurredAt.toISOString(),
      }))
    }
  }

  return (
    <TransactionHistoryClient
      scope={scope}
      basePath={basePath}
      searched={searched}
      filters={filters}
      options={options}
      selectedChoices={selectedChoices}
      transactions={rows}
      canCancelDeposits={canCancelDeposits}
    />
  )
}
