-- M3: Narrow trigger to only fire on text column changes.
-- This avoids unnecessary tsvector rebuilds on status/ticketsUsed/updatedAt updates.

DROP TRIGGER IF EXISTS trg_events_search_vector ON "events";

CREATE TRIGGER trg_events_search_vector
  BEFORE INSERT OR UPDATE OF title, title_kz, title_en, description, description_kz, description_en, venue, city, category
  ON "events"
  FOR EACH ROW EXECUTE FUNCTION events_search_vector_update();
