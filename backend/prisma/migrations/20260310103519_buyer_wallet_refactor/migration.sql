/*
  Buyer Wallet Refactor: custodial_wallets ticket_id → buyer_email
  One wallet per buyer (not per ticket).
*/

-- DropForeignKey
ALTER TABLE "custodial_wallets" DROP CONSTRAINT "custodial_wallets_ticket_id_fkey";

-- DropIndex
DROP INDEX "custodial_wallets_ticket_id_key";

-- DropIndex
DROP INDEX "idx_custodial_ticket";

-- AlterTable
ALTER TABLE "custodial_wallets" DROP COLUMN "contact_value",
DROP COLUMN "ticket_id",
ADD COLUMN "buyer_email" VARCHAR(255) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "custodial_wallets_buyer_email_key" ON "custodial_wallets"("buyer_email");

-- CreateIndex
CREATE INDEX "idx_custodial_buyer_email" ON "custodial_wallets"("buyer_email");

-- CreateIndex
CREATE INDEX "idx_orders_buyer_email" ON "orders"("buyer_email");
