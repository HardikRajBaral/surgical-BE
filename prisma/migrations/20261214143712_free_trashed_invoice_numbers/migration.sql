-- AlterTable
ALTER TABLE "invoice" ADD COLUMN     "trashOriginalNumber" TEXT;

-- Free the invoice numbers of already-trashed invoices while keeping the
-- original number available for the Trash view.
UPDATE "invoice"
SET
  "trashOriginalNumber" = "invoiceNumber",
  "invoiceNumber" = "invoiceNumber" || '--trash-' || "id"
WHERE "trashedAt" IS NOT NULL AND "trashOriginalNumber" IS NULL;
