/**
 * Recompute each player's cached allTimeDeposits / allTimeRedeems from the
 * imported transactions. Players with no transactions keep 0.
 *   pnpm exec tsx scripts/recompute-player-totals.ts
 */
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { PrismaClient } from "@prisma/client"

loadEnvFile(resolve(process.cwd(), ".env"))
loadEnvFile(resolve(process.cwd(), ".env.local"))
const prisma = new PrismaClient()

function loadEnvFile(filePath: string) {
  if (!existsSync(filePath)) return
  for (const rawLine of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)
    if (!m) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (!process.env[m[1]]) process.env[m[1]] = v
  }
}

async function main() {
  console.log("Recomputing player cached totals...")
  // Reset first so players whose transactions were removed go back to 0/null.
  await prisma.$executeRawUnsafe(`UPDATE "Player" SET "allTimeDeposits" = 0, "allTimeRedeems" = 0, "lastDepositAt" = NULL, "lastRedeemAt" = NULL`)
  await prisma.$executeRawUnsafe(`
    UPDATE "Player" AS p
    SET "allTimeDeposits" = COALESCE(dep.total, 0),
        "allTimeRedeems"  = COALESCE(red.total, 0),
        "lastDepositAt"   = dep.last_at,
        "lastRedeemAt"    = red.last_at
    FROM (
      SELECT "playerId", SUM("finalAmount") AS total, MAX("createdAt") AS last_at
      FROM "Transaction" WHERE "type" = 'DEPOSIT' AND "status" = 'COMPLETED'
      GROUP BY "playerId"
    ) AS dep
    FULL OUTER JOIN (
      SELECT "playerId", SUM("finalAmount") AS total, MAX("createdAt") AS last_at
      FROM "Transaction" WHERE "type" = 'REDEEM' AND "status" = 'PAID'
      GROUP BY "playerId"
    ) AS red ON red."playerId" = dep."playerId"
    WHERE p."id" = COALESCE(dep."playerId", red."playerId")
  `)
  const agg = await prisma.player.aggregate({ _sum: { allTimeDeposits: true, allTimeRedeems: true } })
  console.log(`Done. Total allTimeDeposits=${agg._sum.allTimeDeposits} allTimeRedeems=${agg._sum.allTimeRedeems}`)
}

main()
  .catch((e) => { console.error(`\n✗ ${e instanceof Error ? e.message : String(e)}\n`); process.exitCode = 1 })
  .finally(async () => { await prisma.$disconnect() })
