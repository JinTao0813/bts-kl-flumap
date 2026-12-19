-- A frozen event still accepts withdrawals. Each change invalidates an old draft.
CREATE TABLE events (
  slug TEXT PRIMARY KEY,
  layout_version TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN
    ('draft','open','frozen','published','retracted','archived')),
  closes_at INTEGER NOT NULL,
  purge_at INTEGER NOT NULL CHECK(purge_at > closes_at),
  revision INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE sections (
  event TEXT NOT NULL REFERENCES events(slug),
  night TEXT NOT NULL,
  section TEXT NOT NULL,
  tier TEXT NOT NULL CHECK(tier IN ('floor','L1','L2','L3')),
  PRIMARY KEY(event, night, section)
);

-- Store a digest of the receipt. Never persist the bearer secret.
CREATE TABLE responses (
  event TEXT NOT NULL REFERENCES events(slug),
  receipt_hash TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  consent_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK(status IN ('eligible','held')),
  PRIMARY KEY(event, receipt_hash)
);

CREATE TABLE visits (
  event TEXT NOT NULL,
  receipt_hash TEXT NOT NULL,
  night TEXT NOT NULL,
  section TEXT NOT NULL,
  PRIMARY KEY(event, receipt_hash, night),
  FOREIGN KEY(event, receipt_hash) REFERENCES responses(event, receipt_hash)
    ON DELETE CASCADE,
  FOREIGN KEY(event, night, section) REFERENCES sections(event, night, section)
);

-- Only confirmed, in-window positive self-reports enter this table.
CREATE TABLE results (
  event TEXT NOT NULL,
  receipt_hash TEXT NOT NULL,
  night TEXT NOT NULL,
  test TEXT NOT NULL CHECK(test IN ('influenza_a','covid_19')),
  PRIMARY KEY(event, receipt_hash, night, test),
  FOREIGN KEY(event, receipt_hash, night)
    REFERENCES visits(event, receipt_hash, night) ON DELETE CASCADE
);

CREATE INDEX visits_by_section ON visits(event, night, section);
CREATE INDEX responses_by_status ON responses(event, status);

-- One approved payload per event. Unpublished drafts stay server-side.
CREATE TABLE releases (
  event TEXT PRIMARY KEY REFERENCES events(slug),
  revision INTEGER NOT NULL,
  layout_version TEXT NOT NULL,
  approved_at INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload))
);

-- Fail the whole D1 batch if a version or state check fails.
CREATE TABLE guards (
  id TEXT PRIMARY KEY,
  ok INTEGER NOT NULL CHECK (ok = 1)
);
CREATE INDEX events_by_expiry ON events(purge_at);
ALTER TABLE responses ADD COLUMN content_hash TEXT;

-- Remember only the hash of an erased receipt until the intake window closes.
-- An in-flight retry must not recreate a response after withdrawal.
CREATE TABLE retired_receipts (
  event TEXT NOT NULL REFERENCES events(slug),
  receipt_hash TEXT NOT NULL,
  PRIMARY KEY(event, receipt_hash)
);
