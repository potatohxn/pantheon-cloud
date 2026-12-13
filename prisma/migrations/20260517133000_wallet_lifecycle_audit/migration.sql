-- Capture the wallet creator for new records while preserving existing rows.
ALTER TABLE "PaymentPlatform"
ADD COLUMN "createdByUserId" TEXT;

-- Capture who performed future wallet activity events.
ALTER TABLE "PlatformActivity"
ADD COLUMN "actorUserId" TEXT;

CREATE INDEX "PaymentPlatform_createdByUserId_idx"
ON "PaymentPlatform"("createdByUserId");

CREATE INDEX "PlatformActivity_actorUserId_idx"
ON "PlatformActivity"("actorUserId");

ALTER TABLE "PaymentPlatform"
ADD CONSTRAINT "PaymentPlatform_createdByUserId_fkey"
FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PlatformActivity"
ADD CONSTRAINT "PlatformActivity_actorUserId_fkey"
FOREIGN KEY ("actorUserId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
