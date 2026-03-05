/*
  Warnings:

  - A unique constraint covering the columns `[slug]` on the table `events` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "events" ADD COLUMN     "address" VARCHAR(500),
ADD COLUMN     "category" VARCHAR(50),
ADD COLUMN     "city" VARCHAR(100),
ADD COLUMN     "is_featured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "slug" VARCHAR(280);

-- CreateIndex
CREATE UNIQUE INDEX "events_slug_key" ON "events"("slug");

-- CreateIndex
CREATE INDEX "idx_events_category" ON "events"("category");

-- CreateIndex
CREATE INDEX "idx_events_city" ON "events"("city");

-- CreateIndex
CREATE INDEX "idx_events_featured" ON "events"("is_featured");
