ALTER TABLE "User" ADD COLUMN "lastResetRequestedAt" TIMESTAMP(3);
-- Retain only the newest outstanding link before enforcing one unused token/user.
UPDATE "PasswordReset" AS older SET "usedAt" = CURRENT_TIMESTAMP
WHERE older."usedAt" IS NULL AND EXISTS (
  SELECT 1 FROM "PasswordReset" AS newer
  WHERE newer."userId" = older."userId" AND newer."usedAt" IS NULL
    AND (newer."createdAt", newer."id") > (older."createdAt", older."id")
);
CREATE UNIQUE INDEX "PasswordReset_one_unused_per_user"
ON "PasswordReset"("userId") WHERE "usedAt" IS NULL;
