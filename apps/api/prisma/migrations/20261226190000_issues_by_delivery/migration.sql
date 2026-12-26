-- Os vínculos antigos permanecem avulsos. O histórico de tentativas sobrevive à remoção da entrega.
ALTER TABLE "TicketGithubLink" ADD COLUMN "deliveryId" TEXT,
  ADD CONSTRAINT "TicketGithubLink_deliveryId_fkey" FOREIGN KEY ("deliveryId")
  REFERENCES "TicketTechnicalDelivery"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
CREATE INDEX "TicketGithubLink_deliveryId_idx" ON "TicketGithubLink"("deliveryId");

ALTER TABLE "TicketGithubIssueAttempt" ADD COLUMN "deliveryId" TEXT,
  ADD COLUMN "linkedAt" TIMESTAMP(3);
CREATE INDEX "TicketGithubIssueAttempt_deliveryId_idx" ON "TicketGithubIssueAttempt"("deliveryId");
