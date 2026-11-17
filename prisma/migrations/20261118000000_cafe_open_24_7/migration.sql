-- AlterTable: Add isOpen247 flag to cafes and cafe_submissions
ALTER TABLE "cafes"
ADD COLUMN IF NOT EXISTS "isOpen247" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "cafe_submissions"
ADD COLUMN IF NOT EXISTS "isOpen247" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "cafes_isOpen247_idx" ON "cafes"("isOpen247");
