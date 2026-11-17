-- AlterTable: Add acceptedPayments modes to cafes and cafe_submissions
ALTER TABLE "cafes"
ADD COLUMN IF NOT EXISTS "acceptedPayments" TEXT[] NOT NULL DEFAULT ARRAY['ALL_EWALLETS', 'ALL_CARDS', 'OVER_THE_COUNTER']::TEXT[];

ALTER TABLE "cafe_submissions"
ADD COLUMN IF NOT EXISTS "acceptedPayments" TEXT[] NOT NULL DEFAULT ARRAY['ALL_EWALLETS', 'ALL_CARDS', 'OVER_THE_COUNTER']::TEXT[];
