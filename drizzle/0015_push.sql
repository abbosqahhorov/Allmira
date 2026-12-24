CREATE TABLE "push_orders" (
	"sub_id" integer NOT NULL,
	"order_id" integer NOT NULL,
	CONSTRAINT "push_orders_sub_id_order_id_pk" PRIMARY KEY("sub_id","order_id")
);
--> statement-breakpoint
ALTER TABLE "push_orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "push_subs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "push_subs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"lang" text DEFAULT 'uz' NOT NULL,
	"staff_session" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subs_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
ALTER TABLE "push_subs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "push_orders" ADD CONSTRAINT "push_orders_sub_id_push_subs_id_fk" FOREIGN KEY ("sub_id") REFERENCES "public"."push_subs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_orders" ADD CONSTRAINT "push_orders_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subs" ADD CONSTRAINT "push_subs_staff_session_staff_sessions_token_hash_fk" FOREIGN KEY ("staff_session") REFERENCES "public"."staff_sessions"("token_hash") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "push_orders_order_idx" ON "push_orders" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "push_subs_session_idx" ON "push_subs" USING btree ("staff_session");