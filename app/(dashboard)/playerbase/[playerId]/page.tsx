import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/session"
import { roleHasPermission } from "@/lib/permissions"
import { agentOwnTxnCondition, isExecutive } from "@/lib/agent-scope"
import { getAccessibleFacebookPages } from "@/lib/facebook-page-access"
import { getPlayerProfileEntity } from "@/lib/profile-data"
import { getTransactionCardFeed } from "@/lib/transaction-card-feed"
import { PlayerProfileClient } from "./player-profile-client"

type PlayerDetailPageProps = {
  params: Promise<{ playerId: string }>
  searchParams: Promise<{ addGame?: string }>
}

function decimalToNumber(v: Prisma.Decimal | number | null | undefined): number {
  if (v == null) return 0
  return typeof v === "number" ? v : Number(v)
}

export async function generateMetadata({
  params,
}: PlayerDetailPageProps): Promise<Metadata> {
  const { playerId } = await params
  const player = await getPlayerProfileEntity(playerId)

  return {
    title: `${player?.name ?? "Player"} - Profile`,
  }
}

export default async function PlayerDetailPage({
  params,
  searchParams,
}: PlayerDetailPageProps) {
  const { playerId } = await params
  // Set by the Add Player flow: open the "add game" form straight away.
  const { addGame } = await searchParams

  const session = await getSession()

  // Agents only see transactions they created — even on a shared player's feed.
  const txnScope = session?.user
    ? agentOwnTxnCondition(session.user)
    : Prisma.sql`TRUE`

  const [
    player,
    transactions,
    credentials,
    games,
    canEditName,
    nameHistoryCount,
    mergeInfo,
  ] = await Promise.all([
    getPlayerProfileEntity(playerId),
    getTransactionCardFeed(Prisma.sql`
      t."playerId" = ${playerId}
      AND (
        t."type" = 'REDEEM'
        OR (t."type" = 'DEPOSIT' AND t."status" <> 'CANCELLED')
      )
      AND ${txnScope}
    `),
    prisma.playerCredential.findMany({
      where: { playerId },
      orderBy: { game: { name: "asc" } },
      select: {
        id: true,
        gameId: true,
        gamingUsername: true,
        game: { select: { name: true } },
      },
    }),
    prisma.game.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    session?.user
      ? roleHasPermission(session.user.role, "player.name.edit")
      : Promise.resolve(false),
    prisma.playerNameHistory.count({ where: { playerId } }),
    prisma.player.findUnique({
      where: { id: playerId },
      select: { mergedInto: { select: { id: true, name: true } } },
    }),
  ])

  if (!player) notFound()

  // An agent may only open a player whose Facebook page is on their whitelist.
  if (session?.user && isExecutive(session.user.role)) {
    const accessible = await getAccessibleFacebookPages({
      userId: session.user.id,
      role: session.user.role,
    })
    const pageId = player.facebookPage?.id ?? null
    if (!pageId || !accessible.some((p) => p.id === pageId)) notFound()
  }

  const totals = {
    deposits: decimalToNumber(player.allTimeDeposits),
    redeems: decimalToNumber(player.allTimeRedeems),
  }

  return (
    <>
      {mergeInfo?.mergedInto && (
        <div className="mx-4 mt-4 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm md:mx-6">
          This profile was merged into{" "}
          <a href={`/playerbase/${mergeInfo.mergedInto.id}`} className="font-medium underline">
            {mergeInfo.mergedInto.name}
          </a>{" "}
          and is deactivated. Its transactions now live on the main profile.
        </div>
      )}
      <PlayerProfileClient
      player={{
        id: player.id,
        name: player.name,
        username: player.username,
        facebookPage: player.facebookPage,
      }}
      kpis={{
        deposits: totals.deposits,
        redeems: totals.redeems,
        netProfit: totals.deposits - totals.redeems,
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
        gameId: t.gameId,
        gameName: t.gameName,
      }))}
      games={games}
      credentials={credentials.map((credential) => ({
        id: credential.id,
        gameId: credential.gameId,
        gameName: credential.game.name,
        gamingUsername: credential.gamingUsername,
      }))}
      canEditName={canEditName}
      nameHistoryCount={nameHistoryCount}
      openAddGame={addGame === "1"}
      />
    </>
  )
}
