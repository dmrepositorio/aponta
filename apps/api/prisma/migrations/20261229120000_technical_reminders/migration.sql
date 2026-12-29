ALTER TYPE "NotificationType" ADD VALUE 'WORKLOG_FIRST_MISSING';

-- Um corte por instalação evita disparos sobre a agenda histórica.
CREATE TABLE "TechnicalReminderPolicy" (
    "id" INTEGER NOT NULL PRIMARY KEY,
    "enabledFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "TechnicalReminderPolicy" ("id") VALUES (1);
