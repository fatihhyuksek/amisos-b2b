CREATE TABLE "integrations" (
	"key" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"secret" text,
	"last_run" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);
--> statement-breakpoint
ALTER TABLE "integrations" ADD CONSTRAINT "integrations_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- K-90: BizimHesap ayarları site_settings'ten taşınır.
INSERT INTO "integrations" ("key", "config", "last_run")
SELECT 'bizimhesap',
  coalesce((SELECT "value" FROM "site_settings" WHERE "key" = 'bizimhesap'), '{}'::jsonb),
  (SELECT "value" FROM "site_settings" WHERE "key" = 'bizimhesap_run')
WHERE EXISTS (SELECT 1 FROM "site_settings" WHERE "key" IN ('bizimhesap', 'bizimhesap_run'));
--> statement-breakpoint
DELETE FROM "site_settings" WHERE "key" IN ('bizimhesap', 'bizimhesap_run');
