-- Desconto de boas-vindas guardado em cada reserva e no pagamento. As linhas
-- que já existem ficam com 0.
-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;
-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;
-- AlterTable
ALTER TABLE "ServiceBooking" ADD COLUMN     "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;
-- AlterTable
ALTER TABLE "Stay" ADD COLUMN     "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;
