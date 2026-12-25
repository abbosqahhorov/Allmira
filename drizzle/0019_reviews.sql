ALTER TABLE "reviews" ADD COLUMN "quality" integer;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "comfort" integer;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "like_photo" integer;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "recommend" boolean;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "photos" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "height" integer;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "weight" integer;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "child_age" integer;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "helpful" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_marks" CHECK ("reviews"."quality" between 1 and 5 and "reviews"."comfort" between 1 and 5 and "reviews"."like_photo" between 1 and 5);