CREATE TABLE "RepositoryPreview" (
    "id" TEXT PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "deliveryId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "serviceDeskId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "installationId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "RepositoryPreview_expiresAt_idx" ON "RepositoryPreview"("expiresAt");
