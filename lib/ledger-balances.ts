import type { Prisma } from "@prisma/client"

type TransactionClient = Prisma.TransactionClient
type Amount = number | Prisma.Decimal

export async function increasePlayerDeposits(
  tx: TransactionClient,
  playerId: string,
  amount: Amount,
  occurredAt: Date,
) {
  // Increment the total and advance lastDepositAt in one statement. GREATEST
  // keeps the timestamp monotonic so out-of-order / backfilled rows can't move
  // it backwards. occurredAt is the transaction's createdAt (player action).
  await tx.$executeRaw`
    UPDATE "Player"
    SET "allTimeDeposits" = "allTimeDeposits" + ${amount},
        "lastDepositAt" = GREATEST("lastDepositAt", ${occurredAt})
    WHERE "id" = ${playerId}`
}

export async function decreasePlayerDeposits(
  tx: TransactionClient,
  playerId: string,
  amount: Amount,
) {
  await tx.player.update({
    where: { id: playerId },
    data: { allTimeDeposits: { decrement: amount } },
  })
}

export async function increasePlayerRedeems(
  tx: TransactionClient,
  playerId: string,
  amount: Amount,
  occurredAt: Date,
) {
  // Mirrors increasePlayerDeposits. occurredAt is the redeem's createdAt (when
  // the player requested it), not the pay time, so it reflects player activity.
  await tx.$executeRaw`
    UPDATE "Player"
    SET "allTimeRedeems" = "allTimeRedeems" + ${amount},
        "lastRedeemAt" = GREATEST("lastRedeemAt", ${occurredAt})
    WHERE "id" = ${playerId}`
}

export async function decreasePlayerRedeems(
  tx: TransactionClient,
  playerId: string,
  amount: Amount,
) {
  await tx.player.update({
    where: { id: playerId },
    data: { allTimeRedeems: { decrement: amount } },
  })
}

/**
 * Rebuild a player's cached totals + activity timestamps from their Transaction
 * rows (same ground-truth query as scripts/recompute-player-totals.ts, scoped
 * to one player). Used by profile merges, where transactions move between
 * players and the incremental +/- path (and its monotonic GREATEST timestamps)
 * can't express removals.
 */
export async function recomputePlayerCachedTotals(
  tx: TransactionClient,
  playerId: string,
) {
  await tx.$executeRaw`
    UPDATE "Player" AS p
    SET "allTimeDeposits" = COALESCE((
          SELECT SUM("finalAmount") FROM "Transaction"
          WHERE "playerId" = p."id" AND "type" = 'DEPOSIT' AND "status" = 'COMPLETED'), 0),
        "allTimeRedeems" = COALESCE((
          SELECT SUM("finalAmount") FROM "Transaction"
          WHERE "playerId" = p."id" AND "type" = 'REDEEM' AND "status" = 'PAID'), 0),
        "lastDepositAt" = (
          SELECT MAX("createdAt") FROM "Transaction"
          WHERE "playerId" = p."id" AND "type" = 'DEPOSIT' AND "status" = 'COMPLETED'),
        "lastRedeemAt" = (
          SELECT MAX("createdAt") FROM "Transaction"
          WHERE "playerId" = p."id" AND "type" = 'REDEEM' AND "status" = 'PAID')
    WHERE p."id" = ${playerId}`
}

export async function adjustPlatformBalance(
  tx: TransactionClient,
  platformId: string,
  amountDelta: Amount,
) {
  await tx.platformBalance.upsert({
    where: { platformId },
    update: { amount: { increment: amountDelta } },
    create: {
      platformId,
      amount: amountDelta,
    },
  })
}

// Cached lifetime deposit aggregate for a wallet. countDelta is +1 on create,
// -1 on cancel. amountDelta carries the same sign.
export async function adjustPlatformDeposits(
  tx: TransactionClient,
  platformId: string,
  amountDelta: Amount,
  countDelta: number,
) {
  await tx.platformBalance.upsert({
    where: { platformId },
    update: {
      depositTotal: { increment: amountDelta },
      depositCount: { increment: countDelta },
    },
    create: {
      platformId,
      depositTotal: amountDelta,
      depositCount: countDelta,
    },
  })
}

// Cached lifetime redeem aggregate for a wallet. countDelta is +1 on pay,
// -1 on reverse. amountDelta carries the same sign.
export async function adjustPlatformRedeems(
  tx: TransactionClient,
  platformId: string,
  amountDelta: Amount,
  countDelta: number,
) {
  await tx.platformBalance.upsert({
    where: { platformId },
    update: {
      redeemTotal: { increment: amountDelta },
      redeemCount: { increment: countDelta },
    },
    create: {
      platformId,
      redeemTotal: amountDelta,
      redeemCount: countDelta,
    },
  })
}
