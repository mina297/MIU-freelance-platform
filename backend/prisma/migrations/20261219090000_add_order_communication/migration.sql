CREATE TABLE "OrderMessage" (
  "id" UUID NOT NULL, "orderId" UUID NOT NULL, "senderId" UUID NOT NULL,
  "sequence" INTEGER NOT NULL, "body" TEXT NOT NULL, "requestKey" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrderMessage_sequence_positive" CHECK ("sequence" > 0),
  CONSTRAINT "OrderMessage_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OrderMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "OrderMessage_orderId_sequence_key" ON "OrderMessage"("orderId", "sequence");
CREATE UNIQUE INDEX "OrderMessage_orderId_senderId_requestKey_key" ON "OrderMessage"("orderId", "senderId", "requestKey");
CREATE TABLE "OrderAttachment" (
  "id" UUID NOT NULL, "orderId" UUID NOT NULL, "ownerId" UUID NOT NULL,
  "fileId" UUID NOT NULL, "messageId" UUID, "requestKey" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderAttachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrderAttachment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OrderAttachment_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "PrivateFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OrderAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "OrderMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "OrderAttachment_fileId_key" ON "OrderAttachment"("fileId");
CREATE UNIQUE INDEX "OrderAttachment_orderId_ownerId_requestKey_key" ON "OrderAttachment"("orderId", "ownerId", "requestKey");
CREATE INDEX "OrderAttachment_orderId_messageId_idx" ON "OrderAttachment"("orderId", "messageId");
CREATE TABLE "OrderMessageRead" (
  "orderId" UUID NOT NULL, "userId" UUID NOT NULL,
  "lastReadSequence" INTEGER NOT NULL DEFAULT 0, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OrderMessageRead_pkey" PRIMARY KEY ("orderId", "userId"),
  CONSTRAINT "OrderMessageRead_sequence_nonnegative" CHECK ("lastReadSequence" >= 0),
  CONSTRAINT "OrderMessageRead_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "Notification" (
  "id" UUID NOT NULL, "userId" UUID NOT NULL, "kind" TEXT NOT NULL,
  "eventKey" TEXT NOT NULL, "orderId" UUID, "readAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Notification_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Notification_userId_eventKey_key" ON "Notification"("userId", "eventKey");
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification"("userId", "readAt", "createdAt");
DO $$ DECLARE table_name TEXT; browser_role TEXT; BEGIN
  FOREACH table_name IN ARRAY ARRAY['OrderMessage', 'OrderAttachment', 'OrderMessageRead', 'Notification'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', table_name);
    FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', table_name, browser_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
