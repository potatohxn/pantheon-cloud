import { prisma } from "@/lib/prisma"

export async function fetchTransactionDetail(transactionId: string) {
  const detail = await prisma.transaction.findUnique({
    where: { id: transactionId },
    include: {
      player: { select: { id: true, name: true, username: true } },
      facebookPage: { select: { name: true } },
      game: { select: { name: true } },
      paymentPlatform: {
        select: {
          id: true,
          name: true,
          parent: { select: { name: true } },
        },
      },
      createdBy: { select: { username: true } },
      processedBy: { select: { username: true } },
      pendingLock: { include: { user: { select: { username: true } } } },
      approvedLock: { include: { user: { select: { username: true } } } },
      events: {
        orderBy: { createdAt: "asc" },
        include: { actor: { select: { username: true } } },
      },
    },
  })

  if (!detail) return null

  const credential = detail.gameId
    ? await prisma.playerCredential.findUnique({
        where: {
          playerId_gameId: {
            playerId: detail.playerId,
            gameId: detail.gameId,
          },
        },
        select: { gamingUsername: true },
      })
    : null

  return {
    ...detail,
    amount: Number(detail.amount),
    finalAmount: Number(detail.finalAmount),
    playerGamingUsername: credential?.gamingUsername ?? null,
    events: detail.events.map((event) => ({
      ...event,
      previousFinalAmount:
        event.previousFinalAmount === null
          ? null
          : Number(event.previousFinalAmount),
      newFinalAmount:
        event.newFinalAmount === null ? null : Number(event.newFinalAmount),
    })),
  }
}
