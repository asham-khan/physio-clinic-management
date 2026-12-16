/*
  Warnings:

  - You are about to drop the column `treatmentPlan` on the `Patient` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Patient" DROP COLUMN "treatmentPlan",
ADD COLUMN     "suggestions" TEXT;
