CREATE TABLE request_links (
  request TEXT NOT NULL REFERENCES tracked_requests(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  mission TEXT REFERENCES missions(id),
  intent INTEGER,
  recorded INTEGER NOT NULL,
  PRIMARY KEY(request,revision)
);
CREATE TABLE request_offers (
  request TEXT PRIMARY KEY REFERENCES tracked_requests(id) ON DELETE CASCADE,
  entry TEXT NOT NULL REFERENCES memory_entries(id) ON DELETE CASCADE
);
CREATE TRIGGER erase_offers AFTER UPDATE OF content ON memory_entries
WHEN NEW.content IS NULL BEGIN
  DELETE FROM request_offers WHERE entry=NEW.id;
END;
