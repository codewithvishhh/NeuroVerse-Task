ALTER TABLE "roles"
ADD COLUMN "is_default" BOOLEAN NOT NULL DEFAULT false;

-- Preserve the seeded registration default if this migration follows an older seed.
UPDATE "roles"
SET "is_default" = true
WHERE "name" = 'User';

ALTER TABLE "refresh_tokens"
ADD COLUMN "session_id" UUID;

-- Existing refresh tokens belong to separate sessions until they are rotated.
UPDATE "refresh_tokens"
SET "session_id" = gen_random_uuid()
WHERE "session_id" IS NULL;

ALTER TABLE "refresh_tokens"
ALTER COLUMN "session_id" SET NOT NULL;

CREATE INDEX "refresh_tokens_session_id_revoked_at_idx"
ON "refresh_tokens"("session_id", "revoked_at");
