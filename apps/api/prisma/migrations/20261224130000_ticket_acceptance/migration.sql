CREATE TYPE "TicketAcceptanceMode" AS ENUM ('REMOTE', 'IN_PERSON');
CREATE TYPE "TicketAcceptanceStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED');

CREATE TABLE "TicketAcceptance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "requesterId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "mode" "TicketAcceptanceMode" NOT NULL,
    "status" "TicketAcceptanceStatus" NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "summary" VARCHAR(2000) NOT NULL,
    "signerName" TEXT,
    "strokes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    "confirmedById" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" TEXT
);

CREATE INDEX "TicketAcceptance_ticketId_idx" ON "TicketAcceptance" ("ticketId");
-- Cancelar libera outro pedido sem apagar a versão apresentada anteriormente.
CREATE UNIQUE INDEX "TicketAcceptance_active_ticket" ON "TicketAcceptance" ("ticketId")
    WHERE "status" <> 'CANCELLED';
