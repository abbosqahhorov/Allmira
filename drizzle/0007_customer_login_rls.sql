-- Jadvallar faqat ilovaning o'zidan ochiladi, Supabase API orqali emas
ALTER TABLE "customer_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "customer_logins" ENABLE ROW LEVEL SECURITY;
