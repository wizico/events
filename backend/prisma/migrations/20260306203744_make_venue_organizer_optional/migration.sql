-- DropForeignKey
ALTER TABLE "venues" DROP CONSTRAINT "venues_organizer_id_fkey";

-- AlterTable
ALTER TABLE "venues" ALTER COLUMN "organizer_id" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "venues" ADD CONSTRAINT "venues_organizer_id_fkey" FOREIGN KEY ("organizer_id") REFERENCES "organizers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
