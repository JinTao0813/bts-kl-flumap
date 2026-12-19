ALTER TABLE events ADD COLUMN display_en TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN display_ms TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN venue TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN verification_source TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN verified_on TEXT;

CREATE TABLE event_nights (
 event TEXT NOT NULL REFERENCES events(slug),
 night TEXT NOT NULL,
 window_start TEXT NOT NULL,
 window_end TEXT NOT NULL CHECK(window_end >= window_start),
 label_en TEXT NOT NULL,
 label_ms TEXT NOT NULL,
 PRIMARY KEY(event,night)
);
CREATE TABLE holds (
 event TEXT NOT NULL, night TEXT NOT NULL, section TEXT NOT NULL,
 PRIMARY KEY(event,night,section),
 FOREIGN KEY(event,night,section) REFERENCES sections(event,night,section)
);
CREATE TABLE audit (
 event TEXT NOT NULL REFERENCES events(slug),
 at INTEGER NOT NULL DEFAULT (unixepoch()), action TEXT NOT NULL,
 revision INTEGER NOT NULL, subject TEXT NOT NULL
);
CREATE INDEX audit_by_event ON audit(event,at);
CREATE TABLE sweep (
 id INTEGER PRIMARY KEY CHECK(id=1),
 at INTEGER NOT NULL,
 outcome TEXT NOT NULL CHECK(outcome IN ('ok','failed'))
);
