ALTER TABLE "PortfolioItem" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'Other';
ALTER TABLE "PortfolioItem" ADD COLUMN "summary" TEXT NOT NULL DEFAULT '';
ALTER TABLE "PortfolioItem" ADD COLUMN "monthLabel" TEXT;
ALTER TABLE "PortfolioItem" ADD COLUMN "tools" TEXT[] DEFAULT ARRAY[]::TEXT[];
