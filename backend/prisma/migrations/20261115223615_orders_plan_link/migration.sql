-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "filled_qty" DECIMAL,
ADD COLUMN     "plan_id" BIGINT,
ADD COLUMN     "target_id" BIGINT;
