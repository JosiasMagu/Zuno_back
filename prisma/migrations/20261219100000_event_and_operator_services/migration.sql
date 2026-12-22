-- Duas categorias de serviços que faltavam: Eventos (já existia só para
-- equipamentos) e Operadores de máquinas, sugerida a quem aluga uma máquina
-- sem operador. Se o slug já existir, não mexe em nada.

INSERT INTO "Category" ("id", "name", "slug", "isActive", "kind", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid()::TEXT, 'Eventos', 'eventos-servicos', true, 'SERVICE', NOW(), NOW()),
  (gen_random_uuid()::TEXT, 'Operadores de máquinas', 'operadores-maquinas', true, 'SERVICE', NOW(), NOW())
ON CONFLICT ("slug") DO NOTHING;
