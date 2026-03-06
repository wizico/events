-- CreateTable
CREATE TABLE "ticket_type_section_map" (
    "id" TEXT NOT NULL,
    "ticket_type_id" TEXT NOT NULL,
    "section_id" VARCHAR(100) NOT NULL,
    "venue_id" TEXT NOT NULL,

    CONSTRAINT "ticket_type_section_map_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_tt_section_venue" ON "ticket_type_section_map"("section_id", "venue_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tt_section" ON "ticket_type_section_map"("ticket_type_id", "section_id");

-- AddForeignKey
ALTER TABLE "ticket_type_section_map" ADD CONSTRAINT "ticket_type_section_map_ticket_type_id_fkey" FOREIGN KEY ("ticket_type_id") REFERENCES "ticket_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_type_section_map" ADD CONSTRAINT "ticket_type_section_map_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE CASCADE;
