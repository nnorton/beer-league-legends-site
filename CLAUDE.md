# Beer League Legends: marketing site

Claude is the sole developer and operator of **playbeerleaguelegends.com**, the
marketing site for the indie game *Beer League Legends* (launch: **February 2027**).
The owner only sends prompts; Claude builds, checks, commits, pushes and confirms
the deploy. **The #1 goal is growing the email interest list.** Every change should
help that or at least not hurt it.

## Every change: the loop

1. Edit `src/`, `devlog/` or config. Run `npm run check` (build plus post-build checks).
2. Check locally: `npm run dev` (`wrangler dev` on http://127.0.0.1:8788), then
   `npm run smoke` in another shell (browser test, 24 checks, phone viewport).
   For visual or perf changes also look at screenshots and run Lighthouse (below).
3. Commit with a clear message, push to `main`. Workers Builds auto-deploys (build `npm run build`, then `npx wrangler deploy`).
4. Confirm the deploy succeeded: a minute or two after the push,
   `curl -s https://playbeerleaguelegends.com/ | grep -o 'name="build" content="[0-9a-f]*"'` must show
   the first 7 characters of `git rev-parse HEAD` (`npx wrangler deployments list` shows the history).
   Then give the owner the live URL. If Workers Builds is ever disconnected, `npm run deploy`
   deploys from this machine.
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

Useful places to read: `README.md` (feature tour), `docs/CAREER.md`, `docs/RULES_COMPARISON.md`,
`docs/SIXTEEN_INCH.md`, `docs/PARK_DIMENSIONS.md`, `docs/BEER_LEAGUE.md`, `docs/CHIRP.md`,
`steam/store_page.md`, `assets/audio/music/soundtrack.json`. If the code and the
owner's notes disagree, **ask the owner**.

## Game facts (verified; use only these, never invent features)

- Fun, arcade-leaning sim of recreational slowpitch softball: the beer league, not the pros.
- Built in Godot; runs on modest PCs (Graphics: Auto starts on Low on integrated
  graphics and steps down to hold 60 fps). PC (Windows 10/11 64-bit). 1–2 players on
  one PC. Controller recommended (Xbox, PlayStation, Switch Pro); mouse + keyboard supported.
- **Exactly two rule sets: 12-inch slowpitch and Chicago 16-inch.** Each has a men's
  league and a co-ed league. **Never name a rules organization** (no ASA, USA Softball,
  USSSA or anything else). The owner chose "no org names" on 2026-12-21.
  - 12": optic-yellow 12" ball, gloves, 70 ft bases, 6–14 ft legal arc, every count
    starts 1–1, foul with two strikes is out, ump calls illegal arcs in the air
    ("High!"/"Low!"; misses ~3 in 10), two home runs per team at the fenced field.
  - 16": big white 16" ball that dies off the bat (strongest hitters top out in the high
    80s mph) and goes soft as the game goes on ("gone to mush"), 60 ft bases, no gloves,
    barehanded catches can dislocate a finger.
- Settings: innings, home run limit, run rule, league time limit; Chirps and Drinking
  can each be turned off.
- Modes: Play Now, Season (the Shirt Game; champions get t-shirts), Career, Home Run
  Derby, Train Your Eye (5 pitch-recognition drills × 10 levels), Practice, Two Players.
- Three swings: baseball (uppercut, fly balls, home runs), cut (short and level, line
  drives that stay low), judy (inside-out push the other way).
- Chirps between pitches (rattle or fire up; warnings → ejections → forfeit; benches
  clear). Support your teammates. A 24-can cooler per bench (loose → buzzed → sloppy;
  the park district can confiscate it). Nobody is shown drinking on the field.
- **Career mode** (rec-league scrub to legend): create a player → indy free agent
  (sign up at 1 a.m.; volunteer captain named Gary) → recruited (offers; "the Stepdads
  just need someone who can drive") → captain (lineup, sign a free agent, sponsor bar,
  league fee) → Legend: jersey over the taps and team photo on the back wall of a
  dive bar = the Beer League Hall of Fame. Training points, Social Cred, bar-night
  choices (stay for pitchers, one and done, batting cages, karaoke), events (missing
  ball bag, a dog in left field), spring/summer/fall seasons plus winter. A sober career
  reaches Legend at the same pace.
- **The parks: seven real Chicago fields**, rebuilt from map data, lidar and game
  video, picked from a map of the city. Name the park/field, **never a neighborhood,
  never "North Side"** (or any "side"):
  Clarendon Park North Field (night, fences 221–306 ft, 2-HR limit), Hamlin Park NW
  (night, open), Lincoln Park South Field 5 (day, big lawn), Stanton Park (day),
  Humboldt Park Field 3 (7:30 pm golden hour, lagoon behind the backstop), Grant Park
  Diamond 13 (dusk, skyline over center field, 16-inch diamond, no lights), Washington
  Park Diamond 17 (2 pm, grass infield, lawn ~2,000 ft past left). Every field but
  Clarendon has no fence. "The Beloved Blue" (a much-loved real umpire, he/him) calls
  games at Lincoln Park and Stanton in his recorded voice. Never use his real name.
- Original soundtrack: 37 songs by **The Duck Boys** on three albums (Homecomin9,
  Patchwork Peacocks, Duck Boys Anthems; label Ducks Fly Together). Plays on menus and
  between innings, and during at-bats from a Bluetooth speaker on the cooler.
- Made by one dev who manages a rec slowpitch team in Chicago. Swings and fielding
  animated from real game video; bench shouts and umpire calls recorded at real games.
  Don't name the dev or connect the dev to a specific team unless the owner says so.
- Real teams appear in the game and trailer (Duck Boys, Patchwork Peacocks, Ohio Elite,
  Rage Against the Pitching Machine, ...). Don't name real bars or businesses (the
  postgame easter egg stays a surprise: "pizza and pitchers, win then hit the bar").
- Joke the trailer and guide use: "The best rec league softball game of the decade."
  (My mom, very unbiased critic.)
- The PDF game guide (v0.29.14) is **NOT published** (it says "North Side", names
  neighborhoods and lists only 4 fields). Don't publish it until the owner confirms.

## Stack and layout

Plain static site, no framework. `npm run build` (`build.mjs`) renders `src/` → `dist/`.

```
site.config.json      siteUrl, buttondownUsername (the ONE place), launch text, analyticsToken, share text
build.mjs             templating ({{var}}, <!-- include x.html a="b" -->), devlog, sitemap, RSS
src/index.html        the single landing page (hero, review, games, career, parks, gallery, soundtrack, about, final CTA)
src/_partials/        head (SEO/OG), header, footer, sprite (SVG patch logo + icons), signup (the form)
src/_templates/       devlog index + post layouts
src/thanks/           /thanks/ (noindex): the conversion page
src/404.html, robots.txt, site.webmanifest, _headers (security + cache), _redirects
src/css/site.css      one stylesheet; src/js/site.js one script (no deps)
src/fonts/            self-hosted Barlow, Barlow Condensed (OFL), Yellowtail (Apache 2.0)
src/media/            optimized video, gallery stills, audio clips, covers (committed)
src/img/              og.jpg (1200x630), favicons, PWA icons (made by tools/make-images.mjs)
devlog/*.md           devlog posts
tools/                check.mjs, smoke.mjs, make-media.sh, make-images.mjs, porkbun.mjs
assets/               owner's large originals (gitignored; never commit them)
```

An unknown `{{var}}` fails the build. CSS/JS URLs carry a content hash (`?v=`) and are
cached immutable; media/img are cached 7 days. If you replace a media file in place,
rename it (or accept a week of stale caches).

### Signup (most important)

- Real `<form>` POSTing to `https://buttondown.com/api/emails/embed-subscribe/beerleaguelegends`
  with `email`, `embed=1` and optional `tag` (radio: `plays-12-inch`, `plays-16-inch`,
  `plays-both`, `plays-neither`). No API keys anywhere on the client.
- Buttondown's docs say the endpoint must be a form action, **not** `fetch`, because
  subscribers may need to follow its response (CAPTCHA / validation), and its
  response is `X-Frame-Options: DENY`. So JS validates inline (including typo
  suggestions like gmial.com), then lets the browser submit into a popup/new tab, and
  swaps our form for "You're on deck, confirm your email" plus the share prompt (Web
  Share API, copy-link fallback). Without JS the form posts straight to Buttondown.
- Conversion tracking: Cloudflare Web Analytics has no custom events, so after a valid
  submit the page `history.pushState`s to `/thanks/` (the beacon counts History API
  navigations as page views). **Signup submissions = page views of `/thanks/`.**
  `/thanks/` is also a real page.
- Repeat the CTA. Every page with content gets the signup partial
  (`<!-- include signup.html id="unique-id" variant="..." -->`; ids must be unique per page).
- `tools/smoke.mjs` maps buttondown.com to a dead port, so tests never add subscribers.
  Never submit test signups to the real list.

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

- `bash tools/make-media.sh [hero|trailer|stills|audio]` rebuilds everything from
  `assets/Beer League Legends Trailer v3.mp4` (1080x1350, 72 s; gameplay in the top
  1080x1080, captions in the band below) and, for audio, reads the game repo's
  soundtrack (read-only).
  - Hero loop: ~11 s montage, muted, square crop, 720 and 480 px, WebM + MP4 (~0.5–1.4 MB).
    JS picks the size, starts it after `load`, pauses it offscreen or for reduced motion
    and Save-Data, and it has a pause button.
  - Trailer: click-to-play `trailer.mp4` (18 MB; the Workers static-asset per-file limit is 25 MiB).
  - Gallery: 8 square stills, 1080 + 540 WebP. Audio: three 30 s MP3 clips + covers.
- `node tools/make-images.mjs` renders `src/img/og.jpg` and the icons via headless
  Edge/Chrome (needs `build-tmp/og-still.jpg` from the `stills` step).
- Use only assets the owner puts in `/assets` (plus the soundtrack clips above).
  Commit only optimized versions.

## Design

Funny, warm, self-aware. Retro sports broadcast / vintage ballpark: chalk lines,
scoreboard type (Barlow Condensed), a jersey-script wordmark (Yellowtail), a
jersey-patch logo (SVG `#patch` in the sprite), warm stadium-light amber on a dark,
warm background. Dark by default. Not esports neon. Mobile first (visitors come from
team group chats): the signup must sit above the fold on a 390x844 phone.
Colors live in CSS custom properties at the top of `site.css`.

## Infrastructure

- GitHub: `nnorton/beer-league-legends-site` (public). Push to `main` to deploy.
- Hosting: **Cloudflare Workers with static assets** (not Pages: Cloudflare's dashboard
  steers new Git sites to Workers). `wrangler.jsonc` defines the assets-only Worker
  `beer-league-legends-site` (serves `dist/`, `404.html` for misses, auto trailing slash).
  No Worker script, so requests are free and unlimited. Workers applies `_headers` and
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
  The zone is on Cloudflare (nameservers set at Porkbun). Its MX/SPF records point at
  Porkbun email forwarding; keep them. `beerleaguelegends.net` stays on **Porkbun**
  nameservers and URL-forwards (301, wildcard) to `https://playbeerleaguelegends.com` at Porkbun.
- The wrangler OAuth token can deploy Workers and custom domains and read zones, but it
  cannot edit DNS records, rules or Web Analytics: those are dashboard steps for the owner.
- Analytics: Cloudflare Web Analytics on the zone's automatic setup (Web Analytics > Add a
  site > the hostname). If the beacon (`static.cloudflareinsights.com/beacon.min.js`) is not in
  the served HTML, put the site token in `analyticsToken` in `site.config.json` and the build
  adds the snippet. Don't set `Cache-Control: no-transform` on HTML (it blocks auto-injection).
- Porkbun API: `node tools/porkbun.mjs <endpoint> [json]` reads `PORKBUN_API_KEY` /
  `PORKBUN_SECRET_KEY` from the environment. **Never print, log or write these keys
  anywhere.** Each domain needs "API Access" enabled at Porkbun.
- Buttondown username: `beerleaguelegends` (only in `site.config.json`).

## Conventions

- Keep `npm run check` and `npm run smoke` green. `check.mjs` bans copy terms (North
  Side, neighborhoods, rule-set orgs, real bar names). Extend the list, don't loosen it.
- Accessibility: alt text on every image, labels on every input, visible focus,
  reduced motion respected, nothing autoplays with sound.
- Keep the page light: lazy-load below-the-fold images, `preload="none"` on audio and
  trailer, no third-party scripts except the Cloudflare beacon.
- Don't use the owner's personal details (name, email) on the site or in commits
  beyond what git config already does.
