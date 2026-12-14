-- AlterTable
ALTER TABLE "invoice" ADD COLUMN     "returnReason" TEXT,
ADD COLUMN     "returnedAt" TIMESTAMP(3),
ADD COLUMN     "returnedBy" TEXT,
ADD COLUMN     "trashReason" TEXT,
ADD COLUMN     "trashedAt" TIMESTAMP(3),
ADD COLUMN     "trashedBy" TEXT;

-- CreateIndex
CREATE INDEX "invoice_trashedAt_idx" ON "invoice"("trashedAt");
