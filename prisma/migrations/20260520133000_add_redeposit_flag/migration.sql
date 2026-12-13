ALTER TABLE "Transaction"
ADD COLUMN "isRedeposit" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Transaction_type_status_isRedeposit_createdAt_idx"
ON "Transaction"("type", "status", "isRedeposit", "createdAt");
