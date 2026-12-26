-- A reserva é confirmada antes do POST externo. Uma tentativa sem resposta
-- permanece registrada para que uma queda de processo não duplique a issue.
CREATE TABLE "TicketGithubIssueAttempt" (
    "requestId" UUID NOT NULL PRIMARY KEY,
    "actorId" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "repository" VARCHAR(140) NOT NULL,
    "contentHash" TEXT NOT NULL,
    "number" INTEGER,
    "rejected" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ("number" IS NULL OR ("number" > 0 AND NOT "rejected"))
);

CREATE INDEX "TicketGithubIssueAttempt_ticketId_idx" ON "TicketGithubIssueAttempt" ("ticketId");
