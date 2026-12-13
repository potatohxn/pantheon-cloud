-- Redesign deposit/redeem lifecycle.
CREATE TYPE "TransactionStatus_new" AS ENUM (
  'PENDING',
  'APPROVED',
  'COMPLETED',
  'PAID',
  'DECLINED',
  'CANCELLED'
);

ALTER TABLE "Transaction"
ADD COLUMN "finalAmount" DECIMAL(15,2),
ADD COLUMN "cancelledAt" TIMESTAMPTZ(6);

UPDATE "Transaction"
SET "finalAmount" = "amount"
WHERE "finalAmount" IS NULL;

ALTER TABLE "Transaction"
ALTER COLUMN "status" DROP DEFAULT,
ALTER COLUMN "status" TYPE TEXT USING ("status"::text);

UPDATE "Transaction"
SET
  "status" = 'CANCELLED',
  "cancelledAt" = COALESCE("declinedAt", "updatedAt")
WHERE "type" = 'DEPOSIT'
  AND "status" = 'DECLINED';

UPDATE "Transaction"
SET "status" = 'PAID'
WHERE "type" = 'REDEEM'
  AND "status" = 'COMPLETED';

ALTER TABLE "Transaction"
ALTER COLUMN "status" TYPE "TransactionStatus_new"
USING ("status"::text::"TransactionStatus_new");

ALTER TYPE "TransactionStatus" RENAME TO "TransactionStatus_old";
ALTER TYPE "TransactionStatus_new" RENAME TO "TransactionStatus";
DROP TYPE "TransactionStatus_old";

ALTER TABLE "Transaction"
ALTER COLUMN "status" SET DEFAULT 'PENDING';

ALTER TABLE "Transaction"
ALTER COLUMN "finalAmount" SET NOT NULL;

ALTER TABLE "Transaction"
ADD CONSTRAINT "Transaction_status_matches_type_check"
CHECK (
  ("type" = 'DEPOSIT' AND "status" IN ('COMPLETED', 'CANCELLED'))
  OR
  ("type" = 'REDEEM' AND "status" IN ('PENDING', 'APPROVED', 'PAID', 'DECLINED'))
);

CREATE TYPE "TransactionEventType" AS ENUM (
  'DEPOSIT_CREATED',
  'DEPOSIT_CANCELLED',
  'REDEEM_CREATED',
  'REDEEM_AMOUNT_CHANGED',
  'REDEEM_APPROVED',
  'REDEEM_PAID',
  'REDEEM_DECLINED',
  'REDEEM_REVERSED_TO_PENDING',
  'REDEEM_REVERSED_TO_APPROVED'
);

CREATE TABLE "TransactionEvent" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "type" "TransactionEventType" NOT NULL,
    "fromStatus" "TransactionStatus",
    "toStatus" "TransactionStatus",
    "previousFinalAmount" DECIMAL(15,2),
    "newFinalAmount" DECIMAL(15,2),
    "note" TEXT NOT NULL,
    "metadata" JSONB,
    "actorUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransactionEvent_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "TransactionEvent"
ADD CONSTRAINT "TransactionEvent_transactionId_fkey"
FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TransactionEvent"
ADD CONSTRAINT "TransactionEvent_actorUserId_fkey"
FOREIGN KEY ("actorUserId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "TransactionEvent_transactionId_createdAt_idx"
ON "TransactionEvent"("transactionId", "createdAt");

CREATE INDEX "TransactionEvent_type_createdAt_idx"
ON "TransactionEvent"("type", "createdAt");

CREATE INDEX "Transaction_audit_completed_deposits_idx"
ON "Transaction"("createdAt")
WHERE "type" = 'DEPOSIT' AND "status" = 'COMPLETED';

CREATE INDEX "Transaction_audit_paid_redeems_idx"
ON "Transaction"("redeemCompletedAt")
WHERE "type" = 'REDEEM'
  AND "status" = 'PAID'
  AND "redeemCompletedAt" IS NOT NULL;
