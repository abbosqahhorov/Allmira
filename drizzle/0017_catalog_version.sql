-- Katalogga ta'sir qiladigan narsa o'zgarsa, son bittaga oshadi. Sayt shu songa qarab tovarlarni qaytadan yuklash kerakligini biladi.
-- Ketma-ketlik (sequence) qulf qo'ymaydi: bir vaqtdagi buyurtmalar bir-birini kutmaydi.
CREATE SEQUENCE "catalog_version";--> statement-breakpoint
CREATE FUNCTION bump_catalog() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM nextval('public.catalog_version');
  RETURN NULL;
END $$;--> statement-breakpoint
DO $$
DECLARE name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['products', 'product_variants', 'variant_values', 'product_media', 'product_attributes', 'attributes', 'attribute_values',
    'category_attributes', 'categories', 'brands', 'collections', 'collection_products', 'stock', 'stores', 'reviews'] LOOP
    EXECUTE format('CREATE TRIGGER catalog_changed AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION public.bump_catalog()', name);
  END LOOP;
END $$;
