ALTER TABLE sources ADD COLUMN evidence TEXT CHECK(evidence IS NULL OR json_valid(evidence));
