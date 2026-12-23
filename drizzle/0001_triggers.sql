-- Narx qayerdan o'zgartirilsa ham (boshqaruv, Excel, EasyPOS) tarixga tushadi.
-- Kim o'zgartirgani: tranzaksiyada set_config('app.staff_id', ..., true).
CREATE FUNCTION log_price_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO price_history
    (variant_id, old_price, new_price, old_sale_price, new_sale_price, sale_from, sale_until, staff_id)
  VALUES (
    NEW.id,
    CASE WHEN TG_OP = 'UPDATE' THEN OLD.price END,
    NEW.price,
    CASE WHEN TG_OP = 'UPDATE' THEN OLD.sale_price END,
    NEW.sale_price,
    NEW.sale_from,
    NEW.sale_until,
    NULLIF(current_setting('app.staff_id', true), '')::integer
  );
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER product_variants_price_insert AFTER INSERT ON product_variants
  FOR EACH ROW EXECUTE FUNCTION log_price_change();
--> statement-breakpoint
CREATE TRIGGER product_variants_price_update AFTER UPDATE ON product_variants
  FOR EACH ROW WHEN (
    (OLD.price, OLD.sale_price, OLD.sale_from, OLD.sale_until)
    IS DISTINCT FROM (NEW.price, NEW.sale_price, NEW.sale_from, NEW.sale_until)
  ) EXECUTE FUNCTION log_price_change();
--> statement-breakpoint
-- Tarix yozuvlari o'zgartirilmaydi va o'chirilmaydi.
CREATE FUNCTION forbid_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% yozuvlarini o''zgartirib bo''lmaydi', TG_TABLE_NAME;
END $$;
--> statement-breakpoint
CREATE TRIGGER price_history_append_only BEFORE UPDATE OR DELETE ON price_history
  FOR EACH ROW EXECUTE FUNCTION forbid_history_change();
--> statement-breakpoint
CREATE TRIGGER stock_movements_append_only BEFORE UPDATE OR DELETE ON stock_movements
  FOR EACH ROW EXECUTE FUNCTION forbid_history_change();
--> statement-breakpoint
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION forbid_history_change();
