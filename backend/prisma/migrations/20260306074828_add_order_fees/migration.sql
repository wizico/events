-- AlterTable
ALTER TABLE "events" ADD COLUMN     "service_fee_percent" DECIMAL(5,2);

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "payment_fee" DECIMAL(12,2),
ADD COLUMN     "service_fee" DECIMAL(12,2),
ADD COLUMN     "total_amount" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "organizers" ADD COLUMN     "service_fee_percent" DECIMAL(5,2);
