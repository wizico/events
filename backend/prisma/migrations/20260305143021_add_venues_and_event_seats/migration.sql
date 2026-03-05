-- AlterTable
ALTER TABLE "events" ADD COLUMN     "venue_id" TEXT;

-- CreateTable
CREATE TABLE "venues" (
    "id" TEXT NOT NULL,
    "organizer_id" TEXT NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "layout" JSONB NOT NULL,
    "total_seats" INTEGER NOT NULL DEFAULT 0,
    "width" INTEGER NOT NULL DEFAULT 1000,
    "height" INTEGER NOT NULL DEFAULT 600,
    "background_url" TEXT,
    "is_template" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "venues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "venue_seats" (
    "id" TEXT NOT NULL,
    "venue_id" TEXT NOT NULL,
    "section_id" VARCHAR(100) NOT NULL,
    "row_label" VARCHAR(50),
    "seat_label" VARCHAR(50) NOT NULL,
    "seat_index" INTEGER NOT NULL,
    "x" DOUBLE PRECISION NOT NULL,
    "y" DOUBLE PRECISION NOT NULL,
    "price_override" DECIMAL(12,2),
    "is_disabled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "venue_seats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_seats" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "venue_seat_id" TEXT NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'available',
    "locked_by" TEXT,
    "locked_until" TIMESTAMPTZ,
    "ticket_id" TEXT,

    CONSTRAINT "event_seats_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_venues_organizer" ON "venues"("organizer_id");

-- CreateIndex
CREATE INDEX "idx_venue_seats_venue" ON "venue_seats"("venue_id");

-- CreateIndex
CREATE INDEX "idx_venue_seats_section" ON "venue_seats"("venue_id", "section_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_venue_seat" ON "venue_seats"("venue_id", "section_id", "row_label", "seat_label");

-- CreateIndex
CREATE UNIQUE INDEX "event_seats_ticket_id_key" ON "event_seats"("ticket_id");

-- CreateIndex
CREATE INDEX "idx_event_seats_event" ON "event_seats"("event_id");

-- CreateIndex
CREATE INDEX "idx_event_seats_status" ON "event_seats"("event_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_event_seat" ON "event_seats"("event_id", "venue_seat_id");

-- CreateIndex
CREATE INDEX "idx_events_venue" ON "events"("venue_id");

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venues" ADD CONSTRAINT "venues_organizer_id_fkey" FOREIGN KEY ("organizer_id") REFERENCES "organizers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venue_seats" ADD CONSTRAINT "venue_seats_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_seats" ADD CONSTRAINT "event_seats_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_seats" ADD CONSTRAINT "event_seats_venue_seat_id_fkey" FOREIGN KEY ("venue_seat_id") REFERENCES "venue_seats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
