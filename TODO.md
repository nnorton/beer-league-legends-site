# TODO: what Claude needs from the owner

Most urgent first. Claude keeps this file current; tick items off by telling Claude they're done.

## Blocking launch of the real domain

### 1. Porkbun: turn on API access (about 2 minutes)
- [ ] porkbun.com > log in > **Account > Domain Management**.
- [ ] On the `playbeerleaguelegends.com` row click **Details** and switch **API Access** on.
- [ ] Do the same for `beerleaguelegends.net`.
      (Shortcut: https://porkbun.com/account/api > "Opt in all domains".)
- [ ] While you're in Details for `playbeerleaguelegends.com`, make sure **DNSSEC** is off
      (it is by default). Claude sets the nameservers and the .net forwarding by API.

### 2. Cloudflare: add the domain (about 3 minutes)
- [ ] dash.cloudflare.com > Account home > **+ Add** (top right) > **Connect a domain**
      (may be labeled "Onboard a domain").
- [ ] Enter `playbeerleaguelegends.com`, keep the quick DNS scan, **Continue**.
- [ ] Pick the **Free** plan > **Continue**.
- [ ] On the DNS review screen, **delete any records the scan imported for `@`, `www` or `*`**
      (Porkbun parking records) so Pages can create its own. Continue.
- [ ] Stop when it shows the two Cloudflare nameservers. You don't need to copy them;
      Claude reads them by API and sets them at Porkbun.

### 3. Cloudflare Pages: connect the GitHub repo (about 3 minutes)
- [ ] Left sidebar **Workers & Pages** (under Compute) > **Create application** >
      at the bottom, **Looking to deploy Pages? Get started** (or the **Pages** tab) >
      **Import an existing Git repository** > **Get started**.
- [ ] **GitHub** > **Connect GitHub** > authorize "Cloudflare Workers and Pages" > install it on
      **nnorton** > **Only select repositories** > `beer-league-legends-site` > **Install & Authorize**.
- [ ] Back in Cloudflare pick `nnorton/beer-league-legends-site` > **Begin setup** and enter exactly:
      - Project name: `beer-league-legends-site`
      - Production branch: `main`
      - Framework preset: **None**
      - Build command: `npm run build`
      - Build output directory: `dist`
      - Root directory: (leave blank). No environment variables needed (`.node-version` pins Node 22).
- [ ] **Save and Deploy**. When it says Success the site is live at
      https://beer-league-legends-site.pages.dev.

### 4. Custom domains (about 1 minute; after step 2)
- [ ] Workers & Pages > `beer-league-legends-site` > **Custom domains** tab >
      **Set up a custom domain** > `playbeerleaguelegends.com` > **Continue** > **Activate domain**.
- [ ] Again for `www.playbeerleaguelegends.com`. Both may say "pending" until the
      nameservers switch. That's expected.

### 5. Web Analytics (30 seconds)
- [ ] Workers & Pages > `beer-league-legends-site` > **Metrics** tab > Web Analytics > **Enable**.
      Claude pushes a deploy afterwards so the beacon is injected. The key conversion is
      page views of `/thanks/`.

### 6. www redirects to the apex (about 1 minute)
- [ ] Cloudflare > `playbeerleaguelegends.com` > **Rules** > **Overview** > **Templates** >
      **Redirect from WWW to Root** > **Create a rule** > check that it targets
      `https://playbeerleaguelegends.com` and preserves path and query string, status 301 > **Deploy**.
- [ ] No template? **Create rule > Redirect Rule**: name `www to apex`; *If incoming
      requests match*: Custom filter, Field **Hostname**, Operator **equals**,
      Value `www.playbeerleaguelegends.com`; *Then*: Type **Dynamic**, Expression
      `concat("https://playbeerleaguelegends.com", http.request.uri.path)`, Status **301**,
      **Preserve query string** on > **Deploy**.

Then tell Claude "Cloudflare and Porkbun done" and Claude takes it from there: nameservers,
.net forwarding, a deploy, and HTTPS checks on the real domain.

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
