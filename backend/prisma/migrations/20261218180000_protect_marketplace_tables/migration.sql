-- Supabase exposes every public table through its REST API. All application data is
-- reached only through the Express backend, so browser roles get no access to any table.
DO $$ DECLARE t RECORD; browser_role TEXT; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', t.tablename);
    FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', t.tablename, browser_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
