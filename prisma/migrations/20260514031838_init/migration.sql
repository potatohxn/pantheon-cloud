-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'MANAGER', 'AGENT', 'CASHOUT', 'FINANCE');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('DEPOSIT', 'REDEEM');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('PENDING', 'APPROVED', 'COMPLETED', 'DECLINED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('TRANSACTION_CANCELLATION', 'USER_STATUS_CHANGE', 'SETTING_CHANGE', 'LOGIN', 'OTHER');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "pincodeHash" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'AGENT',
    "shift" TEXT,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMPTZ(6) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "lastActivity" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Player" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "username" TEXT,
    "balance" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "facebookPageId" TEXT,
    "facebookUrl" TEXT,
    "instagramUrl" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerCredential" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "gamingUsername" TEXT NOT NULL,
    "gamingPassword" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PlayerCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerNote" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByUserId" TEXT NOT NULL,

    CONSTRAINT "PlayerNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Game" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FacebookPage" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "agentUserId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "FacebookPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentFacebookWhitelist" (
    "agentUserId" TEXT NOT NULL,
    "facebookPageId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentFacebookWhitelist_pkey" PRIMARY KEY ("agentUserId","facebookPageId")
);

-- CreateTable
CREATE TABLE "FacebookPageNote" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FacebookPageNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentPlatform" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "parentId" TEXT,

    CONSTRAINT "PaymentPlatform_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformBalance" (
    "id" TEXT NOT NULL,
    "platformId" TEXT NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "recordedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformBalance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformActivity" (
    "id" TEXT NOT NULL,
    "platformId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(15,2),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformTransfer" (
    "id" TEXT NOT NULL,
    "fromPlatformId" TEXT NOT NULL,
    "toPlatformId" TEXT NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "scheduledFor" TIMESTAMPTZ(6),
    "completedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformTodoItem" (
    "id" TEXT NOT NULL,
    "platformId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformTodoItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" TEXT NOT NULL,
    "type" "TransactionType" NOT NULL,
    "status" "TransactionStatus" NOT NULL DEFAULT 'PENDING',
    "amount" DECIMAL(15,2) NOT NULL,
    "playerId" TEXT NOT NULL,
    "paymentPlatformId" TEXT,
    "gameId" TEXT,
    "facebookPageId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "processedByUserId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMPTZ(6),
    "redeemCompletedAt" TIMESTAMPTZ(6),
    "declinedAt" TIMESTAMPTZ(6),
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PendingRedeemLock" (
    "transactionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lastHeartbeat" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingRedeemLock_pkey" PRIMARY KEY ("transactionId")
);

-- CreateTable
CREATE TABLE "ApprovedRedeemLock" (
    "transactionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lastHeartbeat" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovedRedeemLock_pkey" PRIMARY KEY ("transactionId")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "SettingsPermission" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "settingKey" TEXT NOT NULL,
    "canEdit" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SettingsPermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SidebarConfig" (
    "userId" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "SidebarConfig_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "AdminNotification" (
    "id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "payload" JSONB NOT NULL,
    "actorUserId" TEXT,
    "acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminNotification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "User_status_idx" ON "User"("status");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expires_idx" ON "Session"("expires");

-- CreateIndex
CREATE UNIQUE INDEX "Player_username_key" ON "Player"("username");

-- CreateIndex
CREATE INDEX "Player_facebookPageId_idx" ON "Player"("facebookPageId");

-- CreateIndex
CREATE INDEX "Player_name_idx" ON "Player"("name");

-- CreateIndex
CREATE INDEX "Player_username_idx" ON "Player"("username");

-- CreateIndex
CREATE INDEX "PlayerCredential_gameId_idx" ON "PlayerCredential"("gameId");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerCredential_playerId_gameId_key" ON "PlayerCredential"("playerId", "gameId");

-- CreateIndex
CREATE INDEX "PlayerNote_playerId_idx" ON "PlayerNote"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "Game_name_key" ON "Game"("name");

-- CreateIndex
CREATE UNIQUE INDEX "FacebookPage_name_key" ON "FacebookPage"("name");

-- CreateIndex
CREATE INDEX "FacebookPage_agentUserId_idx" ON "FacebookPage"("agentUserId");

-- CreateIndex
CREATE INDEX "AgentFacebookWhitelist_facebookPageId_idx" ON "AgentFacebookWhitelist"("facebookPageId");

-- CreateIndex
CREATE INDEX "FacebookPageNote_pageId_idx" ON "FacebookPageNote"("pageId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentPlatform_name_key" ON "PaymentPlatform"("name");

-- CreateIndex
CREATE INDEX "PaymentPlatform_parentId_idx" ON "PaymentPlatform"("parentId");

-- CreateIndex
CREATE INDEX "PlatformBalance_platformId_recordedAt_idx" ON "PlatformBalance"("platformId", "recordedAt");

-- CreateIndex
CREATE INDEX "PlatformActivity_platformId_createdAt_idx" ON "PlatformActivity"("platformId", "createdAt");

-- CreateIndex
CREATE INDEX "PlatformTransfer_fromPlatformId_idx" ON "PlatformTransfer"("fromPlatformId");

-- CreateIndex
CREATE INDEX "PlatformTransfer_toPlatformId_idx" ON "PlatformTransfer"("toPlatformId");

-- CreateIndex
CREATE INDEX "PlatformTodoItem_platformId_idx" ON "PlatformTodoItem"("platformId");

-- CreateIndex
CREATE INDEX "Transaction_createdAt_idx" ON "Transaction"("createdAt");

-- CreateIndex
CREATE INDEX "Transaction_type_status_createdAt_idx" ON "Transaction"("type", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Transaction_paymentPlatformId_createdAt_idx" ON "Transaction"("paymentPlatformId", "createdAt");

-- CreateIndex
CREATE INDEX "Transaction_facebookPageId_createdAt_idx" ON "Transaction"("facebookPageId", "createdAt");

-- CreateIndex
CREATE INDEX "Transaction_playerId_createdAt_idx" ON "Transaction"("playerId", "createdAt");

-- CreateIndex
CREATE INDEX "Transaction_processedByUserId_createdAt_idx" ON "Transaction"("processedByUserId", "createdAt");

-- CreateIndex
CREATE INDEX "PendingRedeemLock_userId_idx" ON "PendingRedeemLock"("userId");

-- CreateIndex
CREATE INDEX "PendingRedeemLock_lastHeartbeat_idx" ON "PendingRedeemLock"("lastHeartbeat");

-- CreateIndex
CREATE INDEX "ApprovedRedeemLock_userId_idx" ON "ApprovedRedeemLock"("userId");

-- CreateIndex
CREATE INDEX "ApprovedRedeemLock_lastHeartbeat_idx" ON "ApprovedRedeemLock"("lastHeartbeat");

-- CreateIndex
CREATE INDEX "SettingsPermission_userId_idx" ON "SettingsPermission"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SettingsPermission_userId_settingKey_key" ON "SettingsPermission"("userId", "settingKey");

-- CreateIndex
CREATE INDEX "AdminNotification_type_createdAt_idx" ON "AdminNotification"("type", "createdAt");

-- CreateIndex
CREATE INDEX "AdminNotification_acknowledged_createdAt_idx" ON "AdminNotification"("acknowledged", "createdAt");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_facebookPageId_fkey" FOREIGN KEY ("facebookPageId") REFERENCES "FacebookPage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerCredential" ADD CONSTRAINT "PlayerCredential_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerCredential" ADD CONSTRAINT "PlayerCredential_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerNote" ADD CONSTRAINT "PlayerNote_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerNote" ADD CONSTRAINT "PlayerNote_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FacebookPage" ADD CONSTRAINT "FacebookPage_agentUserId_fkey" FOREIGN KEY ("agentUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentFacebookWhitelist" ADD CONSTRAINT "AgentFacebookWhitelist_agentUserId_fkey" FOREIGN KEY ("agentUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentFacebookWhitelist" ADD CONSTRAINT "AgentFacebookWhitelist_facebookPageId_fkey" FOREIGN KEY ("facebookPageId") REFERENCES "FacebookPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FacebookPageNote" ADD CONSTRAINT "FacebookPageNote_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "FacebookPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentPlatform" ADD CONSTRAINT "PaymentPlatform_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "PaymentPlatform"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformBalance" ADD CONSTRAINT "PlatformBalance_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "PaymentPlatform"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformActivity" ADD CONSTRAINT "PlatformActivity_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "PaymentPlatform"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformTransfer" ADD CONSTRAINT "PlatformTransfer_fromPlatformId_fkey" FOREIGN KEY ("fromPlatformId") REFERENCES "PaymentPlatform"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformTransfer" ADD CONSTRAINT "PlatformTransfer_toPlatformId_fkey" FOREIGN KEY ("toPlatformId") REFERENCES "PaymentPlatform"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformTodoItem" ADD CONSTRAINT "PlatformTodoItem_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "PaymentPlatform"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_paymentPlatformId_fkey" FOREIGN KEY ("paymentPlatformId") REFERENCES "PaymentPlatform"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_facebookPageId_fkey" FOREIGN KEY ("facebookPageId") REFERENCES "FacebookPage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_processedByUserId_fkey" FOREIGN KEY ("processedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PendingRedeemLock" ADD CONSTRAINT "PendingRedeemLock_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PendingRedeemLock" ADD CONSTRAINT "PendingRedeemLock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovedRedeemLock" ADD CONSTRAINT "ApprovedRedeemLock_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovedRedeemLock" ADD CONSTRAINT "ApprovedRedeemLock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SettingsPermission" ADD CONSTRAINT "SettingsPermission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SidebarConfig" ADD CONSTRAINT "SidebarConfig_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminNotification" ADD CONSTRAINT "AdminNotification_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
