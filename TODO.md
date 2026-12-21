# TODO: what Claude needs from the owner

Most urgent first. Claude keeps this file current; tick items off by telling Claude they're done.

Done: domains, HTTPS certificate, `www` and `beerleaguelegends.net` redirects, GitHub
auto-deploys (Workers Builds), Web Analytics site added, the feedback database.

## 0. Email alerts for suggestions and team signups (2 minutes)

The dashboard is live: https://playbeerleaguelegends.com/admin/ (username `admin`; Claude gave
you the password in chat; keep it in your password manager). Email alerts are built and
waiting on one Cloudflare setting that Claude's login can't change:

- [ ] Cloudflare > click **playbeerleaguelegends.com** > **Email** > **Email Routing** >
      **Get started** (or **Enable Email Routing**).
- [ ] If it asks to create a custom address, you can skip it. When it shows DNS records,
      click **Add records and enable**. It replaces the old Porkbun mail (MX) records for this
      domain. Nothing uses them yet.
- [ ] **Destination addresses** tab > **Add destination address** > the email that should
      get alerts > open the verification email and click the link.
- [ ] Tell Claude which address you verified. Claude points the alerts at it and sends a test.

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
- [ ] **Minimum specs** on the site come from the guide and are marked "may change before
      launch". Confirm them on real hardware when you can.
- [ ] **Store/wishlist link:** when there's a Steam (or other) page, send the URL for a
      Wishlist button.
- [ ] **Contact:** an email address for press/contact in the footer? (None shown now.)

Resolved: the official crest logo and game look (taken from the game's own branding),
the soundtrack (three clips plus a link to The Duck Boys on Spotify).
