-- Express/Prisma owns auth data access. No direct browser/Data API policies exist.
-- The trusted backend role must be the table owner or have BYPASSRLS.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Session" ENABLE ROW LEVEL SECURITY;
