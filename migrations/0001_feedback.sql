-- Optional answers from the "help shape the game" form (after signup and on /thanks/).
CREATE TABLE feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  email TEXT,          -- the address they just signed up with, if the form knew it
  plays TEXT,          -- 12-inch | 16-inch | both | neither
  where_play TEXT,     -- "where do you play?" (free text, <= 200 chars)
  wish TEXT,           -- "what do you want to see in the game?" (free text, <= 2000 chars)
  source TEXT,         -- which form: hero | mid | final | devlog | post | thanks
  country TEXT         -- Cloudflare's country code for the request
);
CREATE INDEX feedback_created ON feedback (created_at);
