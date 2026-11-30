-- Fotos de identidade carregadas e por submeter passam a ter registo. Até
-- aqui a base só sabia de uma foto quando ela entrava numa submissão, por
-- isso as que ficavam pelo caminho não tinham como ser apagadas. Com o
-- registo, o job de limpeza sabe o que apagar, e fica em auditoria.
--
-- A pausa e a reabertura de um serviço passam a ficar em auditoria, como as
-- de um equipamento.
-- Só acrescenta: não apaga nem altera dados existentes.

ALTER TYPE "AuditAction" ADD VALUE 'USER_KYC_UPLOAD_PURGED';

ALTER TYPE "AuditAction" ADD VALUE 'SERVICE_AVAILABILITY_TOGGLED';

CREATE TABLE "IdentityDocumentUpload" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdentityDocumentUpload_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "IdentityDocumentUpload_userId_idx" ON "IdentityDocumentUpload"("userId");

CREATE INDEX "IdentityDocumentUpload_createdAt_idx" ON "IdentityDocumentUpload"("createdAt");

ALTER TABLE "IdentityDocumentUpload" ADD CONSTRAINT "IdentityDocumentUpload_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
