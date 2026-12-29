CREATE TABLE interactive_sessions (
  owner TEXT NOT NULL,
  project TEXT NOT NULL,
  agent TEXT NOT NULL,
  session TEXT NOT NULL,
  expires INTEGER NOT NULL,
  mission TEXT REFERENCES missions(id),
  data TEXT NOT NULL CHECK(json_valid(data)),
  PRIMARY KEY(owner,project,agent,session)
);
CREATE INDEX interactive_expiry ON interactive_sessions(expires);
