-- CreateTable
CREATE TABLE "SubmissionKey" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "resultPath" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubmissionKey_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubmissionKey_createdAt_idx" ON "SubmissionKey"("createdAt");

