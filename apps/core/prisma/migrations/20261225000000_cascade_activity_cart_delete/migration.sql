-- AlterTable
ALTER TABLE "activity" DROP CONSTRAINT "activity_cart_id_fkey";

-- AddForeignKey
ALTER TABLE "activity" ADD CONSTRAINT "activity_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "cart"("id") ON DELETE CASCADE ON UPDATE CASCADE;
