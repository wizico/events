-- 1. Add tsvector column
ALTER TABLE "events" ADD COLUMN "search_vector" tsvector;

-- 2. Trigger function: multi-language weighted tsvector
--    russian config for RU text (stem support), simple for KZ/EN (universal tokenizer)
CREATE OR REPLACE FUNCTION events_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('russian', coalesce(NEW.title, '')), 'A') ||
    setweight(to_tsvector('simple',  coalesce(NEW.title_kz, '')), 'A') ||
    setweight(to_tsvector('simple',  coalesce(NEW.title_en, '')), 'A') ||
    setweight(to_tsvector('russian', coalesce(NEW.description, '')), 'B') ||
    setweight(to_tsvector('simple',  coalesce(NEW.description_kz, '')), 'B') ||
    setweight(to_tsvector('simple',  coalesce(NEW.description_en, '')), 'B') ||
    setweight(to_tsvector('simple',  coalesce(NEW.venue, '')), 'C') ||
    setweight(to_tsvector('simple',  coalesce(NEW.city, '')), 'C') ||
    setweight(to_tsvector('simple',  coalesce(NEW.category, '')), 'D');
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

-- 3. Trigger (BEFORE INSERT OR UPDATE — fires on every row mutation)
CREATE TRIGGER trg_events_search_vector
  BEFORE INSERT OR UPDATE ON "events"
  FOR EACH ROW EXECUTE FUNCTION events_search_vector_update();

-- 4. GIN index for fast full-text search
CREATE INDEX "idx_events_search" ON "events" USING GIN ("search_vector");

-- 5. Backfill existing rows — triggers recalculation via the BEFORE UPDATE trigger
UPDATE "events" SET title = title;
