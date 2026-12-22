-- O nome da categoria em inglês, para a aplicação em inglês.
ALTER TABLE "Category" ADD COLUMN "nameEn" VARCHAR(120);

UPDATE "Category" SET "nameEn" = CASE "slug"
  WHEN 'construcao' THEN 'Construction'
  WHEN 'agricultura' THEN 'Agriculture'
  WHEN 'transporte' THEN 'Transport'
  WHEN 'eventos' THEN 'Events'
  WHEN 'limpeza' THEN 'Cleaning'
  WHEN 'jardinagem' THEN 'Gardening'
  WHEN 'construcao-servicos' THEN 'Construction'
  WHEN 'transporte-servicos' THEN 'Transport'
  WHEN 'limpeza-servicos' THEN 'Cleaning'
  WHEN 'jardinagem-servicos' THEN 'Gardening'
  WHEN 'electricidade' THEN 'Electrical'
  WHEN 'canalizacao' THEN 'Plumbing'
  WHEN 'eventos-servicos' THEN 'Events'
  WHEN 'operadores-maquinas' THEN 'Machine operators'
END
WHERE "slug" IN (
  'construcao', 'agricultura', 'transporte', 'eventos', 'limpeza', 'jardinagem',
  'construcao-servicos', 'transporte-servicos', 'limpeza-servicos',
  'jardinagem-servicos', 'electricidade', 'canalizacao', 'eventos-servicos',
  'operadores-maquinas'
);
