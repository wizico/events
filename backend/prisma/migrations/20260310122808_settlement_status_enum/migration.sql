/*
  Warnings:

  - The `status` column on the `settlements` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('pending', 'approved', 'paid', 'failed');

-- AlterTable
ALTER TABLE "settlements" DROP COLUMN "status",
ADD COLUMN     "status" "SettlementStatus" NOT NULL DEFAULT 'pending';

-- CreateIndex
CREATE INDEX "idx_settlements_status" ON "settlements"("status");
