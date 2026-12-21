# TODO: what Claude needs from the owner

Most urgent first. Claude keeps this file current; tick items off by telling Claude they're done.

## Blocking launch of the real domain

Done already: Porkbun API access, the Cloudflare zone for `playbeerleaguelegends.com`
(active, nameservers set), and `beerleaguelegends.net` forwarding (back on Porkbun
nameservers with a 301 to the site). Hosting moved from Pages to **Workers**, so the
old Pages steps are gone.

### 1. Verify your Cloudflare email (1 minute; this is what hid the Pages option)
- [ ] Cloudflare blocks Workers **and** Pages until the account email is verified
      (API error 10034). Search your inbox for the email from Cloudflare titled
      "Verify your email address" (check spam), click its link.
- [ ] No email? In the dashboard click the profile icon (top right) > **My Profile**, or use
      the yellow "verify your email" banner, and choose **Resend verification email**.
- [ ] Tell Claude "verified". Claude then deploys the site to `playbeerleaguelegends.com`
      and the `www` redirect from the command line.

### 2. Connect GitHub for auto-deploys (2 minutes; after Claude's deploy)
- [ ] dash.cloudflare.com > **Workers & Pages** > click `beer-league-legends-site` >
      **Settings** tab > **Build** (or "Builds") > **Connect**.
- [ ] **GitHub** > authorize "Cloudflare Workers and Pages" > install it on **nnorton** >
      **Only select repositories** > `beer-league-legends-site` > **Install & Authorize**.
- [ ] Pick repository `nnorton/beer-league-legends-site` and enter:
      - Branch: `main`
      - Build command: `npm run build`
      - Deploy command: `npx wrangler deploy` (the default; leave it)
      - Root directory / path: leave blank. Leave "builds for non-production branches" off.
- [ ] **Connect** (or **Save**). Tell Claude, who pushes a commit to prove it auto-deploys.

### 3. Web Analytics (1 minute; any time)
- [ ] Account home > **Analytics & Logs** > **Web Analytics** > **Add a site** > pick
      `playbeerleaguelegends.com` from the dropdown > **Done**. Leave "automatic setup" on.
      The key conversion is page views of `/thanks/`. If Claude finds the beacon isn't being
      injected, Claude will ask for the site token from **Manage site**.

### 4. Optional tidy-up
- [ ] Cloudflare > `playbeerleaguelegends.com` > **DNS** > **Records**: delete the `*` CNAME
      pointing at `uixie.porkbun.com` (leftover Porkbun parking; it makes made-up
      subdomains show a parking page). **Keep** the MX and TXT records: they run Porkbun
      email forwarding.

## Email list (Buttondown)

- [ ] Do one real test signup with your own email from the live site, and confirm the
      confirmation email arrives and the tag shows on the subscriber.
- [ ] Check that tags work on your plan (Buttondown's tags page marks them as a paid
      feature). If they don't, tell Claude and the "What do you play?" answer will go into
      subscriber metadata instead.
- [ ] Optional: customize Buttondown's confirmation email so it matches the site's voice.

## Content decisions

- [ ] **Logo:** drop the official crest logo (the one in the trailer) into `/assets` as a
      transparent PNG or SVG. The site currently uses a stand-in jersey-patch mark.
- [ ] **Game guide PDF:** not published (it says "North Side", names neighborhoods and
      lists 4 fields). Send an updated version if you want it offered as a download.
- [ ] **About section:** want your name and/or a photo there? Want the site to say the
      Duck Boys are your team? It's currently anonymous ("one developer who manages a rec
      slowpitch team in Chicago").
- [ ] **Soundtrack teaser:** three 30-second clips (Swing Hard, Let's Play Ball, Rise Under
      Neon Skies), credited to The Duck Boys. Confirm the picks and the credit, or name others.
- [ ] **Minimum specs** on the site come from the guide and are marked "may change before
      launch". Confirm them on real hardware when you can.
- [ ] **Store/wishlist link:** when there's a Steam (or other) page, send the URL for a
      Wishlist button.
- [ ] **Contact:** an email address for press/contact in the footer? (None shown now.)
