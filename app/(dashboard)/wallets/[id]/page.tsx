import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getPaymentPlatformProfileEntity } from "@/lib/profile-data"
import { getSession } from "@/lib/session"
import { getTransactionCardFeed } from "@/lib/transaction-card-feed"
import { PlatformProfileClient } from "./platform-profile-client"

function decimalToNumber(v: Prisma.Decimal | number | null | undefined): number {
  if (v == null) return 0
  return typeof v === "number" ? v : Number(v)
}

type PaymentPlatformProfileProps = {
  params: Promise<{ id: string }>
}

export async function generateMetadata({
  params,
}: PaymentPlatformProfileProps): Promise<Metadata> {
  const { id } = await params
  const platform = await getPaymentPlatformProfileEntity(id)

  return {
    title: `${platform?.name ?? "Payment Wallet"} - Profile`,
  }
}

export default async function PaymentPlatformProfilePage({
  params,
}: PaymentPlatformProfileProps) {
  const session = await getSession()
  if (!session?.user) redirect("/login")

  const { id } = await params

  const platform = await getPaymentPlatformProfileEntity(id)
  if (!platform) notFound()

  // KPIs come from the cached PlatformBalance aggregates (maintained by the
  // deposit/redeem ledger hooks) — no per-visit re-sum of the transaction table.
  const [transactions, activityRows, walletOptions, serviceOptions] =
    await Promise.all([
      getTransactionCardFeed(Prisma.sql`t."paymentPlatformId" = ${id}`),
      prisma.$queryRaw<
        {
          id: string
          kind: "activity" | "transfer-in" | "transfer-out"
          description: string | null
          amount: Prisma.Decimal | null
          actor_username: string | null
          counterparty_id: string | null
          counterparty_name: string | null
          created_at: Date
        }[]
      >(Prisma.sql`
      (
        SELECT
          a."id",
          'activity'::text AS kind,
          a."description",
          a."amount",
          u."username" AS actor_username,
          NULL::text AS counterparty_id,
          NULL::text AS counterparty_name,
          a."createdAt" AS created_at
        FROM "PlatformActivity" a
        LEFT JOIN "User" u ON u."id" = a."actorUserId"
        WHERE a."platformId" = ${id}
        ORDER BY a."createdAt" DESC
        LIMIT 100
      )
      UNION ALL
      (
        SELECT
          tr."id",
          'transfer-in'::text AS kind,
          NULL::text AS description,
          tr."amount",
          NULL::text AS actor_username,
          p."id" AS counterparty_id,
          p."name" AS counterparty_name,
          tr."createdAt" AS created_at
        FROM "PlatformTransfer" tr
        JOIN "PaymentPlatform" p ON p."id" = tr."fromPlatformId"
        WHERE tr."toPlatformId" = ${id}
        ORDER BY tr."createdAt" DESC
        LIMIT 50
      )
      UNION ALL
      (
        SELECT
          tr."id",
          'transfer-out'::text AS kind,
          NULL::text AS description,
          tr."amount",
          NULL::text AS actor_username,
          p."id" AS counterparty_id,
          p."name" AS counterparty_name,
          tr."createdAt" AS created_at
        FROM "PlatformTransfer" tr
        JOIN "PaymentPlatform" p ON p."id" = tr."toPlatformId"
        WHERE tr."fromPlatformId" = ${id}
        ORDER BY tr."createdAt" DESC
        LIMIT 50
      )
      ORDER BY created_at DESC
      `),
      prisma.paymentPlatform.findMany({
        where: {
          parentId: { not: null },
          id: { not: id },
        },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          address: true,
          isActive: true,
          parentId: true,
          parent: { select: { name: true } },
        },
      }),
      prisma.paymentPlatform.findMany({
        where: { parentId: null },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
        },
      }),
    ])

  const totalDeposits = decimalToNumber(platform.balance?.depositTotal)
  const totalRedeems = decimalToNumber(platform.balance?.redeemTotal)
  const depositCount = platform.balance?.depositCount ?? 0
  const redeemCount = platform.balance?.redeemCount ?? 0

  const balance = decimalToNumber(platform.balance?.amount)

  return (
    <PlatformProfileClient
      platform={{
        id: platform.id,
        name: platform.name,
        address: platform.address,
        isActive: platform.isActive,
        createdAt: platform.createdAt.toISOString(),
        parentId: platform.parentId,
        parentName: platform.parent?.name ?? null,
      }}
      canManageWalletMovements={
        session.user.role === "SUPER_ADMIN" ||
        session.user.role === "ADMIN" ||
        session.user.role === "MANAGER" ||
        session.user.role === "FINANCE"
      }
      walletOptions={walletOptions.map((wallet) => ({
        id: wallet.id,
        name: wallet.name,
        address: wallet.address,
        isActive: wallet.isActive,
        serviceId: wallet.parentId,
        serviceName: wallet.parent?.name ?? null,
      }))}
      serviceOptions={serviceOptions}
      kpis={{
        balance,
        deposits: totalDeposits,
        depositCount,
        redeems: totalRedeems,
        redeemCount,
      }}
      transactions={transactions.map((t) => ({
        id: t.id,
        type: t.type,
        status: t.status,
        isRedeposit: t.isRedeposit,
        amount: decimalToNumber(t.finalAmount),
        playerName: t.playerName,
        agentUsername: t.agentUsername ?? "Unknown",
        createdAt: t.createdAt.toISOString(),
      }))}
      activity={[
        {
          id: `wallet-created-${platform.id}`,
          kind: "wallet-created" as const,
          actorUsername: platform.createdBy?.username ?? null,
          createdAt: platform.createdAt.toISOString(),
        },
        ...activityRows.map((item) =>
          item.kind === "activity"
            ? {
                id: item.id,
                kind: "activity" as const,
                description: item.description ?? "",
                amount:
                  item.amount != null ? decimalToNumber(item.amount) : null,
                actorUsername: item.actor_username,
                createdAt: item.created_at.toISOString(),
              }
            : {
                id: item.id,
                kind: item.kind,
                counterpartyName: item.counterparty_name ?? "Unknown",
                counterpartyId: item.counterparty_id ?? "",
                amount: decimalToNumber(item.amount),
                createdAt: item.created_at.toISOString(),
              },
        ),
      ]}
    />
  )
}
