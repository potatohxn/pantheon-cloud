import { redirect } from "next/navigation"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { dhakaDayWindow } from "@/lib/analytics"
import { agentOwnTxnCondition } from "@/lib/agent-scope"
import { getPermissionsForRole } from "@/lib/permissions"
import { getSession } from "@/lib/session"
import {
  RedeemsClient,
  type QueueKind,
  type RedeemRow,
} from "../transactions/redeem/redeems-client"

const COPY = {
  pending: {
    title: "Pending Payouts",
    subtitle: "Review withdrawal requests waiting for approval.",
    status: "PENDING",
  },
  approved: {
    title: "Approved Payouts",
    subtitle: "Work approved withdrawals that are ready to be paid.",
    status: "APPROVED",
  },
  completed: {
    title: "Completed Payouts",
    subtitle: "Paid withdrawals recorded for audit and reversal history.",
    status: "PAID",
  },
} as const

type RedeemQueueRecord = {
  id: string
  finalAmount: Prisma.Decimal
  status: string
  createdAt: Date
  approvedAt: Date | null
  redeemCompletedAt: Date | null
  playerName: string
  playerUsername: string | null
  pageId: string | null
  pageName: string | null
  gameName: string | null
  platformName: string | null
  agentName: string | null
  lockUserId: string | null
  lockHolder: string | null
  lockCreatedAt: Date | null
}

type RedeemSupportPayload = {
  platforms: {
    id: string
    name: string
    address: string | null
    parentId: string | null
    parentName: string | null
  }[]
  facebookPages: { id: string; name: string }[]
  whitelistIds: string[]
}

export async function renderRedeemQueuePage(kind: QueueKind) {
  const session = await getSession()
  if (!session?.user) redirect("/login")

  const copy = COPY[kind]
  const recentCompletedWindow =
    kind === "completed"
      ? {
          from: (await dhakaDayWindow(1)).from,
          to: (await dhakaDayWindow(0)).to,
        }
      : null

  // Agents only ever see redeems they created (defense-in-depth — these queues
  // are normally hidden from agents via sidebar visibility).
  const scope = agentOwnTxnCondition(session.user)

  const [redeems, supportRows, permissions] =
    await Promise.all([
      getRedeemQueueRows(kind, recentCompletedWindow, scope),
      prisma.$queryRaw<RedeemSupportPayload[]>(Prisma.sql`
        SELECT
          COALESCE((
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', wallet."id",
                'name', wallet."name",
                'address', wallet."address",
                'parentId', wallet."parentId",
                'parentName', parent."name"
              )
              ORDER BY wallet."name"
            )
            FROM "PaymentPlatform" wallet
            LEFT JOIN "PaymentPlatform" parent ON parent."id" = wallet."parentId"
            WHERE wallet."isActive" = true
              AND wallet."parentId" IS NOT NULL
          ), '[]'::jsonb) AS platforms,
          COALESCE((
            SELECT jsonb_agg(
              jsonb_build_object('id', fp."id", 'name', fp."name")
              ORDER BY fp."name"
            )
            FROM "FacebookPage" fp
            WHERE fp."isActive" = true
          ), '[]'::jsonb) AS "facebookPages",
          COALESCE((
            SELECT jsonb_agg(w."facebookPageId")
            FROM "AgentFacebookWhitelist" w
            WHERE w."agentUserId" = ${session.user.id}
          ), '[]'::jsonb) AS "whitelistIds"
      `),
      getPermissionsForRole(session.user.role),
    ])
  const support = supportRows[0] ?? {
    platforms: [],
    facebookPages: [],
    whitelistIds: [],
  }

  const rows: RedeemRow[] = redeems.map((redeem) => {
    return {
      id: redeem.id,
      amount: Number(redeem.finalAmount),
      status: redeem.status as RedeemRow["status"],
      createdAt: redeem.createdAt,
      approvedAt: redeem.approvedAt,
      paidAt: redeem.redeemCompletedAt,
      playerName: redeem.playerName,
      playerUsername: redeem.playerUsername,
      pageId: redeem.pageId,
      pageName: redeem.pageName,
      gameName: redeem.gameName,
      platformName: redeem.platformName,
      agentName: redeem.agentName,
      lockUserId: redeem.lockUserId,
      lockHolder: redeem.lockHolder,
      lockCreatedAt: redeem.lockCreatedAt,
    }
  })

  return (
    <RedeemsClient
      queue={kind}
      title={copy.title}
      subtitle={copy.subtitle}
      redeems={rows}
      platforms={support.platforms}
      user={{
        id: session.user.id,
        username: session.user.username,
        role: session.user.role,
      }}
      permissions={permissions}
      realtimeEnabled={true}
      facebookPages={support.facebookPages}
      whitelistedPageIds={support.whitelistIds}
    />
  )
}

function queueBaseSql(
  kind: QueueKind,
  recentCompletedWindow: Awaited<ReturnType<typeof dhakaDayWindow>> | null,
  scope: Prisma.Sql,
) {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`t."type" = 'REDEEM'`,
    Prisma.sql`t."status" = CAST(${COPY[kind].status} AS "TransactionStatus")`,
    scope,
  ]
  if (recentCompletedWindow) {
    conditions.push(Prisma.sql`
      t."redeemCompletedAt" >= ${recentCompletedWindow.from}
      AND t."redeemCompletedAt" <= ${recentCompletedWindow.to}
    `)
  }
  return conditions
}

function getRedeemQueueRows(
  kind: QueueKind,
  recentCompletedWindow: Awaited<ReturnType<typeof dhakaDayWindow>> | null,
  scope: Prisma.Sql,
) {
  const conditions = queueBaseSql(kind, recentCompletedWindow, scope)
  if (kind === "pending") {
    return prisma.$queryRaw<RedeemQueueRecord[]>(Prisma.sql`
      SELECT
        t."id",
        t."finalAmount",
        t."status"::text AS "status",
        t."createdAt",
        t."approvedAt",
        t."redeemCompletedAt",
        p."name" AS "playerName",
        p."username" AS "playerUsername",
        fp."id" AS "pageId",
        fp."name" AS "pageName",
        g."name" AS "gameName",
        wallet."name" AS "platformName",
        u."username" AS "agentName",
        l."userId" AS "lockUserId",
        lu."username" AS "lockHolder",
        l."createdAt" AS "lockCreatedAt"
      FROM "Transaction" t
      JOIN "Player" p ON p."id" = t."playerId"
      LEFT JOIN "FacebookPage" fp ON fp."id" = t."facebookPageId"
      LEFT JOIN "Game" g ON g."id" = t."gameId"
      LEFT JOIN "PaymentPlatform" wallet ON wallet."id" = t."paymentPlatformId"
      LEFT JOIN "User" u ON u."id" = t."createdByUserId"
      LEFT JOIN "PendingRedeemLock" l ON l."transactionId" = t."id"
      LEFT JOIN "User" lu ON lu."id" = l."userId"
      WHERE ${Prisma.join(conditions, " AND ")}
      ORDER BY t."createdAt" ASC
      LIMIT 200
    `)
  }
  if (kind === "approved") {
    return prisma.$queryRaw<RedeemQueueRecord[]>(Prisma.sql`
      SELECT
        t."id",
        t."finalAmount",
        t."status"::text AS "status",
        t."createdAt",
        t."approvedAt",
        t."redeemCompletedAt",
        p."name" AS "playerName",
        p."username" AS "playerUsername",
        fp."id" AS "pageId",
        fp."name" AS "pageName",
        g."name" AS "gameName",
        wallet."name" AS "platformName",
        u."username" AS "agentName",
        l."userId" AS "lockUserId",
        lu."username" AS "lockHolder",
        l."createdAt" AS "lockCreatedAt"
      FROM "Transaction" t
      JOIN "Player" p ON p."id" = t."playerId"
      LEFT JOIN "FacebookPage" fp ON fp."id" = t."facebookPageId"
      LEFT JOIN "Game" g ON g."id" = t."gameId"
      LEFT JOIN "PaymentPlatform" wallet ON wallet."id" = t."paymentPlatformId"
      LEFT JOIN "User" u ON u."id" = t."createdByUserId"
      LEFT JOIN "ApprovedRedeemLock" l ON l."transactionId" = t."id"
      LEFT JOIN "User" lu ON lu."id" = l."userId"
      WHERE ${Prisma.join(conditions, " AND ")}
      ORDER BY t."approvedAt" ASC NULLS LAST, t."createdAt" ASC
      LIMIT 200
    `)
  }
  return prisma.$queryRaw<RedeemQueueRecord[]>(Prisma.sql`
    SELECT
      t."id",
      t."finalAmount",
      t."status"::text AS "status",
      t."createdAt",
      t."approvedAt",
      t."redeemCompletedAt",
      p."name" AS "playerName",
      p."username" AS "playerUsername",
      fp."id" AS "pageId",
      fp."name" AS "pageName",
      g."name" AS "gameName",
      wallet."name" AS "platformName",
      u."username" AS "agentName",
      NULL::text AS "lockUserId",
      NULL::text AS "lockHolder",
      NULL::timestamptz AS "lockCreatedAt"
    FROM "Transaction" t
    JOIN "Player" p ON p."id" = t."playerId"
    LEFT JOIN "FacebookPage" fp ON fp."id" = t."facebookPageId"
    LEFT JOIN "Game" g ON g."id" = t."gameId"
    LEFT JOIN "PaymentPlatform" wallet ON wallet."id" = t."paymentPlatformId"
    LEFT JOIN "User" u ON u."id" = t."createdByUserId"
    WHERE ${Prisma.join(conditions, " AND ")}
    ORDER BY t."redeemCompletedAt" DESC NULLS LAST, t."createdAt" DESC
    LIMIT 200
  `)
}
