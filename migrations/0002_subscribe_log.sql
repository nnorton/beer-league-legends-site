-- Rate limiting for /api/subscribe (single opt-in, so we throttle per visitor).
-- Stores a salted hash of the IP, never the IP itself; rows older than a day are deleted.
CREATE TABLE subscribe_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  ip_hash TEXT NOT NULL,
  status TEXT
);
CREATE INDEX subscribe_log_ip ON subscribe_log (ip_hash, created_at);
