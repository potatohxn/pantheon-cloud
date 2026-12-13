-- Marketing outreach log: one row per agent contact attempt against a player.
-- The outcome sets suppressUntil so the player drops out of outreach lists
-- until the window expires. Windows are configurable via the
-- "marketing.suppression" Setting.
CREATE TYPE "OutreachOutcome" AS ENUM (
  'REACHED_OUT',
  'CONVERTED',
  'NOT_INTERESTED',
  'UNREACHABLE',
  'DO_NOT_CONTACT'
);

CREATE TABLE "OutreachLog" (
  "id"             TEXT NOT NULL,
  "playerId"       TEXT NOT NULL,
  "agentId"        TEXT NOT NULL,
  "facebookPageId" TEXT,
  "outcome"        "OutreachOutcome" NOT NULL,
  "note"           TEXT,
  "contactedAt"    TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "suppressUntil"  TIMESTAMPTZ(6),
  CONSTRAINT "OutreachLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OutreachLog_playerId_contactedAt_idx" ON "OutreachLog" ("playerId", "contactedAt");
CREATE INDEX "OutreachLog_playerId_suppressUntil_idx" ON "OutreachLog" ("playerId", "suppressUntil");
CREATE INDEX "OutreachLog_contactedAt_idx" ON "OutreachLog" ("contactedAt");

ALTER TABLE "OutreachLog"
  ADD CONSTRAINT "OutreachLog_playerId_fkey" FOREIGN KEY ("playerId")
    REFERENCES "Player" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OutreachLog"
  ADD CONSTRAINT "OutreachLog_agentId_fkey" FOREIGN KEY ("agentId")
    REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
