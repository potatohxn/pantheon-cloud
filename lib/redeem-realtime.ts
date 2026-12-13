import { prisma } from "@/lib/prisma"
import type { RealtimeRedeem, RedeemStatus } from "@/lib/pusher-events"

function isRedeemStatus(status: string): status is RedeemStatus {
  return (
    status === "PENDING" ||
    status === "APPROVED" ||
    status === "PAID" ||
    status === "DECLINED"
  )
}

export async function getRealtimeRedeem(
  transactionId: string,
): Promise<RealtimeRedeem | null> {
  const redeem = await prisma.transaction.findUnique({
    where: { id: transactionId },
    include: {
      player: { select: { name: true, username: true } },
      facebookPage: { select: { id: true, name: true } },
      game: { select: { name: true } },
      paymentPlatform: { select: { name: true } },
      createdBy: { select: { username: true } },
    },
  })

  if (!redeem || redeem.type !== "REDEEM" || !isRedeemStatus(redeem.status)) {
    return null
  }

  return {
    id: redeem.id,
    amount: Number(redeem.finalAmount),
    status: redeem.status,
    createdAt: redeem.createdAt.toISOString(),
    approvedAt: redeem.approvedAt?.toISOString() ?? null,
    paidAt: redeem.redeemCompletedAt?.toISOString() ?? null,
    playerName: redeem.player.name,
    playerUsername: redeem.player.username,
    pageId: redeem.facebookPage?.id ?? null,
    pageName: redeem.facebookPage?.name ?? null,
    gameName: redeem.game?.name ?? null,
    platformName: redeem.paymentPlatform?.name ?? null,
    agentName: redeem.createdBy.username,
  }
}
