-- CreateTable
CREATE TABLE "buyer_login_tokens" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "token" VARCHAR(255) NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "buyer_login_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "buyer_login_tokens_token_key" ON "buyer_login_tokens"("token");

-- CreateIndex
CREATE INDEX "idx_buyer_login_tokens_email" ON "buyer_login_tokens"("email");

-- CreateIndex
CREATE INDEX "idx_buyer_login_tokens_expires" ON "buyer_login_tokens"("expires_at");
