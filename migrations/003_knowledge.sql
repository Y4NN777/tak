CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  mission TEXT NOT NULL REFERENCES missions(id),
  origin TEXT NOT NULL,
  content TEXT,
  restricted INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX mission_sources ON sources(mission);

CREATE TABLE decisions (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL REFERENCES sources(id),
  revision INTEGER NOT NULL,
  scope TEXT NOT NULL CHECK(scope IN ('mission','project','profile')),
  status TEXT NOT NULL CHECK(status IN ('candidate','confirmed','revoked','rejected')),
  rule TEXT NOT NULL CHECK(json_valid(rule)),
  supersedes TEXT REFERENCES decisions(id),
  actor TEXT NOT NULL,
  recorded TEXT NOT NULL,
  effective TEXT,
  revoked TEXT
);
CREATE INDEX by_source ON decisions(source);
CREATE INDEX by_scope ON decisions(scope,status);
