-- Inactive (trashed) invoices now keep their invoice number reserved.
-- Restore any original numbers that were freed by the earlier trash-reuse
-- behaviour, but only when the original number is still available.
UPDATE "invoice" AS trashed
SET
  "invoiceNumber" = trashed."trashOriginalNumber",
  "trashOriginalNumber" = NULL
WHERE
  trashed."trashedAt" IS NOT NULL
  AND trashed."trashOriginalNumber" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "invoice" AS other
    WHERE other."invoiceNumber" = trashed."trashOriginalNumber"
      AND other."id" <> trashed."id"
  );
