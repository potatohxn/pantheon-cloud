/**
 * One-time back-fill of the wallet cached aggregates (PlatformBalance) from the
 * imported transaction history. The bulk import bypassed the ledger hooks, so
 * these caches were empty. After this, the same hooks keep them current.
 *
 * Rules (matching the live page + ledger hooks):
 *   depositTotal/Count = COMPLETED, non-redeposit deposits on the wallet
 *   redeemTotal/Count  = PAID redeems on the wallet
 *   amount (balance)   = depositTotal - redeemTotal  (transfers/manual not back-filled per scope)
 *
 *   pnpm exec tsx scripts/backfill-wallet-cache.ts -- --apply
 */
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { PrismaClient } from "@prisma/client"

const APPLY = new Set(process.argv.slice(2)).has("--apply")
loadEnvFile(resolve(process.cwd(), ".env"))
loadEnvFile(resolve(process.cwd(), ".env.local"))
const prisma = new PrismaClient()
function loadEnvFile(fp: string) {
  if (!existsSync(fp)) return
  for (const l of readFileSync(fp, "utf8").split(/\r?\n/)) {
    const t = l.trim(); if (!t || t.startsWith("#")) continue
    const m = t.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/); if (!m) continue
    let v = m[2].trim(); if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (!process.env[m[1]]) process.env[m[1]] = v
  }
}

async function main() {
  console.log(`Mode: ${APPLY ? "APPLY" : "DRY RUN"}`)
  if (!APPLY) {
    const preview = await prisma.$queryRawUnsafe<any[]>(`
      SELECT COUNT(*)::int AS wallets,
             COALESCE(SUM(dep),0)::numeric AS total_dep,
             COALESCE(SUM(red),0)::numeric AS total_red
      FROM (
        SELECT "paymentPlatformId",
          SUM("finalAmount") FILTER (WHERE type='DEPOSIT' AND status='COMPLETED' AND "isRedeposit"=false AND "offLedger"=false) AS dep,
          SUM("finalAmount") FILTER (WHERE type='REDEEM' AND status='PAID') AS red
        FROM "Transaction" WHERE "paymentPlatformId" IS NOT NULL GROUP BY "paymentPlatformId"
      ) g`)
    console.log("Would populate:", preview[0])
    console.log("\nDry-run only. Re-run with -- --apply.")
    await prisma.$disconnect(); return
  }

  // Reset caches to 0 first (so wallets with no transactions are clean), then
  // upsert aggregates for every wallet that has transactions.
  await prisma.$executeRawUnsafe(`UPDATE "PlatformBalance" SET amount=0,"depositTotal"=0,"redeemTotal"=0,"depositCount"=0,"redeemCount"=0`)
  const affected = await prisma.$executeRawUnsafe(`
    INSERT INTO "PlatformBalance" ("id","platformId","amount","depositTotal","redeemTotal","depositCount","redeemCount","recordedAt","updatedAt")
    SELECT gen_random_uuid()::text, g."platformId", g.dep - g.red, g.dep, g.red, g.depc, g.redc, now(), now()
    FROM (
      SELECT "paymentPlatformId" AS "platformId",
        COALESCE(SUM("finalAmount") FILTER (WHERE type='DEPOSIT' AND status='COMPLETED' AND "isRedeposit"=false AND "offLedger"=false),0) AS dep,
        COALESCE(SUM("finalAmount") FILTER (WHERE type='REDEEM' AND status='PAID'),0) AS red,
        COUNT(*) FILTER (WHERE type='DEPOSIT' AND status='COMPLETED' AND "isRedeposit"=false AND "offLedger"=false)::int AS depc,
        COUNT(*) FILTER (WHERE type='REDEEM' AND status='PAID')::int AS redc
      FROM "Transaction" WHERE "paymentPlatformId" IS NOT NULL GROUP BY "paymentPlatformId"
    ) g
    ON CONFLICT ("platformId") DO UPDATE SET
      "amount"=EXCLUDED."amount", "depositTotal"=EXCLUDED."depositTotal", "redeemTotal"=EXCLUDED."redeemTotal",
      "depositCount"=EXCLUDED."depositCount", "redeemCount"=EXCLUDED."redeemCount", "updatedAt"=now()
  `)
  console.log(`Upserted balance rows for ${affected} wallets.`)
  const agg = await prisma.platformBalance.aggregate({ _sum: { depositTotal: true, redeemTotal: true, amount: true }, _count: true })
  console.log(`PlatformBalance rows: ${agg._count} | sum depositTotal=${agg._sum.depositTotal} redeemTotal=${agg._sum.redeemTotal} balance=${agg._sum.amount}`)
  await prisma.$disconnect()
}
main().catch((e) => { console.error(e); process.exitCode = 1 }).finally(() => prisma.$disconnect())
