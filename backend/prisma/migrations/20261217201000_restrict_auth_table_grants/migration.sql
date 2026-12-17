-- RLS does not govern privileges such as TRUNCATE. Browser roles get no table grants.
REVOKE ALL PRIVILEGES ON TABLE "User", "Session" FROM PUBLIC;

DO $$
DECLARE
    browser_role TEXT;
BEGIN
    FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
            EXECUTE format(
                'REVOKE ALL PRIVILEGES ON TABLE public."User", public."Session" FROM %I',
                browser_role
            );
        END IF;
    END LOOP;
END $$;
