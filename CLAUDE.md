# Beer League Legends: marketing site

Claude is the sole developer and operator of **playbeerleaguelegends.com**, the
marketing site for the indie game *Beer League Legends* (launch: **February 2027**).
The owner only sends prompts; Claude builds, checks, commits, pushes and confirms
the deploy. **The #1 goal is growing the email interest list.** Every change should
help that or at least not hurt it.

## Every change: the loop

1. Edit `src/`, `devlog/` or config. Run `npm run check` (build plus post-build checks).
2. Check locally: `npm run dev` (`wrangler dev` on http://127.0.0.1:8788), then
   `npm run smoke` in another shell (browser test on a phone viewport, ~89 checks locally;
   against the live site the Worker API checks are skipped and every form call is faked).
   For visual or perf changes also look at screenshots and run Lighthouse (below).
3. Commit with a clear message, push to `main`. Workers Builds auto-deploys (build `npm run build`, then `npx wrangler deploy`).
4. Confirm the deploy succeeded: a minute or two after the push,
   `curl -s https://playbeerleaguelegends.com/ | grep -o 'name="build" content="[0-9a-f]*"'` must show
   the first 7 characters of `git rev-parse HEAD` (`npx wrangler deployments list` shows the history).
   Then give the owner the live URL. If Workers Builds is ever disconnected, `npm run deploy`
   deploys from this machine.
   When pages were added or their words changed, run `npm run indexnow` once it's live (see Search and AI).
5. Anything needed from the owner goes in `TODO.md`.

## Environment

- Windows 11. Bash tool = Git Bash (POSIX), PowerShell also available. Use forward
  slashes; `cd` in Bash can move the session's working directory, so prefer absolute paths.
- Node 22 (pinned for the build in `.node-version`), ffmpeg 9 on PATH, `gh` (logged in as
  `nnorton`), `wrangler` (OAuth; `wrangler auth token` exists), Chrome + Edge installed.
- No ImageMagick: images come from ffmpeg (stills, WebP) and headless Edge/Chrome
  (`tools/make-images.mjs`).
- Headless Chromium windows can't be narrower than ~500px. For true phone screenshots,
  render the page in a same-origin iframe (put a throwaway `_frame.html` in `dist/`),
  or use `tools/smoke.mjs` / Lighthouse, which emulate a phone properly.
- Lighthouse: `CHROME_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" npx -y lighthouse@latest http://127.0.0.1:8788/ --form-factor=mobile --only-categories=performance,accessibility,best-practices,seo --chrome-flags="--headless=new" --output=json --output-path=.lighthouse/run.json`.
  Target 90+ on mobile; at first launch it was 100/100/100/100.

## The game repo is READ-ONLY

`~/code/slowpitch-sim-readonly` (`%USERPROFILE%\code\slowpitch-sim-readonly`) is
reference material only. **Never** edit, create, delete or move anything there,
never change file attributes, never run git commands there (not even `status`, which
can rewrite the index), never run its build or check scripts. Only read files.
Never copy its source code, internal notes, docs or anything private into this repo
(this repo is **public**). Write copy in your own words. The only things taken from
it are the soundtrack teaser clips and album covers (see Media); the owner asked for
that on 2026-12-21.

Useful places to read: `README.md` (feature tour), `DEMO_NOTES.md` (what changed in each
version, newest first: start here to catch the site up), `scripts/sim/ballpark.gd`
(`PARK_IDS`/`FIELD_ORDER`: the one list of fields), `docs/CAREER.md`, `docs/RULES_COMPARISON.md`,
`docs/SIXTEEN_INCH.md`, `docs/PARK_DIMENSIONS.md`, `docs/NEIGHBORHOODS.md`, `docs/RIVALRY.md`,
`docs/BEER_LEAGUE.md`, `docs/CHIRP.md`, `steam/store_page.md`, `assets/audio/music/soundtrack.json`.
The site's facts below were last caught up to game **0.39.3** (2026-12-22).

In a Claude Code cloud session the game repo may be checked out at `/home/user/slowpitch-sim`
instead (Linux, no Windows paths). Treat it exactly the same: read-only, no edits, no builds. If the code and the
owner's notes disagree, **ask the owner**.

## How the copy should read (owner, 2026-12-26: "more human-readable", "less like AI wrote it")

- Write it the way a teammate would say it: whole sentences, plain words, one idea at a time.
  Say what the thing is or does, then stop.
- Leave out slogan habits: strings of fragments ("Real teams. Real uniforms. Room for yours."),
  "X, not Y", "from X to Y" headlines, a colon before a big reveal, lists of three for rhythm,
  a punchline on every line. Headings don't end in a period.
- Keep the jokes that are in the game (Gary, the Stepdads, the dog in left field, My mom).
  One in a section is plenty.
- Anything set in the headline font is in capitals, the news line included (the owner noticed
  when it wasn't). The page title is in Title Case.
- Don't repeat a feature in two sections just to fill a slot.

## Game facts (verified; use only these, never invent features)

- Fun, arcade-leaning sim of recreational slowpitch softball: the beer league, not the pros.
- Runs on modest PCs, no gaming rig needed. 1–2 players on one computer. Controller
  recommended; mouse + keyboard supported. **Mac:** the owner says it will be compatible
  with Mac (2026-12-21). **No technical specifics on the site** (owner, 2026-12-21): no
  engine name, no spec sheet, no fps/graphics/RAM/OS-version detail, no controller brands.
  Say it's designed to run on most PCs and works on Mac too. check.mjs bans the usual terms.
- **Exactly two rule sets: 12-inch slowpitch and Chicago 16-inch.** Each has a men's
  league and a co-ed league. **Never name a rules organization** (no ASA, USA Softball,
  USSSA or anything else). The owner chose "no org names" on 2026-12-21.
  - 12": optic-yellow 12" ball, gloves, 6–14 ft legal arc, every count
    starts 1–1, foul with two strikes is out, a home run limit at the fenced fields
    (it's the park's own: Clarendon two; Melas and McCaslin three, then one up).
    (The ump calling "High!"/"Low!" on illegal arcs is in the game, but the owner calls it
    "very minor": don't feature it on the site, 2026-12-21.)
  - 16": big white 16" ball that dies off the bat (strongest hitters top out in the high
    80s mph) and goes soft as the game goes on ("gone to mush"), no gloves, barehanded
    catches can dislocate a finger. Also called mushball or Chicago ball. **Don't say "clincher"**: it's
    Rawlings' registered trademark for softballs (checked 2027-01-02, when the owner asked for a legal pass).
  - **Never state a base distance** for either rule set (the owner, 2026-12-21: "remove
    the bases distance description from the website. It's not accurate"). check.mjs bans it.
- Settings: innings, home run limit, run rule, league time limit; Chirps and Drinking
  can each be turned off.
- Modes: Play Now, Season (the Shirt Game; champions get t-shirts), Career, Home Run
  Derby, Train Your Eye (5 pitch-recognition drills × 10 levels), Practice, Two Players.
  Plus Create & Edit Rosters (edit any player, "make them a slugger/speedster/ace", sign
  from an indy pool of free agents, make your own players and teams, save the league).
- Season: Shirt Fever (fielders dive further and runners run harder as the season goes on),
  champions get t-shirts. The Shirt Game and the fact that there are playoffs are fine to
  mention. **Don't describe the playoff format** (who makes it, how many rounds, semifinals,
  quarterfinals, "top four") or the season length: the owner, 2026-12-23, "it may expand
  beyond just a semi final and a final". check.mjs bans "semifinal", "quarterfinal",
  "top two/four/eight" and "six games".
- Rivalries (game 0.39.0+, Season and Career): nobody starts with a rival; heat comes from
  one-run/close games, dirty games, chirps' bad blood, warnings, ejections and bench-clearers,
  and cools off over time. Tiers Grudge, Rivals, Bad Blood: a game against them starts with
  bad blood between the benches and both teams hustle harder. "Bragging rights" = the season
  series. (The 0.38.0 "crosstown rival" and its cup are gone: don't mention them.)
- Nicknames (game 0.37.2+): everyone goes by a nickname, first name optional, no last names.
  Verified examples: the Stepdads are Cargo Shorts, Sunscreen, Grill Master (Lawnmower, Leaf
  Blower...); the Swamp Donkeys Possum, Raccoon, Coyote, Gopher; Cream Team Cream Soda,
  Cheddar, Gouda; the career's first captain is Gary "Clipboard". The Duck Boys keep first
  names: never quote a Duck Boy's name/nickname (one is the dev's own).
  Don't feature nicknames on the site (owner, 2026-12-23: "we don't need to emphasize the
  nickname portion").
- Baserunning (0.37.1): rundowns, and on the open fields an inside-the-park home run ends as
  the batter scores.
- Three swings: baseball (uppercut, fly balls, home runs), cut (short and level, line
  drives that stay low), judy (inside-out push the other way).
- Chirps between pitches (rattle or fire up; warnings → ejections → forfeit; benches
  clear). Every chirp's words are real ones from the team's games, swearing and all by
  default (game 0.35.3+), or clean with one setting. Say "swearing and all"; don't quote any. Support your teammates. A 24-can cooler per bench (loose → buzzed → sloppy;
  the park district can confiscate it). Nobody is shown drinking on the field.
- **Career mode** (rec-league scrub to legend): create a player → indy free agent
  (sign up at 1 a.m.; volunteer captain named Gary) → recruited (offers; "the Stepdads
  just need someone who can drive") → captain (lineup, sign a free agent, sponsor bar,
  league fee) → Legend: jersey over the taps and team photo on the back wall of a
  dive bar = the Beer League Hall of Fame. Training points, Social Cred, bar-night
  choices (stay for pitchers, one and done, batting cages, karaoke), events (missing
  ball bag, a dog in left field), spring/summer/fall seasons plus winter. A sober career
  reaches Legend at the same pace. Since game 0.37.0 the career runs through seven parts of
  the city: you're from one all career (your origin), you sign up in any of seven local
  leagues, you get +3 at your own part of town's fields, its teams call you sooner, offers
  come from every team in the city, and you can move across town. At the Captain tier of
  Social Cred you can found your own team. On the site say "where you're
  from", "your own part of town", "across town": never name the neighborhoods or leagues.
- **The parks: 16 parks across Chicago and the suburbs, and counting** (game 0.55.1,
  2026-12-26; the owner's wording, 2026-12-22: "15 parks across Chicago and suburbs and
  counting", with the number kept current; one field at each park): thirteen in the city and three in the suburbs, rebuilt
  from map data, lidar and game video, picked
  from a map of the city that flies across town to each one. Name the park/field, **never a
  neighborhood, never "North Side"** (or any "side"), and don't name the suburbs' towns
  either: say "out in the suburbs". Don't name the White Sox, their ballpark, Willis Tower or
  the church at Eckhart (check.mjs bans them). In the game's own order:
  Clarendon Park North Field (night, fences 221–306 ft, 2-HR limit); Welles Park Diamond 2
  (6:30 pm late June, west diamond of five, by the fieldhouse, iron-and-glass gazebo behind
  first base); Waveland Park Diamond 4 (5 pm on the Fourth of July weekend, sunny, one of four
  diamonds sharing a lawn on the lakefront, a brick clock tower past left-center, Lake Michigan
  beyond, no fence); Lincoln Park South Field 5 (day, big lawn); Hamlin Park NW (night, open, ten
  light poles); Stanton Park (day); Grant Park Diamond 13 (dusk, skyline over center field,
  16-inch diamond, no lights); Humboldt Park Field 3 (7:30 pm golden hour, lagoon behind the
  backstop); Eckhart Park Diamond 1 (7:30 pm early September, just after sunset, five light
  poles on, a church's brick towers behind the backstop, the city's tallest tower over
  center); Union Park SW Field (7:30 pm late June, sun nearly down, church spire behind the
  plate, the 'L' running by, big lawn); Harrison Park SW (5 pm mid-May, the biggest skinned
  infield, the 'L' behind the plate); Armour Square Park Diamond 1 (7 pm mid-July, a short
  field two blocks from a big-league ballpark, its lights on, behind first base); Washington
  Park Diamond 17 (2 pm, grass infield, lawn ~2,000 ft past left); suburbs: Melas Park Field 2
  (7:30 pm mid-July, one of four fields in a cloverleaf round a concession stand, 8 ft fence
  290 ft, red turf infield, three home runs a team, then one up), Forest Park Field 1 (8:30 pm dusk under lights, the
  16-inch field with the 16-inch softball Hall of Fame behind third base, 271 ft down the
  left-field line, a low fence down the right side where a ball stops; otherwise open),
  McCaslin Park Field 1 (3 pm mid-June, one of four turf-infield diamonds in a pinwheel,
  4 ft fence 301 ft all round, three home runs a team, then one up). **Fenced: Clarendon, Melas, McCaslin**; every
  other field has no outfield fence. "The Beloved Blue" (a much-loved real umpire, he/him)
  calls games at Lincoln Park and Stanton in his own words, in an AI voice; he has since
  retired (the game says both). Never use his real name.
- Original soundtrack (game 0.52.44+): 64 songs by **The Duck Boys** on four albums, label
  Ducks Fly Together. **The game's own album leads** (owner, 2026-12-26: "Highlight this
  first and mention that there are additional original songs about softball / rec league
  teams in the game"): *Beer League Legends (Original Game Soundtrack)*, 27 songs, out
  2026-12-25, https://open.spotify.com/album/37nOKfUOxz0B71bGZEjRym (plain album link: no
  `si=` or `utm_` from a personal share link). Then "37 more", from Homecomin9, Patchwork
  Peacocks and Duck Boys Anthems, with the artist page:
  https://open.spotify.com/artist/2rZdRJnKnmP3TbH1eiLZgk (the owner, 2026-12-21). Plays on
  menus and between innings, and during at-bats from a Bluetooth speaker on the cooler. The
  site plays six 30 s clips, Claude's picks: Beer League Legends, Sign Up at 1 A.M. and No
  Gloves from the game's album; Swing Hard, Let's Play Ball and Rise Under Neon Skies.
  **Some lyrics on the game's album name neighborhoods and real bars** (the title track's
  first chorus and roll call, the lines before the Sign Up at 1 A.M. chorus): the clips'
  start times avoid those lines, so check the words before moving one or adding a song.
  "Changing on the Train" is a joke: don't present it as part of the culture (owner, 2026-12-26).
- Made by one dev who manages a rec slowpitch team in Chicago. Swings and fielding
  animated from real game video. **Every voice is an AI voice** (game 0.52.14+, for
  privacy): the words of the chirps and umpire calls come from real games, the recordings
  don't. Never say or imply that a voice is recorded or is the real person's.
  Don't name the dev or connect the dev to a specific team unless the owner says so.
- **Teams: never state how many** (the owner, 2026-12-22: "don't say the number of teams
  since this is in flight. Just mention real teams like before"). No team counts anywhere,
  in digits or words; check.mjs bans them. The site lists the men's
  league (Duck Boys, Patchwork Peacocks, The Incredibles, The Stepdads, The Swamp Donkeys, 12
  Inches Combined, Cream Team, Ohio Elite) and the co-ed league (7 men and 7 women each: Rage
  Against the Pitching Machine, Smells Like Team Spirit, Fleetwood Smack, Lord of the Swings,
  Hit Happens, Ctrl Alt Defeat) and says some are real Chicago rec teams with more on the way.
  The game (0.36.0+) also has local leagues around the city with made-up local teams; they
  are in flight, so **they're not on the site**: don't add them back until the owner says.
  Three real teams from those leagues are listed with the men's teams because the owner said so
  (2026-12-31): Cooleros, Cody Kai and All Da Smoke. Just the names, never their league.
  Every team has a home field and the home team at its own field gets a small edge ("at home
  they know every hop"); that line is fine without numbers. Co-ed seasons are the city league
  only. Some are real Chicago rec teams, kits taken from their own photos, game video or
  uniform mockups; verified real: Duck Boys, Patchwork Peacocks, Ohio Elite, Rage Against
  the Pitching Machine. Don't label any other team as real. Don't name real bars or
  businesses (the postgame easter egg stays a surprise: "pizza and pitchers, win then hit the bar").
  The Duck Boys' Instagram, @duckboyssoftball (https://www.instagram.com/duckboyssoftball/), is
  linked next to their name in the league list (owner, 2026-12-27). A real team's own handle goes
  there only when the owner gives it.
- **It's still growing** (the owner, 2026-12-21: the site was "too matter of fact"). Present
  fields, teams and modes as what's in *so far* and say more is coming. The owner is
  building more fields around the city and wants more real teams in the game, so the site
  invites teams to sign up (the league section). Never promise dates, specific new fields,
  more rule sets (there are exactly two) or that every team gets in.
- Joke the trailer and guide use: "The best rec league softball game of the decade."
  (My mom, very unbiased critic.)
- The PDF game guide (v0.29.14) is **NOT published** (it says "North Side", names
  neighborhoods and lists only 4 fields). Don't publish it until the owner confirms.

## Stack and layout

Plain static site, no framework. `npm run build` (`build.mjs`) renders `src/` → `dist/`.

```
site.config.json      siteUrl, buttondownUsername (the ONE place), launch text, analyticsToken, googleTag, contactEmail, share text, "updated" dates for the sitemap
build.mjs             templating ({{var}}, <!-- include x.html a="b" -->), devlog, sitemap, RSS
src/index.html        the single landing page (news line, hero, review, games, videos, career, parks, league/teams, gallery, band CTA, soundtrack, about, final CTA)
src/_partials/        head (SEO/OG), header, footer (+ sticky phone CTA bar), sprite (SVG icons), signup (the form), feedback (optional survey), team (put your team in the game)
src/_templates/       devlog index + post layouts, a video's page
src/_data/videos.json the seven videos: each makes /videos/<slug>/ and its structured data
src/faq/              /faq/: questions and answers
src/16-inch-softball/ /16-inch-softball/: what 16-inch softball is, with pictures from the game
src/privacy/          /privacy/: what the site saves, who gets it, how to have it deleted
src/llms.txt          a plain-text summary for AI assistants; src/<32 hex>.txt is the IndexNow key (public on purpose)
src/thanks/           /thanks/ (noindex): the conversion page
src/poster.html       /poster (noindex, not in the sitemap): where the owner's printed poster's QR code lands
src/404.html, robots.txt, site.webmanifest, _headers (security + cache), _redirects
src/css/site.css      one stylesheet; src/js/site.js one script (no deps)
src/fonts/            self-hosted Barlow 500 + Barlow Condensed 700 (OFL), the game's UI fonts
src/media/            optimized video, gallery stills, park pictures, audio clips, covers (committed)
src/img/              the game's crest logo (logo-*.webp), og.jpg (1200x630), favicons, PWA icons (tools/make-images.mjs)
worker/index.js       the Worker: POST /api/subscribe (Buttondown API), /api/feedback and /api/team (D1); everything else = static assets
worker/admin.js       the owner's dashboard: /admin/ (+ teams.csv, feedback.csv), password-protected
worker/notify.js      email alerts to the owner for each suggestion / team signup (Email Sending, send_email binding)
migrations/           D1 schema for database bll-feedback (feedback answers, signup rate-limit log, team signups)
devlog/*.md           devlog posts
tools/                check.mjs, smoke.mjs, indexnow.mjs, make-media.sh, game-copy.mjs, park-shots.mjs, gallery-shots.mjs, hero-loop.mjs, make-images.mjs, porkbun.mjs, feedback.mjs
assets/               owner's large originals (gitignored; never commit them)
```

An unknown `{{var}}` fails the build. CSS/JS URLs carry a content hash (`?v=`) and are
cached immutable; media/img are cached 7 days. If you replace a media file in place,
rename it (or accept a week of stale caches).

### Signup (most important)

- The owner wants (2026-12-21): **no popup, no confirmation email, an in-page "You're
  subscribed"**. So the form is email-only and JS validates inline (typo suggestions like
  gmial.com), then `fetch`es `POST /api/subscribe {email}`. The Worker calls Buttondown's
  API (`POST https://api.buttondown.com/v1/subscribers`, `Authorization: Token <key>`)
  with `type: "regular"` (the only documented way to skip double opt-in: per subscriber,
  via the API), `ip_address` (so Buttondown's firewall judges the visitor) and
  `X-Buttondown-Collision-Behavior: overwrite` (upgrades an unconfirmed address).
  The page then swaps the form for "You're subscribed" + share prompt + feedback survey.
  Answers: `subscribed`, `already` (friendly), `pending` (Buttondown still wants
  confirmation: say so), `closed` (newsletter not accepting subscribers).
- The key is the Worker secret `BUTTONDOWN_API_KEY` (set by the owner in the Cloudflare
  dashboard; never in the repo, never on the client, never printed). It must be type
  **Secret**: a dashboard "Text" variable is deleted by the next `wrangler deploy`.
  `npx wrangler secret list` (names only) must show it; check after any key change.
  Never "fix" the dashboard's "update your wrangler config" prompt by putting it in `wrangler.jsonc`.
- Fallback: anything else (no key, Buttondown error/429, over our rate limit) answers
  `fallback: true` and the page submits the same form to Buttondown's embed endpoint
  `https://buttondown.com/api/emails/embed-subscribe/beerleaguelegends` **in the same
  tab** (Buttondown's page, which asks for confirmation). Without JS the form posts there too.
- Single opt-in means anyone could add anyone, so /api/subscribe allows 10 per visitor per
  hour (`SUBSCRIBE_LIMIT_PER_HOUR`), counted in D1 `subscribe_log` by IP hashed with the
  API key as salt, rows kept a day. Over the limit falls back (never refuses a person).
  Buttondown's API also limits a newsletter to ~100 creates/day at first (grows over time;
  support can raise it); beyond that, people get the fallback.
- **Campaign tagging, physical vs digital** (owner, 2026-12-22: "differentiate success of my
  physical and digital campaigns"). Buttondown **tags need a paid plan** (Basic+; sending one on
  the free plan fails the signup), so signups carry Buttondown's own **UTM fields** instead
  (`utm_source`, `utm_medium`, `utm_campaign`, plus `referrer_url` = the page and
  `metadata: {channel, form}`); Buttondown stores them on every plan and can filter subscribers
  by them. Physical = medium `print` (or offline/qr/poster/flyer/sticker/event).
  - The page (`site.js`) remembers for 30 days in localStorage `bll-attr`: a link's UTM params
    (then tidies them out of the address bar), a landing on /poster, or an outside referrer.
    A direct visit keeps what's there, so a poster scanner who signs up days later on the home
    page is still the poster. It sends `page`, `landing`, `ref`, `utm_*` with each signup
    (and with the team form, for captains who opt in).
  - The Worker (`attribution()`) decides: UTM params win; else poster form or poster landing =
    source poster / medium print / campaign poster; else referrer host / referral; else
    direct / website. If Buttondown ever refuses the extra fields (400/422 that isn't
    "already"/closed/suppressed), it **retries without them**: a person is never lost to tagging.
  - D1 `signups` keeps channel, utm_*, and `tagged` (1 accepted, 0 retried without). The
    dashboard shows physical vs digital totals, a campaign table, and a warning if tagged = 0.
  - New campaigns need no code: a flyer QR code like
    `/?utm_source=flyer&utm_medium=print&utm_campaign=bar-flyers` is physical; an Instagram bio
    link `/?utm_source=instagram&utm_medium=social` is digital. **The printed poster's code is
    plain /poster** (no UTM); the poster page itself is the tag. Never rename /poster.
- Conversion tracking: Cloudflare Web Analytics has no custom events, so after a valid
  submit the page `history.pushState`s to `/thanks/` (the beacon counts History API
  navigations as page views). **Signup submissions = page views of `/thanks/`.**
  `/thanks/` is also a real page.
- Repeat the CTA. Every page with content gets the signup partial
  (`<!-- include signup.html id="unique-id" variant="..." -->`; ids must be unique per page).
  The page sends the form id as `source` with the email; the Worker records each successful
  signup in D1 `signups` (source, status, country; no email) for the dashboard's "Where people
  signed up". Ids in use: hero, mid, final, post, devlog, poster, video, faq, privacy, guide and guide-end; team = the team form's opt-in.
- **/poster** (`src/poster.html`): the owner printed a poster whose QR code points to
  `https://playbeerleaguelegends.com/poster`. **Never move or rename it, and never redirect it
  away** (printed codes can't be updated). It's the signup first: crest, "Get on the list.", the
  form above the fold on a phone, then what the updates are. `/poster/` 307s to `/poster`. The
  Worker runs for it only to count scans in D1 `visits` (people only: bots, link previews,
  prefetches and scripts are skipped), then serves the page. Dashboard: poster scans, signups
  from it, and the rate.
- `tools/smoke.mjs` answers the browser's /api/subscribe itself (request interception) and
  stubs buttondown.com, so it is safe against production. Against local `npm run dev` it
  also tests the Worker's /api/subscribe, which the dev script points at a mock Buttondown
  on :8799 (`--var BUTTONDOWN_API_URL`). Never submit test signups to the real list
  (exception: the owner asked for their own address to be signed up as a real test).

### Feedback survey (optional, after signup)

- `src/_partials/feedback.html`, shown inside the success state and on `/thanks/`: what
  they play (12"/16"/both/neither), where they play, what they want in the game.
  JS `fetch`es `POST /api/feedback`; without JS it's a form post (303 to `/thanks/?feedback=sent`).
- The Worker checks same-origin, size and a honeypot (`website`), then stores rows in D1
  `bll-feedback` table `feedback` (email if known, answers, source form, country).
- Read answers: `npm run feedback` (writes `feedback/feedback-<date>.csv` and
  `feedback/teams-<date>.csv`, gitignored, and prints a summary of both). Schema changes: add `migrations/000N_*.sql`, then
  `npx wrangler d1 migrations apply bll-feedback --remote` **before** pushing code that needs it.

### Team signups ("put your team in the game")

- `src/_partials/team.html` in the league section (`#teams`, form `#team-form`): team name
  and email required; where they play, 12"/16"/both, men's/co-ed/other and a note optional;
  an "also sign me up for updates" box that **starts unticked** (consent; check.mjs enforces it).
- JS `fetch`es `POST /api/team`. The Worker saves the row in D1 table `teams` first, then,
  only if the box is ticked, adds the email through the same Buttondown path as
  /api/subscribe (rate limit included) and answers `updates: subscribed|already|pending|failed|null`.
  An opt-in counts as a signup (`/thanks/` pushState, sticky bar off). Without JS the form
  posts and comes back to `/?team=sent#team-sent` (CSS `:target` shows the thanks).
- The owner reads them with `npm run feedback` and replies to teams personally. The site
  promises only that "the dev will reach out".

### Owner dashboard and email alerts

- **Dashboard:** https://playbeerleaguelegends.com/admin/ (Worker, `worker/admin.js`). HTTP Basic
  auth against the Worker secret `ADMIN_PASSWORD` (any username; the owner was told "admin").
  Shows counts (incl. poster scans and signups by form), **Poster vs everything else** (owner,
  2026-12-23: poster scans, other visits, signups from the poster and other signups, hour by hour
  for 48 hours and day by day for 14, plus all time, Chicago time), every team signup and suggestion (newest first, Chicago time, mailto links)
  and CSV downloads (`/admin/teams.csv`, `/admin/feedback.csv`; cells starting with = + - @
  get a leading apostrophe so spreadsheets never run visitor text as formulas). Visitor text
  is HTML-escaped. Responses are no-store, noindex, frame-denied, tight CSP; plain-http
  requests are 301'd to https before any password prompt. Never link to it from the site.
  The password is never written to the repo, TODO.md or logs. To rotate it:
  generate one (`node -e "console.log(require('crypto').randomBytes(15).toString('base64url'))"`), pipe it
  into `npx wrangler secret put ADMIN_PASSWORD`, and give it to the owner in chat only (or they edit the secret in the dashboard).
- **Email alerts:** `worker/notify.js` sends one plain-text email per suggestion/team signup
  (Reply-To = the submitter when known) through the `send_email` binding `NOTIFY`, from
  `notify@playbeerleaguelegends.com` to the `NOTIFY_TO` secret, after the response
  (`ctx.waitUntil`; a mail failure never fails a form). Max 30 alerts per hour (bot floods
  only fill the dashboard). Needs Cloudflare **Email Sending** on for the domain
  (`npx wrangler email sending settings playbeerleaguelegends.com`) and `NOTIFY_TO` as a
  verified destination address (`npx wrangler email routing addresses list`; the free plan
  sends only to those). If either is missing, sends fail quietly (logged as "notify failed")
  and the dashboard still says alerts are on. The binding is unrestricted on
  purpose so no address appears in `wrangler.jsonc` (public).
  To change the address: `addresses create <email>`, the owner clicks the link Cloudflare
  emails them, then `npx wrangler secret put NOTIFY_TO` and send a test. Switch the secret only
  after it's verified, or alerts are lost meanwhile. To see whether a send failed, run
  `npx wrangler tail --format json` during a test and look for "notify failed".
- Local dev (`npm run dev`) sets `ADMIN_PASSWORD=dev-admin`, `NOTIFY_TO=owner@example.com` and
  `DEV=1` (wrangler dev hands the Worker the production hostname over http, so the https
  redirect checks `DEV`). Simulated alert emails land in `.wrangler/tmp/email/`.

### Devlog

Add `devlog/YYYY-MM-DD-slug.md`:

```
---
title: Post title
date: 2026-12-21
summary: One or two sentences for the list, meta description and RSS.
author: The League Office        (optional; default "The League Office")
slug: custom-slug                (optional)
draft: true                      (optional; skips the post)
---
Markdown body. Images go in src/media/devlog/ and are referenced as /media/devlog/x.webp.
```

The build makes `/devlog/<slug>/`, updates `/devlog/`, `/devlog/feed.xml` and
`sitemap.xml`. Posts are written in the league-office voice unless the owner supplies
their own words. Only verified facts.

### Media

- `bash tools/make-media.sh [trailer|trailer2|videos|audio]` rebuilds everything from
  `assets/Beer League Legends Trailer v3.mp4` (1080x1350, 72 s; gameplay in the top
  1080x1080, captions in the band below) and, for audio, reads the game repo's
  soundtrack (read-only).
  - Hero loop (owner, 2026-12-31: "Remake the clip", from the current game; both trailers stay):
    `node tools/hero-loop.mjs --try` films six scenes in the current game (the same throwaway copy),
    look at the frames, then `--keep` cuts them into a ~13 s silent square loop, 720 and 480 px,
    WebM + MP4 (~0.6–1.4 MB; keep it there), plus a poster that is its first frame. Same rules on
    screen as the screenshots, and the same new-name rule (`VERSION`, then `index.html` and `poster.html`).
    JS picks the size, starts it after `load`, pauses it offscreen or for reduced motion
    and Save-Data, and it has a pause button.
  - Trailer: click-to-play `trailer.mp4` (18 MB; the Workers static-asset per-file limit is 25 MiB).
  - Trailer 2 (owner, 2026-12-27): `trailer-2.mp4` from `assets/Beer League Legends Trailer 2.mp4`
    (1080x1920, 9:16, 2:07; the owner's file "Keep the Majors - Chicago Cut"), 720x1280 two-pass
    to ~21 MiB (a CRF encode is ~40 MB: lots of motion and grain). Poster: its end card at 2:05.5.
    The hero link and the poster page play trailer 2; the gallery has both (2 first). One
    `<dialog>` plays either: each `.js-trailer` link carries its `data-video`, `data-poster`, and
    `data-shape="tall"` for 9:16 (the dialog gets `.trailer--tall`); trailer 1 is 4:5. The
    owner's trailer names neighborhoods and shows the tournament's team count on screen; that's
    the owner's own video. Our copy around it still follows the rules here.
  - Videos about the modes (owner, 2027-01-01: "Add these onto the website"): `season-mode`,
    `career-mode`, `tournaments`, `create-your-team`, `fields-and-bars` (.mp4 and -poster.webp), from
    `assets/Beer League Legends - <Name>.mp4` (1080x1920, 44-83 s, captions in the picture; 6-14 MB
    on the site). They have their own section, `#videos`, after the modes list, and a `.watch-link` in
    Career, Parks and Teams. They play in the trailers' player (`.js-trailer`: `href` is the video's own page, `data-video` the
    file, `data-title` its name). **A new video needs an entry in `src/_data/videos.json`**, which makes its page.
    The stills are picked by hand in make-media.sh, and the cards crop off the caption low in the
    picture. The videos name neighborhoods, the game's bars, players and tournament sizes: that's the
    owner's own video, as with trailer 2. Our stills and copy around them still follow the rules here.
    A new version of a video needs a new file name (7-day cache).
  - Park pictures (owner, 2026-12-31: "Take screenshots from the game and put them in the
    website"): `node tools/park-shots.mjs [park ids]` runs the current game from a throwaway copy
    (cloned from GitHub into a temp folder, never the read-only folder; its own save folder, muted,
    off screen) and writes `src/media/parks/<id>-{480,960,1600}.webp`. Its `SHOTS` list holds each
    park's camera and teams. **A new park needs a line there**: aim at what its card talks about, use
    `--try` and look at the picture first. Each card's picture opens in the lightbox (16:9, the
    parks' own set); check.mjs wants a different picture on every card. The label on each picture is a
    general time of day, never a clock time (owner, 2026-12-31): Day, Evening, Dusk or Night, and
    the large picture's caption says the same.
  - Gameplay screenshots (owner, 2026-12-31: "look out of date. Please update from the latest version of
    the game"): `node tools/gallery-shots.mjs --try` stages and takes all eight in the current game (the
    same throwaway copy, `tools/game-copy.mjs`), look at every one, then `--keep` writes the square
    1080 + 540 WebP. New pictures get new names: raise `VERSION` there, update `index.html` (the
    gallery and the career section) and `poster.html`, delete the old files. Nothing on screen may show a
    Duck Boy's name, a neighborhood, a local league or a real bar, so they're staged with made-up teams.
  - /16-inch-softball/ uses three more from the same tool: `ball-12` and `ball-16` (the same batter with each ball; the catcher has a
    glove in one and bare hands in the other, so pick two takes of the same batter) and `big-ball` (wide, for the top of the page).
  - Audio: six 30 s MP3 clips + covers.
    In a cloud session: `GAME_REPO=/home/user/slowpitch-sim bash tools/make-media.sh audio`.
- `node tools/make-images.mjs` makes the crest logo WebPs, `og.jpg` and the icons from the
  game's own branding (read-only from the game repo: `assets/branding/logo.png`,
  `assets/icon/icon.png`, `steam/store/main_capsule.jpg`), with ffmpeg and headless Edge/Chrome.
- Use only assets the owner puts in `/assets`, plus the park pictures, the gameplay screenshots and hero loop, the soundtrack
  clips and the game's branding above (the owner asked for the last two on 2026-12-21: "make sure the design of the
  website and logo match the logo and design of the game itself"). Commit only optimized versions.

## Design

Funny, warm, self-aware, and it must **look like the game**: the game's crest logo (green
Chicago skyline, cream "BEER LEAGUE", yellow "LEGENDS", red stars, beer glass, crossed bats),
the hero modeled on its title screen (crest over the night ballpark), its UI palette (night
navy `--bg #080b11`, slate panels, gold accent `--gold #ffd133`, crest green and red) and
its UI fonts (Barlow, Barlow Condensed). Kicker labels have a gold left bar like the game's
selected menu item. Dark only. Not esports neon. Colors live in CSS custom properties at
the top of `site.css`.

**Feature cards** (the six `.play-card`s under the rule-set cards; owner, 2026-12-23: "too wordy",
"make the benefits clearer / more concise"): a short title and one line each, no paragraphs. Don't
feature nicknames or Train Your Eye there (it stays in the modes list). Keep any new card that short.
"Play for the shirt" leads, full width (`.play-card--lead`; owner, 2026-12-23: "bring back the
shirt game"), with six cards under it: keep a multiple of six so the rows stay even at two
and three columns.

**The signup is the one call to action** (owner, 2026-12-21). Rules:
- Solid gold fill is reserved for signup/share buttons; everything else is outline or ghost.
- On a 390x844 phone the email field and button sit above the fold in the hero.
- Signup forms ask for the email only. Optional questions come after, in the feedback survey.
- The news line above the hero (`.news`, home page only) is one short link to a section, green,
  never gold fill. One piece of news at a time; swap or remove it when it's old, and keep the
  hero's email field and button above the phone fold with it there.
- The CTA repeats: hero, a mid-page band, the final section, every devlog page, and a
  sticky bottom bar on phones that shows only while no signup form is on screen and never
  after signing up (`localStorage bll-signed-up`). Desktop has the header button instead.

## Search and AI (owner, 2027-01-01: "optimized to allow for traffic / email sign ups for search engines and AI")

Checked against Google's and OpenAI's own docs on 2027-01-02. What matters is pages that can be indexed
and that answer what people type in. Google says AI Overviews and AI Mode need no special files or markup.

- **Every page that can be found has a signup form** and its own title, description (160 characters at most)
  and canonical link, and is in the sitemap. check.mjs enforces all of that. /thanks/ and /poster are
  `noindex`, and robots.txt must not block them (a blocked page's noindex can't be read).
- **Each video has its own page**, `/videos/<slug>/`: Google only lists a video on a page where it's the main
  thing, and never one that opens in a pop-up. The home page's links still open the pop-up player.
- **/faq/** answers questions in plain sentences. Only facts from this file. The price, the store and consoles
  aren't on it because the owner hasn't said. Google dropped FAQ results in May 2026, so there's no FAQPage markup.
- **/16-inch-softball/** explains the real game to people who search for it. Its history comes from WBEZ, ABC7, Salon and the
  Hall of Fame's own site, and only says what two of them agree on. It names no living or recent person (the columnist who
  sued over gloves is "a newspaper columnist"), no brand and no rules organization, and says we're not connected with the
  places it links to. Keep it that way.
- **Structured data** is built in `build.mjs`: WebSite (the site name in results), Organization and VideoGame on
  the home page, VideoObject on the video pages, BlogPosting on devlog posts. It only says what the page says.
  **Never mark up my mom's five stars as a review or rating** (check.mjs bans it): it would be a fake review.
- The sitemap also lists each video (`<video:video>`), so Google can find them.
- **Sitemap dates are real**: `updated` in `site.config.json` (home, faq, videos), and a post's `date` or optional
  `updated:`. check.mjs fails when a page changed after its date. The park count on other pages is `{{parkCount}}`.
- **Crawlers:** everyone is let in, AI training bots included (being known helps the list). `llms.txt` is a courtesy:
  Google ignores it and nobody has shown that it helps.
- `npm run indexnow` tells Bing (so DuckDuckGo and Copilot), Yandex and others about changed pages. Google reads
  the sitemap itself: it was sent to Search Console on 2027-01-02 (a Domain property in the owner's Google account), so
  nothing needs doing there after a change. **Never delete the `google-site-verification` TXT record**: it's what proves ownership.
- **Bing Webmaster Tools** (owner, 2027-01-02): the site was added by hand and is proved by `src/BingSiteAuth.xml`, not by an import from
  Search Console, because the owner signed in with a personal account and wants to move it to a Courtesy Fowl account later. **Never delete
  that file** while the account in it is in use (check.mjs requires it). To move: add the company account as an administrator in Bing (or have it
  add the site itself and put its code on a second `<user>` line), check that it works, and only then take the personal one out.
- Don't add thin pages to chase searches (one per park, one per keyword): Google treats that as spam.

## Infrastructure

- GitHub: `nnorton/beer-league-legends-site` (public). Push to `main` to deploy.
- Hosting: **Cloudflare Workers with static assets** (not Pages: Cloudflare's dashboard
  steers new Git sites to Workers). `wrangler.jsonc` defines the assets-only Worker
`beer-league-legends-site` (serves `dist/`, `404.html` for misses, auto trailing slash).
  Its script `worker/index.js` runs only for `/api/*` (`run_worker_first`), so page and
  media requests stay free and unlimited; API calls count toward the 100k/day free Worker
  requests. Bindings: D1 `FEEDBACK_DB` (database `bll-feedback`), send_email `NOTIFY`, secrets
  `BUTTONDOWN_API_KEY`, `ADMIN_PASSWORD`, `NOTIFY_TO`. The script also runs for `/admin`, `/admin/*`, `/poster`, `/poster/`.
  **Other visits** (home page and devlog) are counted by a ping from `js/site.js` to `POST /api/visit`
  (since 2026-12-23), not by running the Worker on those pages: they stay static and free, and a
  failed ping breaks nothing. The ping skips /poster (counted in the Worker), anyone who came by
  the poster in the last 30 days, pages opened straight from /poster and `navigator.webdriver`
  browsers (the smoke test's); the Worker skips bots and counts a visitor once per half hour
  into `visits` (path, country; no new columns, so no migration). Secrets set in the dashboard survive deploys. Workers applies `_headers` and
  `_redirects`; `src/.assetsignore` stops them being served as files. Limits: 25 MiB per
  file, 20,000 files (Free).
- Deploys: Workers Builds, connected in the dashboard (Worker > Settings > Builds), production
  branch `main`, build `npm run build`, deploy `npx wrangler deploy` (wrangler is a
  devDependency). The dashboard Worker name must equal `name` in `wrangler.jsonc`.
  The Cloudflare account email must be verified or every Workers API call fails (code 10034).
- Domains: `playbeerleaguelegends.com` (apex, canonical) is a Workers custom domain declared in
  `wrangler.jsonc` `routes` (`wrangler deploy` creates its DNS record and certificate).
  `www` is a custom domain on `workers/www-redirect`, a 5-line Worker that 301s to the apex;
  it is not on Workers Builds: deploy it with `npx wrangler deploy -c workers/www-redirect/wrangler.jsonc`.
  The zone is on Cloudflare (nameservers set at Porkbun). **The domain's own mailboxes are at
  Proton Mail** (seen 2026-12-29): MX mail/mailsec.protonmail.ch, SPF
  `v=spf1 include:_spf.protonmail.ch ~all`, three `protonmail*._domainkey` CNAMEs, DMARC
  `p=none`. Leave those alone. **Never turn Cloudflare Email Routing back on**: it wants the
  same MX records and would take the owner's incoming mail away from Proton. Alerts go out through
  Cloudflare **Email Sending** (on since 2026-12-29; before that, Email Routing's older sending
  path, which was still delivering that morning), whose records live on `cf-bounce.playbeerleaguelegends.com` and
  `cf-bounce._domainkey` and don't touch Proton's (check with nslookup against
  carla.ns.cloudflare.com). `beerleaguelegends.net` stays on **Porkbun**
  nameservers and URL-forwards (301, wildcard) to `https://playbeerleaguelegends.com` at Porkbun.
- The wrangler OAuth token can deploy Workers and custom domains and read zones, but it
  cannot edit DNS records, rules or Web Analytics: those are dashboard steps for the owner.
- Analytics: Cloudflare Web Analytics on the zone's automatic setup (Web Analytics > Add a
  site > the hostname). If the beacon (`static.cloudflareinsights.com/beacon.min.js`) is not in
  the served HTML, put the site token in `analyticsToken` in `site.config.json` and the build
  adds the snippet. Don't set `Cache-Control: no-transform` on HTML (it blocks auto-injection).
- **Google Analytics** (owner, 2027-01-02): Tag Manager container `googleTag` in `site.config.json`, which holds
  the GA4 property G-Q3DVSSLTZV. `js/site.js` has Google's snippet (nothing inline), loads it after the page's `load`
  event, and skips automated browsers and local addresses so tests never reach the owner's reports.
  - Order matters: consent, then the campaign (`campaign_source`...; the address bar is tidied before Google could
    read it), then `gtag("js")`, which sends the first page view.
  - Consent: everything for ads is denied everywhere; analytics cookies are denied in the EEA, UK and Switzerland
    (there's no cookie banner), so those visits are reported without cookies.
  - The container is set to pick up emails typed into forms (a setting in the owner's Google account). Tested
    2027-01-02 with ads denied: no email leaves the page, plain or hashed. Test again before ever granting `ad_user_data`.
  - Custom HTML tags added in Tag Manager won't run: they need 'unsafe-inline', which check.mjs bans.
  - Signups = page views of `/thanks/`, as in Cloudflare's. `site.js` also sends three events: `sign_up` (`method` = the form's id; not
    for somebody already on the list), `team_sign_up`, and `video_start` (`video_title` = the file's name, once a page). Never put
    anything a visitor typed in an event.
  - `sign_up` is a **key event** in the GA4 property (owner, 2027-01-02), counted once per event, with no dollar value. It counts from that
    day on. Renaming the event in `site.js` would break it.
  - Lighthouse counts as an automated browser, so a plain run leaves the tag out. To measure with it (95 on the home
    page, 2027-01-02): `--chrome-flags="--headless=new --disable-blink-features=AutomationControlled --disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable,HttpsFirstModeV2 --host-resolver-rules=\"MAP playbeerleaguelegends.com 127.0.0.1:8788\""`
    on `http://playbeerleaguelegends.com/`, with `--blocked-url-patterns="*google-analytics.com*"`.
- Porkbun API: `node tools/porkbun.mjs <endpoint> [json]` reads `PORKBUN_API_KEY` /
  `PORKBUN_SECRET_KEY` from the environment. **Never print, log or write these keys
  anywhere.** Each domain needs "API Access" enabled at Porkbun.
- Buttondown username: `beerleaguelegends` (only in `site.config.json`). API key: Buttondown >
  API > Keys (buttondown.com/keys), stored only as the Worker secret.

## Security (2026-12-22: the owner asked for best practices; keep all of this)

- **Headers** (`src/_headers`, every static page and file): a strict Content-Security-Policy
  (self only, plus `static.cloudflareinsights.com` scripts and `cloudflareinsights.com`
  connects for Web Analytics, and `www.googletagmanager.com`, `*.google-analytics.com` and
  `*.analytics.google.com` for Google Analytics; forms may post to Buttondown for the fallback; frame-ancestors
  'self' so the same-origin iframe screenshot trick still works), HSTS 2 years +
  includeSubDomains (no `preload`: that's a commitment for the owner to make), nosniff,
  X-Frame-Options SAMEORIGIN, Referrer-Policy, a Permissions-Policy that keeps only
  fullscreen, web-share and autoplay for the site, COOP same-origin.
  **No inline scripts, styles, style="" or on*= handlers anywhere**: `check.mjs` fails the
  build on them, on outside scripts, on http:// resources and on forms posting elsewhere.
  Adding any third-party resource means updating the CSP and check.mjs together. JSON-LD is fine.
- **Always Use HTTPS is on** in Cloudflare (owner, 2027-01-02): every http address 301s to https. If it's ever
  turned off, `upgrade-insecure-requests` would make an http page call the https API cross-origin, which fails the
  origin check and sends signups to the Buttondown fallback, so **don't add it** (it gains nothing now).
- **Worker**: API answers carry nosniff/no-store/noindex/CORP/HSTS. `readPost` (used by every
  form endpoint, subscribe included) refuses cross-site posts (Origin, Sec-Fetch-Site),
  content types other than JSON/form (415) and bodies over 8 KB even when streamed without a
  Content-Length (413). Per-visitor limits in D1 `rate_log` (`worker/limits.js`, IP hashed
  with a secret salt, rows kept a day): suggestions and team signups `FORM_LIMIT_PER_HOUR`
  (default 15 each, 429 `slow`; the page says "give it a few minutes"), subscribe its own 10/hour,
  poster scans and other visits count once per visitor per half hour, and **10 wrong dashboard passwords lock
  that visitor out for 15 minutes** (429, `ADMIN_FAIL_LIMIT`). /poster over http 301s to https.
- **Dashboard**: CSP `default-src 'none'` with a fresh nonce for its one style block (never
  'unsafe-inline'), frame DENY, no-referrer, CORP/COOP, no-store, noindex.
- **/privacy/** (owner approved it 2027-01-02; Google Analytics' terms require one) has to stay true. Anything that
  changes what's saved, sent to someone else or kept in the browser changes that page in the same commit, with
  `updated.privacy` in `site.config.json` (the date at its top). It promises: the list is only for news about the game,
  never sold; an email first if that ever changes; and that the dev will show, fix or delete someone's data on request
  (`contactEmail`, a mailbox at Proton).
- **GitHub** (public repo): secret scanning + push protection, Dependabot alerts + security
  updates, private vulnerability reporting (`SECURITY.md`), ruleset "Protect main" (no
  force-push, no deletion). Review and merge Dependabot security PRs when they appear.
  No security.txt on the site: its contact would be a GitHub link that names the owner's
  account, and the site keeps the dev anonymous.
- Local smoke tests fake the visitor IP with a `cf-connecting-ip` header to test limits;
  Cloudflare overwrites that header in production, so it can't be spoofed there.

## Conventions

- Keep `npm run check` and `npm run smoke` green. `check.mjs` bans copy terms (North
  Side, neighborhoods, rule-set orgs, real bar names). Extend the list, don't loosen it.
- Accessibility: alt text on every image, labels on every input, visible focus,
  reduced motion respected, nothing autoplays with sound.
- Keep the page light: lazy-load below-the-fold images, `preload="none"` on audio and
  trailer, no third-party scripts except the Cloudflare beacon and the owner's Google tag.
- Don't use the owner's personal details (name, email) on the site or in commits
  beyond what git config already does.
