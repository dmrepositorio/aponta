ALTER TABLE "Organization"
  ADD COLUMN "acronym" VARCHAR(32) CHECK ("acronym" ~ '^[a-z0-9]{1,32}$');
CREATE UNIQUE INDEX "Organization_acronym_key" ON "Organization" ("acronym");

CREATE TABLE "DevelopmentType" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" VARCHAR(80) NOT NULL,
  "prefix" VARCHAR(32) NOT NULL,
  "aliases" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "active" BOOLEAN NOT NULL DEFAULT true
);

CREATE UNIQUE INDEX "DevelopmentType_prefix_key" ON "DevelopmentType" ("prefix");
INSERT INTO "DevelopmentType" ("id","name","prefix","aliases") VALUES
  (gen_random_uuid()::text, 'Add-on', 'snk-addon', '{}'),
  (gen_random_uuid()::text, 'Java', 'snk-java', '{}'),
  (gen_random_uuid()::text, 'Banco de dados', 'snk-bd', '{}'),
  (gen_random_uuid()::text, 'iReport', 'snk-ireport', '{}'),
  (gen_random_uuid()::text, 'Integração', 'snk-integracao', '{"snk-integra"}');

CREATE TABLE "TicketTechnicalDelivery" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "typeId" TEXT NOT NULL REFERENCES "DevelopmentType"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "organizationId" TEXT NOT NULL,
  "typeName" VARCHAR(80) NOT NULL,
  "specialty" VARCHAR(32),
  "repositoryName" VARCHAR(100) NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "TicketTechnicalDelivery_ticketId_repositoryName_key"
  ON "TicketTechnicalDelivery" ("ticketId", "repositoryName");
