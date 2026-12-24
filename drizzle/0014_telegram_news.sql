ALTER TABLE "customers" ADD COLUMN "telegram_lang" text DEFAULT 'uz' NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "telegram_muted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_challenges" ADD COLUMN "kind" text DEFAULT 'code' NOT NULL;