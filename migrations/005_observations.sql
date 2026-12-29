CREATE TABLE observations (
  id TEXT PRIMARY KEY,
  mission TEXT NOT NULL REFERENCES missions(id),
  producer TEXT NOT NULL,
  event TEXT,
  data TEXT NOT NULL CHECK(json_valid(data)),
  UNIQUE(mission, producer, event)
);
