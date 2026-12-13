-- Off-ledger deposit flag. Additive, safe (constant default → metadata-only on PG11+).
ALTER TABLE "Transaction" ADD COLUMN "offLedger" BOOLEAN NOT NULL DEFAULT false;
