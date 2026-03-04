-- CreateTable
CREATE TABLE "nonces" (
    "id" TEXT NOT NULL,
    "wallet" VARCHAR(44) NOT NULL,
    "nonce" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nonces_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "nonces_nonce_key" ON "nonces"("nonce");

-- CreateIndex
CREATE INDEX "idx_nonces_wallet" ON "nonces"("wallet");

-- CreateIndex
CREATE INDEX "idx_nonces_expires" ON "nonces"("expires_at");

-- CreateIndex
CREATE INDEX "idx_scan_logs_event_result" ON "scan_logs"("event_id", "result");

-- CreateIndex
CREATE INDEX "idx_scan_logs_event_result_time" ON "scan_logs"("event_id", "result", "scanned_at");
