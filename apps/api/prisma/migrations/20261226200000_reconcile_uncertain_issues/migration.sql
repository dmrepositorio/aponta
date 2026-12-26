-- O ator só pode conciliar a tentativa no contexto original da entrega.
ALTER TABLE "TicketGithubIssueAttempt"
  ADD COLUMN "uncertainAt" TIMESTAMP(3),
  ADD COLUMN "serviceDeskId" TEXT,
  ADD COLUMN "organizationId" TEXT;

-- Duas reservas não podem reivindicar a mesma issue. Não afeta chamados avulsos.
CREATE UNIQUE INDEX "TicketGithubIssueAttempt_technical_issue_key"
  ON "TicketGithubIssueAttempt" ("repository", "number")
  WHERE "deliveryId" IS NOT NULL AND "number" IS NOT NULL;
