-- Os payouts respondem pelo ledger.
--
-- A base já prendia o ledger ao saldo do pagamento, mas não prendia um payout
-- ao ledger: uma linha posta em "Payout" era uma ordem de transferência sem
-- registo nenhum do dinheiro a sair. Era a aplicação que juntava as duas
-- coisas, e a reconciliação só dava pela falta depois.
--
-- Passa a valer na base, por pagamento e por lado (cliente ou provider):
--   1. um payout nasce para o cliente ou para o provider desse pagamento,
--      conforme o tipo, e para mais ninguém;
--   2. os payouts de um lado nunca somam mais do que as saídas que o ledger
--      já regista para esse lado. O ledger escreve-se primeiro;
--   3. quando a transacção fecha, as saídas do ledger para um lado e os
--      payouts desse lado somam o mesmo: nenhuma saída fica sem payout.
-- A parte da plataforma (PLATFORM) e os estornos (REVERSAL) não saem da conta
-- para ninguém, por isso não pedem payout.
--
-- Só acrescenta: não muda nem apaga dados existentes, e não confere os que já
-- lá estão. Isso continua a ser trabalho da reconciliação.

-- ─── De que lado sai cada tipo de payout ────────────────────────────────────
--
-- Um tipo novo tem de entrar aqui: sem lado, a base recusa o payout.

CREATE FUNCTION zuno_payout_side(kind "PayoutKind") RETURNS "LedgerParty" AS $$
  SELECT CASE
    WHEN kind IN ('CLIENT_REFUND', 'DEPOSIT_RETURN') THEN 'CLIENT'::"LedgerParty"
    WHEN kind IN ('PROVIDER_PAYOUT', 'DEPOSIT_CLAIM') THEN 'PROVIDER'::"LedgerParty"
  END;
$$ LANGUAGE sql IMMUTABLE;

-- ─── Nenhum payout sem a saída no ledger ────────────────────────────────────

CREATE FUNCTION zuno_payout_backed_by_ledger() RETURNS trigger AS $$
DECLARE
  side "LedgerParty" := zuno_payout_side(NEW."kind");
  side_name TEXT;
  party_id TEXT;
  in_ledger NUMERIC;
  in_payouts NUMERIC;
BEGIN
  IF side IS NULL THEN
    RAISE EXCEPTION 'Payout: o tipo % não tem lado definido em zuno_payout_side', NEW."kind"
      USING ERRCODE = 'check_violation';
  END IF;

  side_name := CASE side WHEN 'CLIENT' THEN 'cliente' ELSE 'provider' END;

  -- Põe em fila os payouts e as saídas do mesmo pagamento, como no ledger.
  SELECT CASE side WHEN 'CLIENT' THEN "clientId" ELSE "ownerId" END
    INTO party_id
    FROM "Payment"
   WHERE "id" = NEW."paymentId"
     FOR NO KEY UPDATE;

  -- Sem pagamento, quem recusa é a chave estrangeira.
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF NEW."recipientId" IS DISTINCT FROM party_id THEN
    RAISE EXCEPTION 'Payout: um % do pagamento % só sai para o % desse pagamento',
      NEW."kind", NEW."paymentId", side_name
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT COALESCE(SUM("amount"), 0)
    INTO in_ledger
    FROM "LedgerEntry"
   WHERE "paymentId" = NEW."paymentId"
     AND "direction" = 'OUTFLOW'
     AND "party" = side;

  SELECT COALESCE(SUM("amount"), 0)
    INTO in_payouts
    FROM "Payout"
   WHERE "paymentId" = NEW."paymentId"
     AND zuno_payout_side("kind") = side;

  IF in_payouts + NEW."amount" > in_ledger THEN
    RAISE EXCEPTION 'Payout: % MZN para o % do pagamento % sem saída no ledger que os cubra (o ledger regista %, os payouts já somam %)',
      NEW."amount", side_name, NEW."paymentId", in_ledger, in_payouts
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Payout_backed_by_ledger"
  BEFORE INSERT ON "Payout"
  FOR EACH ROW EXECUTE FUNCTION zuno_payout_backed_by_ledger();

-- ─── Nenhuma saída para o cliente ou o provider sem o payout ────────────────
--
-- Confere-se no fecho da transacção, porque o payout nasce depois da linha
-- do ledger.

CREATE FUNCTION zuno_ledger_outflow_has_payouts() RETURNS trigger AS $$
DECLARE
  in_ledger NUMERIC;
  in_payouts NUMERIC;
BEGIN
  SELECT COALESCE(SUM("amount"), 0)
    INTO in_ledger
    FROM "LedgerEntry"
   WHERE "paymentId" = NEW."paymentId"
     AND "direction" = 'OUTFLOW'
     AND "party" = NEW."party";

  SELECT COALESCE(SUM("amount"), 0)
    INTO in_payouts
    FROM "Payout"
   WHERE "paymentId" = NEW."paymentId"
     AND zuno_payout_side("kind") = NEW."party";

  IF in_payouts <> in_ledger THEN
    RAISE EXCEPTION 'LedgerEntry: o pagamento % tem % MZN de saídas para o % e % MZN em payouts',
      NEW."paymentId", in_ledger,
      CASE NEW."party" WHEN 'CLIENT' THEN 'cliente' ELSE 'provider' END,
      in_payouts
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "LedgerEntry_outflow_has_payouts"
  AFTER INSERT ON "LedgerEntry"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  WHEN (NEW."direction" = 'OUTFLOW' AND NEW."party" IN ('CLIENT', 'PROVIDER'))
  EXECUTE FUNCTION zuno_ledger_outflow_has_payouts();
