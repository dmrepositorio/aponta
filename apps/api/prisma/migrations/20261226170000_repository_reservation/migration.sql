CREATE TYPE "RepositoryReservationState" AS ENUM ('pending', 'created', 'linked');

CREATE TABLE "RepositoryReservation" (
    "id" TEXT PRIMARY KEY,
    "owner" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "confirmationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "deliveryId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "serviceDeskId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "installationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remoteId" TEXT,
    "state" "RepositoryReservationState" NOT NULL DEFAULT 'pending',
    CONSTRAINT "RepositoryReservation_normalized" CHECK (
        "owner" ~ '^[a-z0-9-]+$' AND "name" ~ '^[a-z0-9-]+$'
    ),
    CONSTRAINT "RepositoryReservation_remote_identity" CHECK (
        ("state" = 'pending' AND "remoteId" IS NULL) OR
        ("state" IN ('created', 'linked') AND "remoteId" IS NOT NULL AND length(trim("remoteId")) > 0)
    )
);

CREATE UNIQUE INDEX "RepositoryReservation_owner_name_key" ON "RepositoryReservation"("owner", "name");
CREATE UNIQUE INDEX "RepositoryReservation_confirmationId_key" ON "RepositoryReservation"("confirmationId");
