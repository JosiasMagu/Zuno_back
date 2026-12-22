-- Um pagamento liga a exactamente um de: aluguer, serviço, estadia ou visita.
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_target_xor";
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_target_xor"
  CHECK (num_nonnulls("bookingId", "serviceBookingId", "stayId", "visitId") = 1);
