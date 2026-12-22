-- Equipamentos e serviços deixam de partilhar categorias, para os menus não se
-- misturarem. Cada categoria BOTH fica só de equipamentos, e ganha uma gémea
-- de serviços com o mesmo nome (slug "<slug>-servicos"); os serviços e as
-- subcategorias de serviços que estavam na original passam para a gémea.

DO $$
DECLARE
  shared RECORD;
  twin_id TEXT;
BEGIN
  FOR shared IN SELECT * FROM "Category" WHERE "kind" = 'BOTH' LOOP
    SELECT "id" INTO twin_id FROM "Category" WHERE "slug" = shared."slug" || '-servicos';

    IF twin_id IS NULL THEN
      twin_id := gen_random_uuid()::TEXT;
      INSERT INTO "Category" ("id", "name", "slug", "iconUrl", "isActive", "kind", "parentId", "createdAt", "updatedAt")
      VALUES (twin_id, shared."name", shared."slug" || '-servicos', shared."iconUrl", shared."isActive", 'SERVICE', NULL, NOW(), NOW());
    END IF;

    UPDATE "Service" SET "categoryId" = twin_id WHERE "categoryId" = shared."id";
    UPDATE "Category" SET "parentId" = twin_id WHERE "parentId" = shared."id" AND "kind" = 'SERVICE';
    UPDATE "Category" SET "kind" = 'EQUIPMENT', "updatedAt" = NOW() WHERE "id" = shared."id";
  END LOOP;
END $$;
