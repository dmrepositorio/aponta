CREATE TYPE "TicketGithubLinkKind" AS ENUM ('ISSUE', 'PULL_REQUEST');

CREATE TABLE "TicketGithubLink" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "repository" VARCHAR(140) NOT NULL,
  "kind" "TicketGithubLinkKind" NOT NULL,
  "number" INTEGER NOT NULL CHECK ("number" > 0)
);

-- Issues e PRs compartilham a mesma sequência numérica no GitHub.
CREATE UNIQUE INDEX "TicketGithubLink_ticketId_repository_number_key"
  ON "TicketGithubLink" ("ticketId", "repository", "number");
