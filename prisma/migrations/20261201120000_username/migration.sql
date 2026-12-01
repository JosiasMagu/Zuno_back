-- Nome de utilizador para entrar na conta: único e em minúsculas.
--
-- As contas que já existem recebem um a partir do nome ("João Macamo" →
-- joao.macamo), as mais antigas primeiro; quando esse já está tomado, leva um
-- número no fim (joao.macamo2). Cumpre as regras de src/modules/auth/username.ts:
-- 3 a 20 caracteres, a–z, 0–9 e ".", a começar por uma letra.

ALTER TABLE "User" ADD COLUMN "username" TEXT;

DO $$
DECLARE
  account RECORD;
  words TEXT;
  first_word TEXT;
  last_word TEXT;
  base TEXT;
  candidate TEXT;
  n INT;
  reserved TEXT[] := ARRAY[
    'admin', 'administrador', 'zuno', 'suporte', 'support', 'ajuda', 'help',
    'root', 'sistema', 'system', 'api', 'me', 'null', 'undefined', 'moderador',
    'mpesa'
  ];
BEGIN
  FOR account IN
    SELECT "id", "name" FROM "User" WHERE "username" IS NULL ORDER BY "createdAt", "id"
  LOOP
    words := lower(translate(
      account."name",
      'ÁÀÂÃÄÅáàâãäåÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
      'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'
    ));
    words := btrim(regexp_replace(words, '[^a-z0-9]+', ' ', 'g'));
    first_word := split_part(words, ' ', 1);
    last_word := CASE WHEN position(' ' IN words) > 0 THEN regexp_replace(words, '^.* ', '') ELSE '' END;

    base := CASE WHEN last_word <> '' THEN first_word || '.' || last_word ELSE first_word END;
    base := regexp_replace(base, '^[^a-z]+', '');
    base := regexp_replace(left(base, 20), '[.]+$', '');
    IF length(base) < 3 OR base = ANY(reserved) THEN
      base := 'utilizador';
    END IF;

    candidate := base;
    n := 1;
    WHILE EXISTS (SELECT 1 FROM "User" WHERE "username" = candidate) LOOP
      n := n + 1;
      candidate := regexp_replace(left(base, 20 - length(n::TEXT)), '[.]+$', '') || n::TEXT;
    END LOOP;

    UPDATE "User" SET "username" = candidate WHERE "id" = account."id";
  END LOOP;
END $$;

ALTER TABLE "User" ALTER COLUMN "username" SET NOT NULL;

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
