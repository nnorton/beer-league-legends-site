-- Where email signups come from (which form: hero, mid, final, post, devlog, poster, team),
-- for the owner's dashboard. No email address or IP is stored here: the list itself lives
-- in Buttondown. status: subscribed | pending | already.
CREATE TABLE signups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  source TEXT,
  status TEXT NOT NULL,
  country TEXT
);
CREATE INDEX signups_source ON signups (source, created_at);

-- Visits to campaign pages (the poster's QR code lands on /poster). Bots and link
-- previews are skipped by the Worker; nothing about the visitor is kept but the country.
CREATE TABLE visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  path TEXT NOT NULL,
  country TEXT
);
CREATE INDEX visits_path ON visits (path, created_at);
