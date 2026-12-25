ALTER TABLE "TicketTechnicalDelivery"
  ADD COLUMN "githubOwner" VARCHAR(39),
  ADD COLUMN "githubRepository" VARCHAR(100),
  ADD COLUMN "githubProjectNumber" INTEGER,
  ADD COLUMN "githubProjectTitle" TEXT,
  ADD CONSTRAINT "TicketTechnicalDelivery_complete_destination" CHECK (
    num_nonnulls("githubOwner","githubRepository","githubProjectNumber","githubProjectTitle") IN (0,4)
    AND ("githubProjectNumber" IS NULL OR "githubProjectNumber" > 0)
  );
