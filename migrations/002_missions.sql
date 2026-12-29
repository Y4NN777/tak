CREATE TABLE missions (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  project TEXT NOT NULL,
  state TEXT NOT NULL CHECK(json_valid(state))
);
CREATE INDEX by_project ON missions(owner, project);

CREATE TABLE command_receipts (
  owner TEXT NOT NULL,
  request TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  mission TEXT NOT NULL REFERENCES missions(id),
  result TEXT NOT NULL CHECK(json_valid(result)),
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(owner, request)
);
