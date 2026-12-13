-- Row-level security (PRD 9): the database itself keeps each account's designs, photos, AI readings and
-- AI runs to that account. The API serves requests as the role framely_app, which can only see rows of
-- the account named by `app.user_id` (set per transaction). Jobs that work across accounts (cleanup,
-- photo processing) connect as the owner role, which row-level security does not apply to.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framely_app') THEN
    CREATE ROLE framely_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT pg_has_role(current_user, 'framely_app', 'MEMBER') THEN
    EXECUTE format('GRANT framely_app TO %I', current_user);
  END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO framely_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO framely_app;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO framely_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO framely_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO framely_app;
--> statement-breakpoint
CREATE FUNCTION framely_user_id() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
--> statement-breakpoint
ALTER TABLE designs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY designs_owner ON designs TO framely_app USING (owner_id = framely_user_id()) WITH CHECK (owner_id = framely_user_id());
--> statement-breakpoint
ALTER TABLE photos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY photos_owner ON photos TO framely_app USING (owner_id = framely_user_id()) WITH CHECK (owner_id = framely_user_id());
--> statement-breakpoint
ALTER TABLE photo_variants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY photo_variants_owner ON photo_variants TO framely_app
  USING (EXISTS (SELECT 1 FROM photos p WHERE p.id = photo_id)) WITH CHECK (EXISTS (SELECT 1 FROM photos p WHERE p.id = photo_id));
--> statement-breakpoint
ALTER TABLE photo_annotations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY photo_annotations_owner ON photo_annotations TO framely_app
  USING (EXISTS (SELECT 1 FROM photos p WHERE p.id = photo_id)) WITH CHECK (EXISTS (SELECT 1 FROM photos p WHERE p.id = photo_id));
--> statement-breakpoint
ALTER TABLE ai_runs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY ai_runs_owner ON ai_runs TO framely_app USING (user_id = framely_user_id()) WITH CHECK (user_id = framely_user_id());
