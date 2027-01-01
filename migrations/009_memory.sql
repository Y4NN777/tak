CREATE TABLE memory_limits (
  owner TEXT NOT NULL, project TEXT NOT NULL, revision TEXT NOT NULL, denied TEXT NOT NULL,
  PRIMARY KEY(owner, project)
);
CREATE TABLE memory_grants (
  generation TEXT PRIMARY KEY, owner TEXT NOT NULL, project TEXT NOT NULL,
  agent TEXT NOT NULL, session TEXT NOT NULL, mode TEXT NOT NULL,
  fields TEXT NOT NULL, expires INTEGER NOT NULL, revision TEXT NOT NULL
);
CREATE INDEX memory_deadline ON memory_grants(expires);
CREATE INDEX memory_scope ON memory_grants(owner, project);
CREATE TABLE memory_entries (
  generation TEXT NOT NULL REFERENCES memory_grants(generation) ON DELETE CASCADE,
  id TEXT NOT NULL UNIQUE, received INTEGER NOT NULL, source TEXT NOT NULL,
  turn TEXT, field TEXT NOT NULL, coverage TEXT NOT NULL, content TEXT,
  UNIQUE(generation, source, turn, field)
);
