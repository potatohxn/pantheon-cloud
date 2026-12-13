-- Cached activity timestamps on Player, maintained alongside the lifetime
-- totals (see lib/ledger-balances.ts). Stored value is the transaction's own
-- createdAt (player action time). Powers active/inactive segmentation without
-- scanning the Transaction table.
ALTER TABLE "Player" ADD COLUMN "lastDepositAt" TIMESTAMPTZ(6);
ALTER TABLE "Player" ADD COLUMN "lastRedeemAt" TIMESTAMPTZ(6);

CREATE INDEX "Player_lastDepositAt_idx" ON "Player" ("lastDepositAt");

-- Backfill from existing transaction history.
UPDATE "Player" AS p
SET "lastDepositAt" = sub.mx
FROM (
  SELECT "playerId", MAX("createdAt") AS mx
  FROM "Transaction"
  WHERE "type" = 'DEPOSIT' AND "status" = 'COMPLETED'
  GROUP BY "playerId"
) AS sub
WHERE p."id" = sub."playerId";

UPDATE "Player" AS p
SET "lastRedeemAt" = sub.mx
FROM (
  SELECT "playerId", MAX("createdAt") AS mx
  FROM "Transaction"
  WHERE "type" = 'REDEEM' AND "status" = 'PAID'
  GROUP BY "playerId"
) AS sub
WHERE p."id" = sub."playerId";
