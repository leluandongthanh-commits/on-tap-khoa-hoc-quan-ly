CREATE TABLE presence (
  id TEXT PRIMARY KEY NOT NULL,
  nickname TEXT,
  mode TEXT CHECK (mode IN ('practice', 'exam')),
  last_seen INTEGER NOT NULL,
  CHECK ((nickname IS NULL) = (mode IS NULL))
);
--> statement-breakpoint
CREATE INDEX presence_last_seen_idx ON presence (last_seen);
