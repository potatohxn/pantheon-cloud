import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { agentOwnTxnCondition, isExecutive } from "@/lib/agent-scope"
import { getAccessibleFacebookPages } from "@/lib/facebook-page-access"
import { getFacebookPageProfileEntity } from "@/lib/profile-data"
import { getSession } from "@/lib/session"
import { getTransactionCardFeed } from "@/lib/transaction-card-feed"
import { FacebookPageProfileClient } from "./facebook-page-profile-client"

function decimalToNumber(v: Prisma.Decimal | number | null | undefined): number {
  if (v == null) return 0
  return typeof v === "number" ? v : Number(v)
}

type FacebookPageProfileProps = {
  params: Promise<{ id: string }>
}

export async function generateMetadata({
  params,
}: FacebookPageProfileProps): Promise<Metadata> {
  const { id } = await params
  const page = await getFacebookPageProfileEntity(id)

  return {
    title: `${page?.name ?? "Facebook Page"} - Profile`,
  }
}

export default async function FacebookPageProfilePage({
  params,
}: FacebookPageProfileProps) {
  const session = await getSession()
  if (!session?.user) redirect("/login")

  const { id } = await params

  // An agent may only open a page on their whitelist, and only ever sees the
  // transactions they created on it.
  if (isExecutive(session.user.role)) {
    const accessible = await getAccessibleFacebookPages({
      userId: session.user.id,
      role: session.user.role,
    })
    if (!accessible.some((p) => p.id === id)) notFound()
  }
  const txnScope = agentOwnTxnCondition(session.user)

  const [page, transactions, players] = await Promise.all([
    getFacebookPageProfileEntity(id),
    getTransactionCardFeed(Prisma.sql`t."facebookPageId" = ${id} AND ${txnScope}`),
    prisma.player.findMany({
      where: { facebookPageId: id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        username: true,
        createdAt: true,
        allTimeDeposits: true,
        allTimeRedeems: true,
      },
    }),
  ])

  if (!page) notFound()

  return (
    <FacebookPageProfileClient
      page={page}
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
      players={players.map((player) => ({
        id: player.id,
        name: player.name,
        username: player.username,
        createdAt: player.createdAt.toISOString(),
        deposits: decimalToNumber(player.allTimeDeposits),
        redeems: decimalToNumber(player.allTimeRedeems),
      }))}
    />
  )
}
