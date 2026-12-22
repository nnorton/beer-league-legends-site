# Security

This repository is the marketing site for Beer League Legends (playbeerleaguelegends.com):
static pages plus a small Cloudflare Worker for the signup, feedback and team forms.

## Reporting a vulnerability

Please report security problems privately: open the **Security** tab of this repository and
click **Report a vulnerability**. Don't open a public issue. You'll get a reply as soon as
the report has been looked at.

Useful to include: the URL or file, what you did, what happened, and what an attacker could
gain. Please don't test against other people's data, run automated scanners at volume, or
try denial of service.

## What's in place

- Strict security headers on every page (Content-Security-Policy with no inline code, HSTS,
  framing, referrer and permissions policies); the build fails if a page would break the policy.
- Form endpoints accept same-site posts only, cap body size and content type, and are
  rate-limited per visitor. Secrets live only in Cloudflare Worker secrets, never in the repo.
- Secret scanning with push protection, Dependabot alerts and security updates, and a
  protected `main` branch.
