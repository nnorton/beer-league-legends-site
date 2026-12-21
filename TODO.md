# TODO: what Claude needs from the owner

Most urgent first. Claude keeps this file current; tick items off by telling Claude they're done.

Done: domains, HTTPS certificate, `www` and `beerleaguelegends.net` redirects, GitHub
auto-deploys (Workers Builds), Web Analytics site added, the feedback database.

## 1. Buttondown: make signups work (urgent: the list can't grow until this is done)

Right now Buttondown answers every signup with "This newsletter is not currently accepting
new subscribers." The site is ready for the new flow (no popup, no confirmation email,
"You're subscribed" on the page); it needs a Buttondown API key to switch on.

- [ ] **Open the newsletter to subscribers.** Log in at buttondown.com.
      - If there's a banner asking you to confirm your email address, click the link in
        that email first.
      - **Settings > Subscribing** (buttondown.com/settings/subscribing): if "Private mode"
        (or anything like "don't accept new subscribers") is on, turn it **off** and save.
      - If a banner says the newsletter is **under review** or **paused**, email
        concierge@buttondown.com: "Please enable new subscribers for my newsletter
        beerleaguelegends; it collects signups for a video game launching February 2027
        from my own site, playbeerleaguelegends.com."
- [ ] **Rename it from "My Awesome Newsletter".** **Settings > General**
      (buttondown.com/settings/general, sometimes labeled "Basics"):
      - Name: `Beer League Legends`
      - Author (the "From" name on every email): `Beer League Legends`
      - Description: `Launch-day news for Beer League Legends, the slowpitch softball game for the beer league. Coming February 2027.`
      - Save.
- [ ] **Create an API key.** **API > Keys** (buttondown.com/keys) > create a key. If it asks
      for permissions, give it **Subscribers: write** and nothing else. Copy the key.
      Don't paste it into chat, email or the repo.
- [ ] **Give the key to the site (Cloudflare, about 1 minute).** dash.cloudflare.com >
      **Workers & Pages** > `beer-league-legends-site` > **Settings** > **Variables and
      Secrets** > **+ Add**:
      - Type: **Secret**
      - Variable name: `BUTTONDOWN_API_KEY` (exactly this)
      - Value: paste the key
      - **Deploy** (or Save). It takes effect right away and survives future deploys.
- [ ] Tell Claude "Buttondown done". Claude signs up your address through the live site
      (as you asked) and checks that it shows as an active subscriber with no confirmation email.
- [ ] **Send yourself a test email:** Buttondown > **Emails** > **New email** > write a
      line > **Preview** > **Send draft** (or "Send test") to yourself.

Good to know:
- Skipping the confirmation email is per subscriber through the API, which is how the site
  now signs people up. Buttondown won't switch double opt-in off for the whole newsletter
  on plain signup forms, and you don't need it to.
- Without confirmation, typos and fake addresses can land on the list. The site catches
  common typos (gmial.com), limits each visitor to 10 signups an hour, and passes the
  visitor's IP to Buttondown's spam firewall. Anything it can't handle goes to Buttondown's
  own form, which still asks for confirmation, so a signup is never lost.
- Buttondown limits new API signups to about 100 a day at first (it rises over time).
  Past that, extra people get the confirm-by-email form. If you expect a big day (trailer
  drop, launch), ask concierge@buttondown.com to raise it.

## 2. Cloudflare: two settings didn't stick

- [ ] **Always Use HTTPS:** `http://playbeerleaguelegends.com` still serves the page
      instead of redirecting. Cloudflare > `playbeerleaguelegends.com` > **SSL/TLS** >
      **Edge Certificates** > scroll to **Always Use HTTPS** > **On**. (Make sure you're in
      the `playbeerleaguelegends.com` zone, not the account home.)
- [ ] **Web Analytics token:** Cloudflare isn't adding the analytics script by itself
      (common for Workers sites). Account home > **Analytics & Logs** > **Web Analytics** >
      `playbeerleaguelegends.com` > **Manage site** > copy the token from the JS snippet
      (`"token": "..."`; it's public, fine to paste in chat). Claude adds it and the
      `/thanks/` signup count starts working.

## Content decisions

- [ ] **16-inch bases:** the site now says 70 ft for both rule sets, as you said. The
      game repo's 16-inch doc and its test still say 60 ft. Worth a look in the game.
- [ ] **Game guide PDF:** not published (it says "North Side", names neighborhoods and
      lists 4 fields). Send an updated version if you want it offered as a download.
- [ ] **About section:** want your name and/or a photo there? Want the site to say the
      Duck Boys are your team? It's currently anonymous ("one developer who manages a rec
      slowpitch team in Chicago").
- [ ] **Minimum specs** on the site come from the guide and are marked "may change before
      launch". Confirm them on real hardware when you can.
- [ ] **Store/wishlist link:** when there's a Steam (or other) page, send the URL for a
      Wishlist button.
- [ ] **Contact:** an email address for press/contact in the footer? (None shown now.)

Resolved: the official crest logo and game look (taken from the game's own branding),
the soundtrack (three clips plus a link to The Duck Boys on Spotify).
