/*
  Warnings:

  - A unique constraint covering the columns `[ticket_type_id,section_id,row_from,row_to,seat_from,seat_to]` on the table `ticket_type_section_map` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "idx_tt_section_venue";

-- DropIndex
DROP INDEX "uq_tt_section";

-- AlterTable
ALTER TABLE "ticket_type_section_map" ADD COLUMN     "row_from" VARCHAR(50),
ADD COLUMN     "row_to" VARCHAR(50),
ADD COLUMN     "seat_from" INTEGER,
ADD COLUMN     "seat_to" INTEGER;

-- CreateIndex
CREATE INDEX "idx_tt_section_venue" ON "ticket_type_section_map"("venue_id", "section_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tt_zone_selector" ON "ticket_type_section_map"("ticket_type_id", "section_id", "row_from", "row_to", "seat_from", "seat_to");
