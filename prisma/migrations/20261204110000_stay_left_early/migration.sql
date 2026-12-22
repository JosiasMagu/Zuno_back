-- O hóspede pode sair antes do fim (sem devolução das noites pagas).
ALTER TABLE "Stay" ADD COLUMN "leftEarlyAt" TIMESTAMP(3);

ALTER TYPE "AuditAction" ADD VALUE 'STAY_LEFT_EARLY';
