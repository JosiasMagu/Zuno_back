-- CreateEnum
CREATE TYPE "PropertyType" AS ENUM ('HOUSE', 'APARTMENT', 'ROOM', 'ANNEX');

-- CreateEnum
CREATE TYPE "PropertyRentalMode" AS ENUM ('SHORT_STAY', 'LONG_TERM', 'BOTH');

-- CreateEnum
CREATE TYPE "PropertyAmenity" AS ENUM ('WATER_TANK', 'GENERATOR', 'PARKING', 'WIFI', 'AIR_CONDITIONING', 'SECURITY', 'POOL', 'GARDEN', 'KITCHEN', 'TV', 'WASHING_MACHINE');

-- CreateEnum
CREATE TYPE "PropertyStatus" AS ENUM ('PENDING_REVIEW', 'ACTIVE', 'PAUSED', 'RENTED', 'REJECTED', 'DELETED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'PROPERTY_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE 'PROPERTY_REJECTED';
ALTER TYPE "AuditAction" ADD VALUE 'PROPERTY_REMOVED';
ALTER TYPE "AuditAction" ADD VALUE 'PROPERTY_AVAILABILITY_TOGGLED';
ALTER TYPE "AuditAction" ADD VALUE 'PROPERTY_SENT_TO_REVIEW';
ALTER TYPE "AuditAction" ADD VALUE 'STAY_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'STAY_CONFIRMED';
ALTER TYPE "AuditAction" ADD VALUE 'STAY_DECLINED';
ALTER TYPE "AuditAction" ADD VALUE 'STAY_CANCELLED';
ALTER TYPE "AuditAction" ADD VALUE 'STAY_EXPIRED';
ALTER TYPE "AuditAction" ADD VALUE 'STAY_CHECKOUT_CONFIRMED';

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "propertyId" TEXT;

-- AlterTable
ALTER TABLE "Dispute" ADD COLUMN     "stayId" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "stayId" TEXT;

-- AlterTable
ALTER TABLE "ProviderStrike" ADD COLUMN     "stayId" TEXT;

-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "stayId" TEXT;

-- CreateTable
CREATE TABLE "Property" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "type" "PropertyType" NOT NULL,
    "rentalMode" "PropertyRentalMode" NOT NULL,
    "bedrooms" INTEGER NOT NULL,
    "bathrooms" INTEGER NOT NULL,
    "areaM2" INTEGER,
    "furnished" BOOLEAN NOT NULL DEFAULT false,
    "maxGuests" INTEGER,
    "amenities" "PropertyAmenity"[] DEFAULT ARRAY[]::"PropertyAmenity"[],
    "city" TEXT NOT NULL,
    "neighbourhood" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "pricePerNight" DECIMAL(12,2),
    "cleaningFee" DECIMAL(12,2),
    "stayDeposit" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "minNights" INTEGER NOT NULL DEFAULT 1,
    "checkInTime" TEXT NOT NULL DEFAULT '14:00',
    "checkOutTime" TEXT NOT NULL DEFAULT '11:00',
    "monthlyRent" DECIMAL(12,2),
    "depositMonths" INTEGER NOT NULL DEFAULT 1,
    "advanceMonths" INTEGER,
    "minLeaseMonths" INTEGER NOT NULL DEFAULT 6,
    "utilitiesIncluded" BOOLEAN NOT NULL DEFAULT false,
    "availableFrom" TIMESTAMP(3),
    "status" "PropertyStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "statusBeforeReview" "PropertyStatus",
    "rejectionReason" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "totalRating" DECIMAL(3,2),
    "totalReviews" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Property_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyPhoto" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "publicId" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "order" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PropertyPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Stay" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "checkIn" TIMESTAMP(3) NOT NULL,
    "checkOut" TIMESTAMP(3) NOT NULL,
    "checkInAt" TIMESTAMP(3) NOT NULL,
    "checkOutAt" TIMESTAMP(3) NOT NULL,
    "nights" INTEGER NOT NULL,
    "guests" INTEGER NOT NULL,
    "rentalAmount" DECIMAL(12,2) NOT NULL,
    "cleaningFee" DECIMAL(12,2) NOT NULL,
    "depositAmount" DECIMAL(12,2) NOT NULL,
    "platformFee" DECIMAL(12,2) NOT NULL,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING',
    "clientNote" TEXT,
    "expiresAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "checkInConfirmedAt" TIMESTAMP(3),
    "checkOutConfirmedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Stay_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Property_ownerId_idx" ON "Property"("ownerId");

-- CreateIndex
CREATE INDEX "Property_status_createdAt_idx" ON "Property"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Property_status_rentalMode_idx" ON "Property"("status", "rentalMode");

-- CreateIndex
CREATE INDEX "Property_status_pricePerNight_idx" ON "Property"("status", "pricePerNight");

-- CreateIndex
CREATE INDEX "Property_status_monthlyRent_idx" ON "Property"("status", "monthlyRent");

-- CreateIndex
CREATE INDEX "Property_city_idx" ON "Property"("city");

-- CreateIndex
CREATE INDEX "PropertyPhoto_propertyId_idx" ON "PropertyPhoto"("propertyId");

-- CreateIndex
CREATE INDEX "Stay_propertyId_status_idx" ON "Stay"("propertyId", "status");

-- CreateIndex
CREATE INDEX "Stay_clientId_idx" ON "Stay"("clientId");

-- CreateIndex
CREATE INDEX "Stay_ownerId_idx" ON "Stay"("ownerId");

-- CreateIndex
CREATE INDEX "Stay_status_idx" ON "Stay"("status");

-- CreateIndex
CREATE INDEX "Stay_expiresAt_idx" ON "Stay"("expiresAt");

-- CreateIndex
CREATE INDEX "Stay_checkIn_checkOut_idx" ON "Stay"("checkIn", "checkOut");

-- CreateIndex
CREATE INDEX "Conversation_propertyId_idx" ON "Conversation"("propertyId");

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_clientId_ownerId_propertyId_key" ON "Conversation"("clientId", "ownerId", "propertyId") WHERE ("propertyId" IS NOT NULL);

-- CreateIndex
CREATE INDEX "Dispute_stayId_idx" ON "Dispute"("stayId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_stayId_key" ON "Payment"("stayId");

-- CreateIndex
CREATE INDEX "Review_stayId_idx" ON "Review"("stayId");

-- CreateIndex
CREATE UNIQUE INDEX "Review_stayId_authorId_key" ON "Review"("stayId", "authorId") WHERE ("stayId" IS NOT NULL);

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "Stay"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "Stay"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "Stay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyPhoto" ADD CONSTRAINT "PropertyPhoto_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─────────────────────────────────────────────────────────────────────────────
-- POLIMORFISMO: a estadia entra como terceiro alvo
-- (não modeláveis em Prisma DSL — manter neste ficheiro e não regenerar)
-- ─────────────────────────────────────────────────────────────────────────────

-- Payment, Dispute e Review ligam a exactamente um de booking, serviceBooking e stay.
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_target_xor";
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_target_xor"
  CHECK (num_nonnulls("bookingId", "serviceBookingId", "stayId") = 1);

ALTER TABLE "Dispute" DROP CONSTRAINT "Dispute_target_xor";
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_target_xor"
  CHECK (num_nonnulls("bookingId", "serviceBookingId", "stayId") = 1);

ALTER TABLE "Review" DROP CONSTRAINT "Review_target_xor";
ALTER TABLE "Review" ADD CONSTRAINT "Review_target_xor"
  CHECK (num_nonnulls("bookingId", "serviceBookingId", "stayId") = 1);

-- Conversation liga a exactamente um de equipment, service e property.
ALTER TABLE "Conversation" DROP CONSTRAINT "Conversation_target_xor";
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_target_xor"
  CHECK (num_nonnulls("equipmentId", "serviceId", "propertyId") = 1);

-- Uma estadia tem pelo menos uma noite, sai depois de entrar e não tem valores negativos.
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_dates_valid"
  CHECK ("checkOut" > "checkIn" AND "checkOutAt" > "checkInAt" AND "nights" > 0 AND "guests" > 0);
ALTER TABLE "Stay" ADD CONSTRAINT "Stay_amounts_valid"
  CHECK ("rentalAmount" > 0 AND "cleaningFee" >= 0 AND "depositAmount" >= 0
         AND "platformFee" >= 0 AND "totalAmount" > 0);
