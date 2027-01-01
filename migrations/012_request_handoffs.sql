CREATE TABLE request_handoffs (
  request TEXT PRIMARY KEY REFERENCES tracked_requests(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL REFERENCES missions(id),
  revision INTEGER NOT NULL,
  policy TEXT,
  receipt TEXT NOT NULL UNIQUE
);
CREATE INDEX handoff_recipients ON request_handoffs(recipient);
CREATE TRIGGER withdraw_on_relink AFTER INSERT ON request_links
BEGIN DELETE FROM request_handoffs WHERE request=NEW.request; END;
