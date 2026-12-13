CREATE TABLE "content_releases" (
	"version" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "content_releases_version_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"min_app_version" text NOT NULL,
	"digest" text NOT NULL,
	"body" jsonb NOT NULL,
	"notes" text,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL
);
