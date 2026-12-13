import "server-only"

import { cache } from "react"
import { prisma } from "@/lib/prisma"

export const getPlayerProfileEntity = cache((playerId: string) =>
  prisma.player.findUnique({
    where: { id: playerId },
    select: {
      id: true,
      name: true,
      username: true,
      allTimeDeposits: true,
      allTimeRedeems: true,
      facebookPage: { select: { id: true, name: true } },
    },
  }),
)

export const getFacebookPageProfileEntity = cache((id: string) =>
  prisma.facebookPage.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      isActive: true,
      agentUserId: true,
    },
  }),
)

export const getPaymentPlatformProfileEntity = cache((id: string) =>
  prisma.paymentPlatform.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      address: true,
      isActive: true,
      createdAt: true,
      parentId: true,
      parent: { select: { id: true, name: true } },
      balance: {
        select: {
          amount: true,
          depositTotal: true,
          redeemTotal: true,
          depositCount: true,
          redeemCount: true,
        },
      },
      createdBy: { select: { username: true } },
    },
  }),
)
