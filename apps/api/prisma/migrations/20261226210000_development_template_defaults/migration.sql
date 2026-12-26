-- Carga única para que uma remoção posterior em Tipos continue valendo.
UPDATE "DevelopmentType"
SET "templateRepository" = 'template-' || "prefix"
WHERE "active"
  AND "templateRepository" IS NULL
  AND "prefix" IN ('snk-addon', 'snk-java', 'snk-bd', 'snk-ireport', 'snk-integracao');
