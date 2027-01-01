CREATE TABLE muted_advice (
  id TEXT PRIMARY KEY
);
CREATE TABLE active_intervals (
  mission TEXT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  cohort TEXT NOT NULL CHECK(cohort IN ('native','tak','demo')),
  start_ms INTEGER NOT NULL,
  end_ms INTEGER NOT NULL CHECK(end_ms > start_ms),
  coverage TEXT NOT NULL CHECK(coverage IN ('partial','complete')),
  PRIMARY KEY(mission, revision, cohort, start_ms, end_ms)
);
