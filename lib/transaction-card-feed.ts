import "server-only"

import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

export type TransactionCardRecord = {
  id: string
  type: string
  status: string
  finalAmount: Prisma.Decimal
  isRedeposit: boolean
  createdAt: Date
  playerName: string
  agentUsername: string | null
  gameId: string | null
  gameName: string | null
}

export async function getTransactionCardFeed(where: Prisma.Sql) {
  return prisma.$queryRaw<TransactionCardRecord[]>(Prisma.sql`
    SELECT
      t."id",
      t."type"::text AS "type",
      t."status"::text AS "status",
      t."finalAmount",
      t."isRedeposit",
      t."createdAt",
      p."name" AS "playerName",
      u."username" AS "agentUsername",
      t."gameId" AS "gameId",
      g."name" AS "gameName"
    FROM "Transaction" t
    JOIN "Player" p ON p."id" = t."playerId"
    LEFT JOIN "User" u ON u."id" = t."createdByUserId"
    LEFT JOIN "Game" g ON g."id" = t."gameId"
    WHERE ${where}
    ORDER BY t."createdAt" DESC
    LIMIT 200
  `)
}
