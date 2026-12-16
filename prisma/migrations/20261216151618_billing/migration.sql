-- AlterEnum
BEGIN;
CREATE TYPE "PaymentMethod_new" AS ENUM ('CASH', 'BANK_TRANSFER');
ALTER TABLE "Payment" ALTER COLUMN "method" TYPE "PaymentMethod_new" USING ("method"::text::"PaymentMethod_new");
ALTER TYPE "PaymentMethod" RENAME TO "PaymentMethod_old";
ALTER TYPE "PaymentMethod_new" RENAME TO "PaymentMethod";
DROP TYPE "public"."PaymentMethod_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_discountAuthorizedById_fkey";

-- DropForeignKey
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_visitId_fkey";

-- DropIndex
DROP INDEX "VisitCharge_visitId_idx";

-- AlterTable
ALTER TABLE "Payment" DROP COLUMN "discountAmount",
DROP COLUMN "discountAuthorizedById",
DROP COLUMN "paymentType",
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL,
ALTER COLUMN "visitId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "VisitCharge" DROP COLUMN "description",
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "patientId" TEXT NOT NULL,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- DropEnum
DROP TYPE "PaymentType";

-- CreateIndex
CREATE UNIQUE INDEX "VisitCharge_visitId_key" ON "VisitCharge"("visitId");

-- CreateIndex
CREATE INDEX "VisitCharge_patientId_idx" ON "VisitCharge"("patientId");

-- AddForeignKey
ALTER TABLE "VisitCharge" ADD CONSTRAINT "VisitCharge_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

