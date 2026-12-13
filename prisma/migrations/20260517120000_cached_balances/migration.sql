ALTER TABLE "Player"
ADD COLUMN "allTimeDeposits" DECIMAL(15,2) NOT NULL DEFAULT 0,
ADD COLUMN "allTimeRedeems" DECIMAL(15,2) NOT NULL DEFAULT 0;

UPDATE "Player" AS p
SET
  "allTimeDeposits" = COALESCE(dep.total, 0),
  "allTimeRedeems" = COALESCE(red.total, 0)
FROM (
  SELECT
    p2."id" AS "playerId",
    COALESCE(dep.total, 0) AS total
  FROM "Player" AS p2
  LEFT JOIN (
    SELECT "playerId", SUM("finalAmount") AS total
    FROM "Transaction"
    WHERE "type" = 'DEPOSIT' AND "status" = 'COMPLETED'
    GROUP BY "playerId"
  ) AS dep ON dep."playerId" = p2."id"
) AS dep
LEFT JOIN (
  SELECT "playerId", SUM("finalAmount") AS total
  FROM "Transaction"
  WHERE "type" = 'REDEEM' AND "status" = 'PAID'
  GROUP BY "playerId"
) AS red ON red."playerId" = dep."playerId"
WHERE p."id" = dep."playerId";

ALTER TABLE "PlatformBalance"
ADD COLUMN "updatedAt" TIMESTAMPTZ(6);

UPDATE "PlatformBalance"
SET "updatedAt" = "recordedAt"
WHERE "updatedAt" IS NULL;

WITH ranked AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "platformId"
      ORDER BY "recordedAt" DESC, "id" DESC
    ) AS row_number
  FROM "PlatformBalance"
)
DELETE FROM "PlatformBalance"
WHERE "id" IN (
  SELECT "id"
  FROM ranked
  WHERE row_number > 1
);

ALTER TABLE "PlatformBalance"
ALTER COLUMN "amount" SET DEFAULT 0,
ALTER COLUMN "updatedAt" SET NOT NULL;

DROP INDEX IF EXISTS "PlatformBalance_platformId_recordedAt_idx";

CREATE UNIQUE INDEX "PlatformBalance_platformId_key"
ON "PlatformBalance"("platformId");

CREATE INDEX "PlatformBalance_platformId_idx"
ON "PlatformBalance"("platformId");

INSERT INTO "PlatformBalance" (
  "id",
  "platformId",
  "amount",
  "recordedAt",
  "updatedAt"
)
SELECT
  'platform-balance-' || p."id",
  p."id",
  COALESCE(dep.total, 0) - COALESCE(red.total, 0),
  NOW(),
  NOW()
FROM "PaymentPlatform" AS p
LEFT JOIN (
  SELECT "paymentPlatformId", SUM("finalAmount") AS total
  FROM "Transaction"
  WHERE
    "type" = 'DEPOSIT'
    AND "status" = 'COMPLETED'
    AND "paymentPlatformId" IS NOT NULL
  GROUP BY "paymentPlatformId"
) AS dep ON dep."paymentPlatformId" = p."id"
LEFT JOIN (
  SELECT "paymentPlatformId", SUM("finalAmount") AS total
  FROM "Transaction"
  WHERE
    "type" = 'REDEEM'
    AND "status" = 'PAID'
    AND "paymentPlatformId" IS NOT NULL
  GROUP BY "paymentPlatformId"
) AS red ON red."paymentPlatformId" = p."id"
ON CONFLICT ("platformId") DO UPDATE
SET
  "amount" = EXCLUDED."amount",
  "updatedAt" = EXCLUDED."updatedAt";
