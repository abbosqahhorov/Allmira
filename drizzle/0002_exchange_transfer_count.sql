ALTER TABLE "order_items" DROP CONSTRAINT "order_items_variant_uq";--> statement-breakpoint
ALTER TABLE "exchanges" ALTER COLUMN "store_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "stock_count_items" ALTER COLUMN "counted" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "stock_count_items" ALTER COLUMN "counted" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "exchange_items" ADD COLUMN "returned_cost" bigint;--> statement-breakpoint
ALTER TABLE "exchanges" ADD COLUMN "by_courier" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "exchanges" ADD COLUMN "note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "exchange_id" integer;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_exchange_id_exchanges_id_fk" FOREIGN KEY ("exchange_id") REFERENCES "public"."exchanges"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "order_items_variant_uq" ON "order_items" USING btree ("order_id","variant_id") WHERE "order_items"."exchange_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_counts_open_uq" ON "stock_counts" USING btree ("store_id") WHERE "stock_counts"."status" in ('counting', 'submitted');--> statement-breakpoint
ALTER TABLE "exchange_items" DROP COLUMN "new_cost_total";