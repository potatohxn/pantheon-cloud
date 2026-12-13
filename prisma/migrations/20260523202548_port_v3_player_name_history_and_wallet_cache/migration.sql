-- DropIndex
DROP INDEX "PaymentPlatform_name_key";

-- AlterTable
ALTER TABLE "PlatformBalance" ADD COLUMN     "depositCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "depositTotal" DECIMAL(15,2) NOT NULL DEFAULT 0,
ADD COLUMN     "redeemCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "redeemTotal" DECIMAL(15,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PlayerNameHistory" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "oldName" TEXT NOT NULL,
    "newName" TEXT NOT NULL,
    "changedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlayerNameHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlayerNameHistory_playerId_createdAt_idx" ON "PlayerNameHistory"("playerId", "createdAt");

-- CreateIndex
CREATE INDEX "PlayerNameHistory_changedByUserId_idx" ON "PlayerNameHistory"("changedByUserId");

-- AddForeignKey
ALTER TABLE "PlayerNameHistory" ADD CONSTRAINT "PlayerNameHistory_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerNameHistory" ADD CONSTRAINT "PlayerNameHistory_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
