-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'USER_DELETED';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deletedAt" TIMESTAMP(3);

