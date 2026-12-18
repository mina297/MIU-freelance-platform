CREATE TABLE "PortfolioItem" (
  "id" UUID NOT NULL,
  "ownerId" UUID NOT NULL,
  "fileId" UUID,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PortfolioItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PortfolioItem_fileId_key" ON "PortfolioItem"("fileId");
CREATE INDEX "PortfolioItem_ownerId_createdAt_idx" ON "PortfolioItem"("ownerId", "createdAt");
ALTER TABLE "PortfolioItem" ADD CONSTRAINT "PortfolioItem_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PortfolioItem" ADD CONSTRAINT "PortfolioItem_fileId_fkey"
  FOREIGN KEY ("fileId") REFERENCES "PrivateFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- Browser roles never touch tables; all access goes through the Express backend.
ALTER TABLE "PortfolioItem" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "PortfolioItem" FROM PUBLIC;
DO $$ DECLARE browser_role TEXT; BEGIN
  FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
      EXECUTE format('REVOKE ALL ON public."PortfolioItem" FROM %I', browser_role);
    END IF;
  END LOOP;
END $$;
