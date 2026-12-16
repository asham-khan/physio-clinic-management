/*
  Warnings:

  - You are about to drop the column `knownAllergies` on the `Patient` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Patient" DROP COLUMN "knownAllergies",
ADD COLUMN     "assessment" TEXT,
ADD COLUMN     "diagnosis" TEXT,
ADD COLUMN     "investigation" TEXT,
ADD COLUMN     "modalities" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "presentComplaint" TEXT,
ADD COLUMN     "treatmentPlan" TEXT;
