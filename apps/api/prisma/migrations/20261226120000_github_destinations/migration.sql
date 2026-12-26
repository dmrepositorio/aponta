ALTER TABLE "TicketTechnicalDelivery"
  ADD COLUMN "githubOwner" VARCHAR(39),
  ADD COLUMN "githubRepository" VARCHAR(100),
  ADD CONSTRAINT "TicketTechnicalDelivery_complete_destination" CHECK (
    ("githubOwner" IS NULL) = ("githubRepository" IS NULL)
  );
