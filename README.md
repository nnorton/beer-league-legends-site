# playbeerleaguelegends.com

Marketing site for **Beer League Legends**, the slowpitch softball game for the beer
league, not the pros. Coming February 2027.

Static HTML/CSS/JS with a small Node build (`build.mjs`). Hosted on Cloudflare Workers
(static assets); every push to `main` deploys through Workers Builds.

```bash
npm install
npm run check     # build + link, size and copy checks
npm run dev       # build + wrangler dev on http://127.0.0.1:8788
npm run smoke     # browser smoke test against the dev server
```

Devlog posts are markdown files in `devlog/`. See `CLAUDE.md` for how everything fits
together.

Fonts: Barlow and Barlow Condensed (SIL OFL 1.1), Yellowtail (Apache 2.0); licenses in
`src/fonts/`.
