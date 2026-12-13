"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireActiveUser } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import { recomputePlayerCachedTotals } from "@/lib/ledger-balances"

async function requireAdmin() {
  const session = await requireActiveUser()
  if (session.user.role !== "ADMIN" && session.user.role !== "SUPER_ADMIN") {
    throw new Error("Only admin can merge player profiles.")
  }
  return session
}

export type MergeTransactionRow = {
  id: string
  type: "DEPOSIT" | "REDEEM"
  status: string
  finalAmount: number
  createdAt: string
  isRedeposit: boolean
  platformName: string | null
  gameName: string | null
}

export type MergePlayerData = {
  id: string
  name: string
  username: string | null
  facebookPageName: string | null
  allTimeDeposits: number
  allTimeRedeems: number
  mergedIntoId: string | null
  transactions: MergeTransactionRow[]
}

export async function getMergePlayerData(
  playerId: string,
): Promise<MergePlayerData | { error: string }> {
  await requireAdmin()

  const player = await prisma.player.findUnique({
    where: { id: playerId },
    select: {
      id: true,
      name: true,
      username: true,
      allTimeDeposits: true,
      allTimeRedeems: true,
      mergedIntoId: true,
      facebookPage: { select: { name: true } },
      transactions: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          type: true,
          status: true,
          finalAmount: true,
          createdAt: true,
          isRedeposit: true,
          paymentPlatform: { select: { name: true } },
          game: { select: { name: true } },
        },
      },
    },
  })
  if (!player) return { error: "Player not found." }

  return {
    id: player.id,
    name: player.name,
    username: player.username,
    facebookPageName: player.facebookPage?.name ?? null,
    allTimeDeposits: Number(player.allTimeDeposits),
    allTimeRedeems: Number(player.allTimeRedeems),
    mergedIntoId: player.mergedIntoId,
    transactions: player.transactions.map((t) => ({
      id: t.id,
      type: t.type,
      status: t.status,
      finalAmount: Number(t.finalAmount),
      createdAt: t.createdAt.toISOString(),
      isRedeposit: t.isRedeposit,
      platformName: t.paymentPlatform?.name ?? null,
      gameName: t.game?.name ?? null,
    })),
  }
}

const mergeSchema = z.object({
  duplicateIds: z.array(z.string().min(1)).min(1, "Select at least one duplicate profile."),
  mainId: z.string().min(1),
  transactionIds: z.array(z.string().min(1)).min(1, "Select at least one entry to merge."),
})

export type MergeResult =
  | {
      success: true
      movedCount: number
      deactivatedNames: string[]
      main: { allTimeDeposits: number; allTimeRedeems: number }
    }
  | { error: string }

/**
 * Move the selected transactions from one or more duplicate profiles to the
 * main profile, audit each move as a MERGED_FROM_DUPLICATE TransactionEvent,
 * then rebuild every involved player's cached totals from their remaining
 * transactions. Recompute (not incremental math) is what keeps partial merges —
 * skipped deposits/redeems — consistent. Runs in one DB transaction: any
 * failure rolls everything back. Platform caches are keyed by wallet, not
 * player, so they are unaffected by moving rows between players.
 */
export async function mergePlayers(raw: {
  duplicateIds: string[]
  mainId: string
  transactionIds: string[]
}): Promise<MergeResult> {
  const session = await requireAdmin()

  const parsed = mergeSchema.safeParse(raw)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid merge request." }
  }
  const { duplicateIds, mainId, transactionIds } = parsed.data
  if (duplicateIds.includes(mainId)) {
    return { error: "The main profile cannot also be a duplicate." }
  }

  const [duplicates, main] = await Promise.all([
    prisma.player.findMany({
      where: { id: { in: duplicateIds } },
      select: { id: true, name: true, username: true },
    }),
    prisma.player.findUnique({
      where: { id: mainId },
      select: { id: true, mergedIntoId: true },
    }),
  ])
  if (!main || duplicates.length !== new Set(duplicateIds).size) {
    return { error: "Player not found." }
  }
  if (main.mergedIntoId) {
    return { error: "Target profile has itself been merged away — pick an active main profile." }
  }

  // Every selected entry must still belong to one of the duplicates (guards
  // against a stale UI or a double-submitted merge). Fetch ownership so each
  // audit event can name the profile the entry actually came from.
  const selectedTxs = await prisma.transaction.findMany({
    where: { id: { in: transactionIds }, playerId: { in: duplicateIds } },
    select: { id: true, playerId: true },
  })
  if (selectedTxs.length !== transactionIds.length) {
    return { error: "Selection is out of date — reload the duplicate profiles and try again." }
  }

  const labelByPlayerId = new Map(
    duplicates.map((d) => [d.id, d.username ? `${d.name} (@${d.username})` : d.name]),
  )

  const result = await prisma.$transaction(
    async (tx) => {
      await tx.transaction.updateMany({
        where: { id: { in: transactionIds }, playerId: { in: duplicateIds } },
        data: { playerId: mainId },
      })

      await tx.transactionEvent.createMany({
        data: selectedTxs.map((t) => ({
          transactionId: t.id,
          type: "MERGED_FROM_DUPLICATE" as const,
          note: `Transferred from duplicate profile ${labelByPlayerId.get(t.playerId)}`,
          metadata: { fromPlayerId: t.playerId, toPlayerId: mainId },
          actorUserId: session.user.id,
        })),
      })

      await recomputePlayerCachedTotals(tx, mainId)
      for (const id of duplicateIds) {
        await recomputePlayerCachedTotals(tx, id)
      }

      // Only fully-emptied duplicates are deactivated; a partial merge leaves
      // them active so the remaining entries can be merged later.
      const remaining = await tx.transaction.groupBy({
        by: ["playerId"],
        where: { playerId: { in: duplicateIds } },
      })
      const stillHasTxs = new Set(remaining.map((r) => r.playerId))
      const emptied = duplicateIds.filter((id) => !stillHasTxs.has(id))
      if (emptied.length > 0) {
        await tx.player.updateMany({
          where: { id: { in: emptied } },
          data: { mergedIntoId: mainId },
        })
      }

      const mainAfter = await tx.player.findUniqueOrThrow({
        where: { id: mainId },
        select: { allTimeDeposits: true, allTimeRedeems: true },
      })
      return { emptied, mainAfter }
    },
    { timeout: 30_000, maxWait: 10_000 },
  )

  revalidatePath("/playerbase")
  revalidatePath(`/playerbase/${mainId}`)
  for (const id of duplicateIds) {
    revalidatePath(`/playerbase/${id}`)
  }

  return {
    success: true,
    movedCount: transactionIds.length,
    deactivatedNames: result.emptied.map(
      (id) => duplicates.find((d) => d.id === id)?.name ?? id,
    ),
    main: {
      allTimeDeposits: Number(result.mainAfter.allTimeDeposits),
      allTimeRedeems: Number(result.mainAfter.allTimeRedeems),
    },
  }
}
