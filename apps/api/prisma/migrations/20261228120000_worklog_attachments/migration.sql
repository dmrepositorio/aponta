-- #732: anexos do apontamento e a resposta pública criada junto com ele. Só acrescenta colunas nulas.
ALTER TABLE "TicketAttachment" ADD COLUMN "worklogId" TEXT;
ALTER TABLE "Worklog" ADD COLUMN "replyCommentId" TEXT;

CREATE INDEX "TicketAttachment_worklogId_idx" ON "TicketAttachment"("worklogId");
CREATE UNIQUE INDEX "Worklog_replyCommentId_key" ON "Worklog"("replyCommentId");

ALTER TABLE "TicketAttachment" ADD CONSTRAINT "TicketAttachment_worklogId_fkey" FOREIGN KEY ("worklogId") REFERENCES "Worklog"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Worklog" ADD CONSTRAINT "Worklog_replyCommentId_fkey" FOREIGN KEY ("replyCommentId") REFERENCES "Comment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
