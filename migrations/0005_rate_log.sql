-- Per-visitor rate limits for the forms, the dashboard login and poster scan counting
-- (worker/limits.js). key_hash is the visitor's IP hashed with a secret salt, never the IP
-- itself; rows older than a day are deleted.
CREATE TABLE rate_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  bucket TEXT NOT NULL,
  key_hash TEXT NOT NULL
);
CREATE INDEX rate_log_key ON rate_log (bucket, key_hash, created_at);
CREATE INDEX rate_log_created ON rate_log (created_at);
