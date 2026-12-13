-- AlterTable
-- "Closed" accounts reuse status = INACTIVE; these markers record that the
-- account was closed (staff left) and why. Both are NULL for normal accounts.
ALTER TABLE "User" ADD COLUMN     "closedAt" TIMESTAMPTZ(6),
ADD COLUMN     "closedReason" TEXT;
