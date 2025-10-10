-- AlterTable
ALTER TABLE "jules_sessions" ADD COLUMN     "lastPolledAt" TIMESTAMP(3),
ADD COLUMN     "pollErrorCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pollingActive" BOOLEAN NOT NULL DEFAULT false;
