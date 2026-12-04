CREATE TABLE IF NOT EXISTS "app"."agent_registrations" (
	"id" text PRIMARY KEY NOT NULL,
	"registration_type" text DEFAULT 'anonymous' NOT NULL,
	"agent_name" text,
	"scopes" text[] DEFAULT '{"mcp:read"}' NOT NULL,
	"assertion_hash" text NOT NULL,
	"assertion_expires_at" timestamp with time zone NOT NULL,
	"claim_token_hash" text,
	"claim_expires_at" timestamp with time zone,
	"claim_attempt_token_hash" text,
	"claim_user_code_hash" text,
	"claim_attempt_expires_at" timestamp with time zone,
	"claim_attempt_failures" integer DEFAULT 0 NOT NULL,
	"claim_target_email" text,
	"claimed_by_clerk_user_id" text,
	"claimed_at" timestamp with time zone,
	"claim_redeemed_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_registrations_assertion_hash_unique" UNIQUE("assertion_hash"),
	CONSTRAINT "agent_registrations_claim_token_hash_unique" UNIQUE("claim_token_hash"),
	CONSTRAINT "agent_registrations_claim_attempt_token_hash_unique" UNIQUE("claim_attempt_token_hash")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app"."agent_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"registration_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"token_prefix" text NOT NULL,
	"scopes" text[] DEFAULT '{"mcp:read"}' NOT NULL,
	"is_pre_claim" boolean DEFAULT true NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "app"."agent_tokens" ADD CONSTRAINT "agent_tokens_registration_id_agent_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "app"."agent_registrations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_registrations_claimed_user_idx" ON "app"."agent_registrations" USING btree ("claimed_by_clerk_user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_tokens_registration_idx" ON "app"."agent_tokens" USING btree ("registration_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_tokens_expires_idx" ON "app"."agent_tokens" USING btree ("expires_at");
