CREATE TABLE context_revisions (
  id TEXT PRIMARY KEY,
  mission TEXT NOT NULL REFERENCES missions(id),
  prepared TEXT CHECK(prepared IS NULL OR json_valid(prepared)),
  fingerprint TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX mission_context ON context_revisions(mission);
CREATE TABLE context_items (
  context TEXT NOT NULL REFERENCES context_revisions(id),
  source TEXT NOT NULL REFERENCES sources(id),
  PRIMARY KEY(context, source)
);
CREATE INDEX source_context ON context_items(source);
CREATE TRIGGER redact_source_context AFTER UPDATE OF content ON sources
WHEN NEW.content IS NULL BEGIN
  UPDATE context_revisions SET prepared=NULL
    WHERE id IN (SELECT context FROM context_items WHERE source=OLD.id);
END;
CREATE TRIGGER redact_decision_context BEFORE DELETE ON decisions BEGIN
  UPDATE context_revisions SET prepared=NULL
    WHERE id IN (SELECT context FROM context_items WHERE source=OLD.source);
END;

CREATE TABLE context_delivery (
  context TEXT PRIMARY KEY REFERENCES context_revisions(id),
  status TEXT NOT NULL CHECK(status IN ('unknown', 'delivered')),
  acknowledged_digest TEXT,
  started TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  acknowledged TEXT
);
