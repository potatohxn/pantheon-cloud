-- Merge Duplicates feature: mark fully-merged profiles + audit event type.
ALTER TABLE "Player" ADD COLUMN "mergedIntoId" TEXT;

ALTER TABLE "Player" ADD CONSTRAINT "Player_mergedIntoId_fkey"
  FOREIGN KEY ("mergedIntoId") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TYPE "TransactionEventType" ADD VALUE 'MERGED_FROM_DUPLICATE';
