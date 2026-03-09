-- AlterTable
ALTER TABLE "users" ADD COLUMN     "verification_token_expiry" TIMESTAMPTZ;

-- CreateIndex
CREATE INDEX "idx_users_verification_token" ON "users"("verification_token");
