CREATE TABLE "auth_invitation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"delete_reason" text,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"token_hash" text NOT NULL,
	"profile_id" uuid NOT NULL,
	"created_by_subject_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "profile" DROP CONSTRAINT "profile_singleton_true";--> statement-breakpoint
DROP INDEX "profile_singleton_unique";--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "storage_schema" text DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE "auth_invitation" ADD CONSTRAINT "auth_invitation_profile_id_profile_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profile"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "auth_invitation_token_hash_unique" ON "auth_invitation" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "auth_invitation_email_idx" ON "auth_invitation" USING btree ("email");--> statement-breakpoint
CREATE INDEX "auth_invitation_profile_idx" ON "auth_invitation" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_storage_schema_unique" ON "profile" USING btree ("storage_schema");--> statement-breakpoint

-- Keep invitation secrets inaccessible over the client-direct PostgREST path.
ALTER TABLE auth_invitation ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_invitation FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON auth_invitation FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON auth_invitation FROM authenticated;
  END IF;
END;
$$;
