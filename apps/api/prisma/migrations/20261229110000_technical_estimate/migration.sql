CREATE TABLE "TechnicalEstimate" (
    "ticketId" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL CHECK ("minutes" BETWEEN 1 AND 525600),
    "startedAt" TIMESTAMP(3),
    "originalDeadline" TIMESTAMP(3),
    CONSTRAINT "TechnicalEstimate_pkey" PRIMARY KEY ("ticketId"),
    CONSTRAINT "TechnicalEstimate_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "TechnicalEstimateRevision" (
    "id" SERIAL NOT NULL,
    "ticketId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "minutes" INTEGER NOT NULL,
    "previousMinutes" INTEGER,
    "previousDeadline" TIMESTAMP(3),
    "resolveDeadline" TIMESTAMP(3),
    "reason" TEXT,
    CONSTRAINT "TechnicalEstimateRevision_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TechnicalEstimateRevision_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "TechnicalEstimate"("ticketId") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "TechnicalEstimateRevision_ticketId_id_idx" ON "TechnicalEstimateRevision"("ticketId", "id");
