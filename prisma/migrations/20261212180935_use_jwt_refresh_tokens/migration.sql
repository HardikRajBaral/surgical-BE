-- Old opaque-token sessions are not valid JWT refresh tokens.
DELETE FROM "refresh_tokens";

-- DropIndex
DROP INDEX "refresh_tokens_tokenHash_key";

-- AlterTable
ALTER TABLE "refresh_tokens" DROP COLUMN "tokenHash",
ALTER COLUMN "id" DROP DEFAULT;
