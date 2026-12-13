-- Staff roles: "Agent" becomes "Executive", and a new "Supervisor" role is added.
--
-- RENAME VALUE keeps the same enum entry, so every existing AGENT user becomes
-- EXECUTIVE in place and the column default follows the rename automatically.
ALTER TYPE "UserRole" RENAME VALUE 'AGENT' TO 'EXECUTIVE';

ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPERVISOR' AFTER 'MANAGER';

-- Role-keyed settings (role permissions, sidebar visibility, whitelist page
-- limits) store JSON objects keyed by role name: carry any AGENT entry over.
UPDATE "Setting"
SET "value" = ("value" - 'AGENT') || jsonb_build_object('EXECUTIVE', "value" -> 'AGENT')
WHERE jsonb_typeof("value") = 'object' AND "value" ? 'AGENT';
