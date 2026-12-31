CREATE TABLE "InboundMailReceipt" (
    "deliveryKey" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InboundMailReceipt_pkey" PRIMARY KEY ("deliveryKey")
);
