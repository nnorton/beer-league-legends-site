# TODO: what Claude needs from the owner

Most urgent first. Claude keeps this file current; tick items off by telling Claude they're done.

## Blocking launch of the real domain

- [ ] **Porkbun: turn on API access for both domains.** Porkbun > Domain Management >
      `playbeerleaguelegends.com` > Details > **API Access: ON**. Repeat for
      `beerleaguelegends.net`. (Or Account > API Access > "Opt in all domains".)
      Claude then sets the nameservers and the .net forwarding by API.
- [ ] **Cloudflare dashboard (Git integration has no CLI or API path):** follow the
      click-by-click steps Claude gave in chat. Add the `playbeerleaguelegends.com`
      zone, create the Pages project from GitHub, add both custom domains, enable Web
      Analytics, and add the www → apex redirect rule.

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
