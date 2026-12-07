ALTER TABLE "store_settings" ALTER COLUMN "logo_subtext" SET DEFAULT 'PERFUMES';--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD COLUMN "code_hash" text;--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;