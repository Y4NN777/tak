CREATE TABLE evidence (
  id TEXT PRIMARY KEY,
  mission TEXT NOT NULL REFERENCES missions(id),
  data TEXT NOT NULL CHECK(json_valid(data))
);
CREATE INDEX mission_evidence ON evidence(mission);
