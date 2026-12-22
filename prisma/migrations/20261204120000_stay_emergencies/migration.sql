-- CreateEnum
CREATE TYPE "StayEmergencyKind" AS ENUM ('ACCESS', 'WATER', 'POWER', 'SECURITY', 'DAMAGE', 'HEALTH', 'OTHER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'STAY_EMERGENCY_REPORTED';
ALTER TYPE "AuditAction" ADD VALUE 'STAY_EMERGENCY_RESOLVED';

-- CreateTable
CREATE TABLE "StayEmergency" (
    "id" TEXT NOT NULL,
    "stayId" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "kind" "StayEmergencyKind" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,

    CONSTRAINT "StayEmergency_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StayEmergency_stayId_idx" ON "StayEmergency"("stayId");

-- CreateIndex
CREATE INDEX "StayEmergency_resolvedAt_idx" ON "StayEmergency"("resolvedAt");

-- AddForeignKey
ALTER TABLE "StayEmergency" ADD CONSTRAINT "StayEmergency_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "Stay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StayEmergency" ADD CONSTRAINT "StayEmergency_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StayEmergency" ADD CONSTRAINT "StayEmergency_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

