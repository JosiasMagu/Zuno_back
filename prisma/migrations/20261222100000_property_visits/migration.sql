-- CreateEnum
CREATE TYPE "VisitStatus" AS ENUM ('AWAITING_PAYMENT', 'REQUESTED', 'CONFIRMED', 'DECLINED', 'CANCELLED', 'EXPIRED', 'NO_SHOW_REPORTED', 'COMPLETED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'VISIT_REQUESTED';
ALTER TYPE "AuditAction" ADD VALUE 'VISIT_CONFIRMED';
ALTER TYPE "AuditAction" ADD VALUE 'VISIT_DECLINED';
ALTER TYPE "AuditAction" ADD VALUE 'VISIT_CANCELLED';
ALTER TYPE "AuditAction" ADD VALUE 'VISIT_EXPIRED';
ALTER TYPE "AuditAction" ADD VALUE 'VISIT_COMPLETED';
ALTER TYPE "AuditAction" ADD VALUE 'VISIT_NO_SHOW_REPORTED';
ALTER TYPE "AuditAction" ADD VALUE 'VISIT_NO_SHOW_RESOLVED';

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "visitId" TEXT;

-- CreateTable
CREATE TABLE "PropertyVisit" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "message" TEXT,
    "status" "VisitStatus" NOT NULL DEFAULT 'AWAITING_PAYMENT',
    "fee" DECIMAL(12,2) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "declineReason" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" TEXT,
    "cancellationReason" TEXT,
    "noShowReportedAt" TIMESTAMP(3),
    "noShowNote" TEXT,
    "resolvedById" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertyVisit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PropertyVisit_propertyId_clientId_status_idx" ON "PropertyVisit"("propertyId", "clientId", "status");

-- CreateIndex
CREATE INDEX "PropertyVisit_clientId_status_idx" ON "PropertyVisit"("clientId", "status");

-- CreateIndex
CREATE INDEX "PropertyVisit_ownerId_status_idx" ON "PropertyVisit"("ownerId", "status");

-- CreateIndex
CREATE INDEX "PropertyVisit_status_expiresAt_idx" ON "PropertyVisit"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "PropertyVisit_status_scheduledFor_idx" ON "PropertyVisit"("status", "scheduledFor");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_visitId_key" ON "Payment"("visitId");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "PropertyVisit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyVisit" ADD CONSTRAINT "PropertyVisit_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyVisit" ADD CONSTRAINT "PropertyVisit_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyVisit" ADD CONSTRAINT "PropertyVisit_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

