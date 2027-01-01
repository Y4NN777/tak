CREATE TABLE request_events (
  id TEXT PRIMARY KEY,
  request TEXT NOT NULL REFERENCES tracked_requests(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  origin TEXT NOT NULL,
  recorded INTEGER NOT NULL,
  previous_path TEXT NOT NULL,
  related TEXT REFERENCES tracked_requests(id) ON DELETE SET NULL,
  parent TEXT,
  resume_at TEXT,
  link_revision INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(json_valid(state))
);
CREATE INDEX events_by_request ON request_events(request);
