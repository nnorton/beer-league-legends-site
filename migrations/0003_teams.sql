-- "Put your team in the game": real teams asking to be added (form in the league section).
CREATE TABLE teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  team TEXT NOT NULL,          -- team name (<= 100 chars)
  email TEXT NOT NULL,         -- how the dev reaches them
  where_play TEXT,             -- park, league or city (<= 200 chars)
  plays TEXT,                  -- 12-inch | 16-inch | both
  league TEXT,                 -- mens | coed | other
  note TEXT,                   -- anything else: colors, logo, the story (<= 2000 chars)
  updates INTEGER NOT NULL DEFAULT 0,  -- 1 if they also asked for email updates
  country TEXT                 -- Cloudflare's country code for the request
);
CREATE INDEX teams_created ON teams (created_at);
