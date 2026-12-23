-- Trigger funksiyalari jadvalni faqat shu sxemadan qidiradi
ALTER FUNCTION log_price_change() SET search_path = public, pg_temp;--> statement-breakpoint
ALTER FUNCTION forbid_history_change() SET search_path = public, pg_temp;
