# TODO: what Claude needs from the owner

Most urgent first. Claude keeps this file current; tick items off by telling Claude they're done.

Done: domains, HTTPS certificate, `www` and `beerleaguelegends.net` redirects, GitHub
auto-deploys (Workers Builds), Web Analytics site added, the feedback database.

## 0. Email alerts

Done 2026-12-29: the domain's mailboxes are at Proton, and the site's alerts go out through
Cloudflare Email Sending, which has its own DNS records and leaves Proton's alone.
Please don't turn on **Email Routing** in Cloudflare: it would take incoming mail away from Proton.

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

## 2. Cloudflare settings

- [x] **Always Use HTTPS:** on since 2027-01-02.
- [ ] **Minimum TLS 1.2:** Cloudflare > `playbeerleaguelegends.com` > **SSL/TLS** >
      **Edge Certificates** > **Minimum TLS Version** > **TLS 1.2**. Turns off
      outdated encryption. Not urgent (asked 2026-12-22; owner busy that night).
- [x] **Web Analytics token:** not needed. Cloudflare adds its script by itself (seen on the live page 2027-01-02).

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
