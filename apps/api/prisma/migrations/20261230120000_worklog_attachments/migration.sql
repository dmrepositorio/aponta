-- Issue 732: anexos do formulário do apontamento (e da resposta gerada por ele).
ALTER TABLE "TicketAttachment" ADD COLUMN "worklogId" TEXT;
ALTER TABLE "TicketAttachment" ADD COLUMN "commentId" TEXT;

CREATE INDEX "TicketAttachment_worklogId_idx" ON "TicketAttachment"("worklogId");
CREATE INDEX "TicketAttachment_commentId_idx" ON "TicketAttachment"("commentId");

ALTER TABLE "TicketAttachment" ADD CONSTRAINT "TicketAttachment_worklogId_fkey" FOREIGN KEY ("worklogId") REFERENCES "Worklog"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TicketAttachment" ADD CONSTRAINT "TicketAttachment_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "Comment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
