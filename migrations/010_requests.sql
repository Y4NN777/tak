-- Content stays in the consented source. Erasure also removes dependent links.
CREATE TABLE tracked_requests (
  id TEXT PRIMARY KEY,
  entry TEXT NOT NULL REFERENCES memory_entries(id) ON DELETE CASCADE,
  begin_at INTEGER NOT NULL CHECK(begin_at>=0),
  end_at INTEGER NOT NULL CHECK(end_at>begin_at),
  created INTEGER NOT NULL,
  UNIQUE(entry,begin_at)
);
CREATE TRIGGER erase_requests AFTER UPDATE OF content ON memory_entries
WHEN NEW.content IS NULL BEGIN
  DELETE FROM tracked_requests WHERE entry=NEW.id;
END;
