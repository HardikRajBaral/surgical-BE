-- DropForeignKey
ALTER TABLE "invoice_items" DROP CONSTRAINT "invoice_items_inventoryId_fkey";

-- AlterTable
ALTER TABLE "inventory" ADD COLUMN     "country" TEXT NOT NULL DEFAULT 'Unknown';

-- AlterTable
ALTER TABLE "invoice_items" ALTER COLUMN "inventoryId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_inventoryId_fkey" FOREIGN KEY ("inventoryId") REFERENCES "inventory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
