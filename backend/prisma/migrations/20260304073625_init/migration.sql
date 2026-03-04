-- CreateTable (nonces for auth)
CREATE TABLE "nonces" (
    "id" TEXT NOT NULL,
    "wallet" VARCHAR(44) NOT NULL,
    "nonce" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nonces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizers" (
    "id" TEXT NOT NULL,
    "wallet_address" VARCHAR(44) NOT NULL,
    "display_name" VARCHAR(255),
    "email" VARCHAR(255),
    "avatar_url" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organizers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "venue" VARCHAR(255),
    "start_at" TIMESTAMPTZ NOT NULL,
    "end_at" TIMESTAMPTZ,
    "organizer_id" TEXT NOT NULL,
    "gate_pubkey" VARCHAR(44),
    "network" VARCHAR(20) NOT NULL DEFAULT 'devnet',
    "image_url" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'draft',
    "offline_policy" VARCHAR(20) NOT NULL DEFAULT 'pessimistic',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_types" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "price_sol" DECIMAL(18,9),
    "price_fiat" DECIMAL(12,2),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'KZT',
    "max_supply" INTEGER,
    "minted_count" INTEGER NOT NULL DEFAULT 0,
    "max_entries" INTEGER NOT NULL DEFAULT 1,
    "transferable" BOOLEAN NOT NULL DEFAULT false,
    "metadata_uri" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tickets" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "type_id" TEXT NOT NULL,
    "mint_address" VARCHAR(44) NOT NULL,
    "owner_wallet" VARCHAR(44) NOT NULL,
    "tx_signature" VARCHAR(128),
    "status" VARCHAR(20) NOT NULL DEFAULT 'active',
    "used_at" TIMESTAMPTZ,
    "entry_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scan_logs" (
    "id" TEXT NOT NULL,
    "ticket_id" TEXT,
    "event_id" TEXT NOT NULL,
    "gate_id" VARCHAR(100),
    "scanner_wallet" VARCHAR(44),
    "result" VARCHAR(20) NOT NULL,
    "reason" TEXT,
    "payload_raw" JSONB,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "is_offline" BOOLEAN NOT NULL DEFAULT false,
    "scanned_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scan_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custodial_wallets" (
    "id" TEXT NOT NULL,
    "ticket_id" TEXT,
    "wallet_address" VARCHAR(44) NOT NULL,
    "encrypted_key" BYTEA NOT NULL,
    "iv" BYTEA NOT NULL,
    "auth_tag" BYTEA NOT NULL,
    "auth_token" VARCHAR(128) NOT NULL,
    "contact_type" VARCHAR(10) NOT NULL,
    "contact_value" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "custodial_wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "ticket_type_id" TEXT NOT NULL,
    "buyer_wallet" VARCHAR(44),
    "buyer_email" VARCHAR(255),
    "buyer_phone" VARCHAR(20),
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "seat" VARCHAR(50),
    "price_sol" DECIMAL(18,9),
    "price_fiat" DECIMAL(12,2),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'KZT',
    "payment_method" VARCHAR(20) NOT NULL,
    "payment_status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "payment_id" VARCHAR(255),
    "paid_at" TIMESTAMPTZ,
    "mint_status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "ticket_id" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "expires_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "method" VARCHAR(20) NOT NULL,
    "external_id" VARCHAR(255),
    "amount" DECIMAL(12,2),
    "currency" VARCHAR(3),
    "tx_signature" VARCHAR(128),
    "amount_sol" DECIMAL(18,9),
    "from_wallet" VARCHAR(44),
    "to_wallet" VARCHAR(44),
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "raw_response" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listings" (
    "id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "seller_wallet" VARCHAR(44) NOT NULL,
    "price_sol" DECIMAL(18,9),
    "price_fiat" DECIMAL(12,2),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'KZT',
    "status" VARCHAR(20) NOT NULL DEFAULT 'active',
    "expires_at" TIMESTAMPTZ,
    "buyer_wallet" VARCHAR(44),
    "buyer_email" VARCHAR(255),
    "sold_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resale_policies" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "resale_enabled" BOOLEAN NOT NULL DEFAULT false,
    "royalty_percent" DECIMAL(5,2) NOT NULL DEFAULT 10.00,
    "max_price_mul" DECIMAL(5,2) NOT NULL DEFAULT 1.50,
    "min_price_mul" DECIMAL(5,2) NOT NULL DEFAULT 0.50,
    "platform_fee_pct" DECIMAL(5,2) NOT NULL DEFAULT 2.50,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resale_policies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex (nonces)
CREATE UNIQUE INDEX "nonces_nonce_key" ON "nonces"("nonce");

-- CreateIndex
CREATE INDEX "idx_nonces_wallet" ON "nonces"("wallet");

-- CreateIndex
CREATE INDEX "idx_nonces_expires" ON "nonces"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "organizers_wallet_address_key" ON "organizers"("wallet_address");

-- CreateIndex
CREATE INDEX "idx_events_organizer" ON "events"("organizer_id");

-- CreateIndex
CREATE INDEX "idx_events_status" ON "events"("status");

-- CreateIndex
CREATE INDEX "idx_events_start" ON "events"("start_at");

-- CreateIndex
CREATE INDEX "idx_ticket_types_event" ON "ticket_types"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_mint_address_key" ON "tickets"("mint_address");

-- CreateIndex
CREATE INDEX "idx_tickets_event" ON "tickets"("event_id");

-- CreateIndex
CREATE INDEX "idx_tickets_mint" ON "tickets"("mint_address");

-- CreateIndex
CREATE INDEX "idx_tickets_owner" ON "tickets"("owner_wallet");

-- CreateIndex
CREATE INDEX "idx_tickets_status" ON "tickets"("status");

-- CreateIndex
CREATE INDEX "idx_scan_logs_ticket" ON "scan_logs"("ticket_id");

-- CreateIndex
CREATE INDEX "idx_scan_logs_event" ON "scan_logs"("event_id");

-- CreateIndex
CREATE INDEX "idx_scan_logs_result" ON "scan_logs"("result");

-- CreateIndex
CREATE INDEX "idx_scan_logs_time" ON "scan_logs"("scanned_at");

-- CreateIndex
CREATE UNIQUE INDEX "custodial_wallets_ticket_id_key" ON "custodial_wallets"("ticket_id");

-- CreateIndex
CREATE UNIQUE INDEX "custodial_wallets_wallet_address_key" ON "custodial_wallets"("wallet_address");

-- CreateIndex
CREATE UNIQUE INDEX "custodial_wallets_auth_token_key" ON "custodial_wallets"("auth_token");

-- CreateIndex
CREATE INDEX "idx_custodial_ticket" ON "custodial_wallets"("ticket_id");

-- CreateIndex
CREATE INDEX "idx_custodial_token" ON "custodial_wallets"("auth_token");

-- CreateIndex
CREATE INDEX "idx_orders_event" ON "orders"("event_id");

-- CreateIndex
CREATE INDEX "idx_orders_payment" ON "orders"("payment_status");

-- CreateIndex
CREATE INDEX "idx_orders_status" ON "orders"("status");

-- CreateIndex
CREATE INDEX "idx_orders_expires" ON "orders"("expires_at");

-- CreateIndex
CREATE INDEX "idx_payments_order" ON "payments"("order_id");

-- CreateIndex
CREATE INDEX "idx_payments_external" ON "payments"("external_id");

-- CreateIndex
CREATE INDEX "idx_listings_ticket" ON "listings"("ticket_id");

-- CreateIndex
CREATE INDEX "idx_listings_status" ON "listings"("status");

-- CreateIndex
CREATE UNIQUE INDEX "resale_policies_event_id_key" ON "resale_policies"("event_id");

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_organizer_id_fkey" FOREIGN KEY ("organizer_id") REFERENCES "organizers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_types" ADD CONSTRAINT "ticket_types_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "ticket_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scan_logs" ADD CONSTRAINT "scan_logs_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scan_logs" ADD CONSTRAINT "scan_logs_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custodial_wallets" ADD CONSTRAINT "custodial_wallets_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_ticket_type_id_fkey" FOREIGN KEY ("ticket_type_id") REFERENCES "ticket_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resale_policies" ADD CONSTRAINT "resale_policies_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
