# TODO: what Claude needs from the owner

Most urgent first. Claude keeps this file current; tick items off by telling Claude they're done.

Done: domains, HTTPS certificate, `www` and `beerleaguelegends.net` redirects, GitHub
auto-deploys (Workers Builds), Web Analytics site added, the feedback database.

## 0. Email alerts: two DNS records to fix (2 minutes)

Done 2026-12-21: the dashboard (https://playbeerleaguelegends.com/admin/, username `admin`,
password from Claude in chat) and email alerts to your verified address through Cloudflare
Email Routing. The domain's mail (MX) records now point at Cloudflare.

- [ ] **Fix the sender (SPF) record**, so alerts don't land in spam. Cloudflare >
      **playbeerleaguelegends.com** > **DNS** > **Records** > the **TXT** record
      `v=spf1 include:_spf.porkbun.com ~all` > **Edit** > change the content to
      `v=spf1 include:_spf.mx.cloudflare.net ~all` > **Save**. (Or, if **Email Routing**
      shows a "misconfigured" warning with a fix button, use that.)
- [ ] **Add a DMARC record:** same DNS page > **Add record** > Type **TXT**, Name `_dmarc`,
      Content `v=DMARC1; p=none` > **Save**. (DKIM is already there; Cloudflare added it.)
- [ ] **Gmail:** if an alert landed in Spam, open it and click **Not spam**. Then search
      `from:notify@playbeerleaguelegends.com` > filter icon > **Create filter** > tick
      **Never send it to Spam** > **Create filter**.
- [ ] Tell Claude when the records are in; Claude checks them and sends a test alert.
- [ ] Later, before the first newsletter: set up a custom sending domain in Buttondown so
      newsletters come from playbeerleaguelegends.com (a few DNS records; Claude walks you through it).

## 1. Buttondown

Signups work (2026-12-21): the newsletter accepts subscribers, it's renamed "Beer League
Legends Updates", the API key is a Cloudflare **Secret**, and a real signup with your
address through the live site came back "You're subscribed" with no popup and no
confirmation email.

- [ ] **Check the "From" name:** Buttondown > **Settings > General** > **Author** should
      say `Beer League Legends` (it's the sender name on every email).
- [ ] **Send yourself a test email:** Buttondown > **Emails** > **New email** > write a
      line > **Preview** > **Send draft** (or "Send test") to yourself.
- If you ever replace the API key: Cloudflare > Workers & Pages > `beer-league-legends-site` >
  Settings > Variables and Secrets > `BUTTONDOWN_API_KEY`, type **Secret** (a "Text"
  variable is deleted by the next deploy). Never put it in `wrangler.jsonc`: that file is public.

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
- [ ] **Minimum TLS 1.2** (same page): **Minimum TLS Version** > **TLS 1.2**. Turns off
      outdated encryption. Not urgent (asked 2026-12-22; owner busy that night).
- [ ] **Web Analytics token:** Cloudflare isn't adding the analytics script by itself
      (common for Workers sites). Account home > **Analytics & Logs** > **Web Analytics** >
      `playbeerleaguelegends.com` > **Manage site** > copy the token from the JS snippet
      (`"token": "..."`; it's public, fine to paste in chat). Claude adds it and the
      `/thanks/` signup count starts working.

## Content decisions

- [ ] **Game guide PDF:** not published (it says "North Side", names neighborhoods and
      lists 4 fields). Send an updated version if you want it offered as a download.
- [ ] **About section:** want your name and/or a photo there? Want the site to say the
      Duck Boys are your team? It's currently anonymous ("one developer who manages a rec
      slowpitch team in Chicago").
- [ ] **Screenshots of the new fields:** the site now lists all 16 parks (game 0.55.1),
      but the gallery and trailer still show the first few. If you want the new ones on the
      page (Union Park with the 'L', Eckhart under the lights, the suburban fields), put
      stills or a new trailer cut in `assets/` and Claude makes the web versions.
- [ ] **Store/wishlist link:** when there's a Steam (or other) page, send the URL for a
      Wishlist button.
- [ ] **Contact:** an email address for press/contact in the footer? (None shown now.)

Resolved: the official crest logo and game look (taken from the game's own branding),
the soundtrack (the game's own album first, six clips, links to the album and The Duck Boys on Spotify).
