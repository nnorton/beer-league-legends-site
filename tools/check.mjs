#!/usr/bin/env node
// Post-build checks on dist/. Run with `npm run check` (builds first).
// Fails (exit 1) on: broken local links/assets, files over Cloudflare's 25 MiB static-asset
// limit, signup forms not pointing at Buttondown, banned copy, missing SEO basics.

import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const config = JSON.parse(await readFile(path.join(ROOT, "site.config.json"), "utf8"));
const errors = [];
const warnings = [];

// Owner rules (see CLAUDE.md): no North Side, no neighborhoods, no rule-set
// organizations, only two rule sets, no base distances, no real bars or businesses (the big-league
// ballpark by Armour Square stays unnamed), no suburb's town. Park names like "Lincoln Park" are
// allowed. The Beloved Blue has no name in the game any more (0.62.9).
const BANNED = [
  /north\s*side/i, /south\s*side/i, /west\s*side/i, /\bUSSSA\b/i, /USA\s*Softball/i, /\bASA\b/, /\bNSA\b/, /\bISA\b/,
  /\bUptown\b/i, /Roscoe Village/i, /Old Town/i, /Lakeview/i, /Wrigleyville/i, /Hyde Park/i, /Andersonville/i,
  /Buena Park/i, /Logan Square/i, /Wicker Park/i, /Bucktown/i, /Edgewater/i, /Rogers Park/i, /\bthe Loop\b/i,
  /Pilsen/i, /Bridgeport/i, /Lincoln Square/i, /West Town/i, /West Loop/i, /Noble Square/i, /Canaryville/i, /Wrigley/i,
  /Far North/i, /Near North/i, /Lower West/i, /Archer Heights/i,
  /Mount Prospect/i, /Carol Stream/i, /Warrenville/i, /Beloved Blue/i,
  /Michael's/i, /Shelli/i, /White Sox/i, /\bSox\b/i, /\bCubs\b/i, /Willis Tower/i, /Boniface/i, /Lorem ipsum/i, /TODO/,
  /\bGodot\b/i, /\bVulkan\b/i, /integrated graphics/i, /\b\d+\s*fps\b/i, /\b\d+\s*GB\b/, /dual-core/i, /Intel UHD/i, /minimum specs/i, /Windows 1[01]/i,
  // no team counts (owner, 2026-12-22: the number of teams is in flight)
  /\b(\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|twenty|thirty|forty|fifty)(-\w+)?\s+(men's\s+|co-ed\s+|local\s+|real\s+|new\s+)?teams\b/i,
  /\bteams so far\b/i,
  // playoffs and the Shirt Game are fine, but not the format (owner, 2026-12-23: it may expand)
  /semi-?final/i, /quarter-?final/i, /\btop (two|four|eight|2|4|8)\b/i, /\bsix[- ]games?\b/i,
  /\bclinchers?\b/i, // Rawlings' registered trademark for softballs, so never a name for the game
  /<dt>\s*Bases\s*<\/dt>/i, /\b\d{2}\s*-?\s*(ft|feet|foot|')\.?\s*(base|bases|basepaths?)\b/i, /\bbases?\s*(are|at)?\s*\d{2}\s*(ft|feet)\b/i,
];
const MAX_FILE = 25 * 1024 * 1024;
const WARN_FILE = 10 * 1024 * 1024;

async function walk(dir) {
  const out = [];
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}
const exists = async (p) => !!(await stat(p).catch(() => null));

const files = await walk(DIST);
let total = 0;
for (const f of files) {
  const { size } = await stat(f);
  total += size;
  const rel = path.relative(DIST, f);
  if (size > MAX_FILE) errors.push(`${rel} is ${(size / 1048576).toFixed(1)} MiB (Cloudflare limit is 25 MiB)`);
  else if (size > WARN_FILE) warnings.push(`${rel} is ${(size / 1048576).toFixed(1)} MiB`);
}
if (files.length > 20000) errors.push(`${files.length} files (Cloudflare free limit is 20,000)`);

async function resolveLocal(fromFile, ref) {
  let u = ref.split("#")[0].split("?")[0];
  if (!u) return true;
  u = decodeURI(u);
  const base = u.startsWith("/") ? DIST : path.dirname(fromFile);
  let target = path.join(base, u);
  if (u.endsWith("/")) target = path.join(target, "index.html");
  if (await exists(target)) return true;
  if (!path.extname(target) && (await exists(path.join(target, "index.html")))) return true;
  return false;
}

const redirects = (await readFile(path.join(DIST, "_redirects"), "utf8").catch(() => ""))
  .split("\n").map((l) => l.trim().split(/\s+/)[0]).filter(Boolean);

const sitemap = await readFile(path.join(DIST, "sitemap.xml"), "utf8").catch(() => "");
const seenTitles = new Map();
for (const f of files.filter((f) => f.endsWith(".html"))) {
  const rel = path.relative(DIST, f);
  const html = await readFile(f, "utf8");

  // local references
  const refs = [];
  for (const m of html.matchAll(/\s(?:href|src|poster|data-src[\w-]*|data-video|data-poster)="([^"]+)"/g)) refs.push(m[1]);
  for (const m of html.matchAll(/\ssrcset="([^"]+)"/g)) m[1].split(",").forEach((s) => refs.push(s.trim().split(/\s+/)[0]));
  for (const ref of refs) {
    if (/^(https?:|mailto:|tel:|sms:|data:|#|javascript:)/.test(ref) || ref.startsWith("//")) continue;
    if (redirects.includes(ref)) continue;
    if (!(await resolveLocal(f, ref))) errors.push(`${rel}: broken reference ${ref}`);
  }
  for (const m of html.matchAll(/content="(https:\/\/playbeerleaguelegends\.com\/[^"]+\.(?:jpg|png|webp))"/g)) {
    const local = m[1].replace(config.siteUrl, "");
    if (!(await resolveLocal(f, local))) errors.push(`${rel}: meta image missing ${local}`);
  }

  // signup forms
  for (const m of html.matchAll(/<form[^>]*class="[^"]*js-signup[^"]*"[^>]*>/g)) {
    if (!m[0].includes(`embed-subscribe/${config.buttondownUsername}"`)) errors.push(`${rel}: signup form action is not Buttondown/${config.buttondownUsername}`);
    if (!/method="post"/.test(m[0])) errors.push(`${rel}: signup form must POST`);
  }
  // signup forms carry only the email (+ embed). Extra questions belong in the optional
  // feedback form after signup: every field before the button costs signups.
  for (const m of html.matchAll(/<form[^>]*js-signup[^>]*>([\s\S]*?)<\/form>/g)) {
    const names = [...m[1].matchAll(/name="([^"]+)"/g)].map((x) => x[1]).filter((n) => !["email", "embed"].includes(n));
    if (names.length) errors.push(`${rel}: signup form has extra fields (${[...new Set(names)].join(", ")}); keep it to email only`);
  }
  // feedback forms post to our Worker
  for (const m of html.matchAll(/<form[^>]*js-feedback[^>]*>/g)) {
    if (!/action="\/api\/feedback"/.test(m[0]) || !/method="post"/.test(m[0])) errors.push(`${rel}: feedback form must POST to /api/feedback`);
  }
  // team signup forms post to our Worker, and "also send me updates" starts unticked (consent)
  for (const m of html.matchAll(/<form[^>]*js-team[^>]*>([\s\S]*?)<\/form>/g)) {
    if (!/action="\/api\/team"/.test(m[0]) || !/method="post"/.test(m[0])) errors.push(`${rel}: team form must POST to /api/team`);
    if (/<input[^>]*name="updates"[^>]*\bchecked\b/.test(m[1])) errors.push(`${rel}: the team form's updates box must start unticked`);
  }

  // SEO basics
  if (!/<title>[^<]{10,}<\/title>/.test(html)) errors.push(`${rel}: missing <title>`);
  if (!/<meta name="description" content="[^"]{30,}"/.test(html)) errors.push(`${rel}: missing meta description`);
  if (!/<html lang="en"/.test(html)) errors.push(`${rel}: missing lang`);
  if (!rel.startsWith("404") && !/rel="canonical"/.test(html)) errors.push(`${rel}: missing canonical`);
  if (/\{\{\s*\w+\s*\}\}/.test(html)) errors.push(`${rel}: unrendered template braces`);
  const indexed = /<meta name="robots" content="index/.test(html) && !rel.startsWith("404");
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
  const summary = ((html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "").replace(/&#39;|&quot;|&amp;/g, "'");
  if (indexed) {
    const url = config.siteUrl + "/" + rel.replace(/\\/g, "/").replace(/index\.html$/, "");
    if (!sitemap.includes(`<loc>${url}</loc>`)) errors.push(`${rel}: not in sitemap.xml`);
    if (!html.includes(`<link rel="canonical" href="${url}">`)) errors.push(`${rel}: the canonical link isn't ${url}`);
    if (summary.length > 160) errors.push(`${rel}: the meta description is ${summary.length} characters; search results cut it off near 160`);
    if (seenTitles.has(title)) errors.push(`${rel}: same <title> as ${seenTitles.get(title)}`);
    seenTitles.set(title, rel);
    if ([...html.matchAll(/<h1\b/g)].length !== 1) errors.push(`${rel}: needs exactly one <h1>`);
  } else if (!rel.startsWith("404") && sitemap.includes("/" + rel.replace(/\\/g, "/").replace(/(index)?\.html$/, "") + "</loc>")) errors.push(`${rel}: noindex, but in sitemap.xml`);
  // structured data: valid JSON, files that exist, and never a rating (my mom's review is a joke)
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch (err) { errors.push(`${rel}: broken structured data (${err.message})`); }
    if (/"(aggregateRating|review|reviewRating)"/.test(m[1])) errors.push(`${rel}: structured data claims a review or rating`);
    for (const u of m[1].matchAll(/"https:\/\/playbeerleaguelegends\.com(\/[^"#]*)[^"]*"/g)) if (!(await resolveLocal(f, u[1]))) errors.push(`${rel}: structured data points to missing ${u[1]}`);
    for (const re of BANNED) { const hit = m[1].match(re); if (hit) errors.push(`${rel}: banned term "${hit[0]}" in structured data`); }
  }
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/\salt="/.test(m[0])) errors.push(`${rel}: <img> without alt: ${m[0].slice(0, 80)}`);
    if (!/\swidth="\d+"/.test(m[0]) || !/\sheight="\d+"/.test(m[0])) warnings.push(`${rel}: <img> without width/height: ${m[0].slice(0, 80)}`);
  }

  // the Content-Security-Policy in src/_headers allows no inline code and no outside
  // scripts but Cloudflare Web Analytics: keep every page that way
  for (const m of html.matchAll(/<script\b([^>]*)>/gi)) {
    const src = (m[1].match(/\ssrc="([^"]*)"/) || [])[1];
    if (src != null) {
      if (!/^\/(?!\/)/.test(src) && !src.startsWith("https://static.cloudflareinsights.com/")) errors.push(`${rel}: script from ${src} is blocked by the CSP`);
    } else if (!/type="application\/ld\+json"/.test(m[1])) errors.push(`${rel}: inline <script> is blocked by the CSP`);
  }
  if (/<style\b/i.test(html)) errors.push(`${rel}: inline <style> is blocked by the CSP`);
  if (/<[a-z][^>]*\sstyle="/i.test(html)) errors.push(`${rel}: style="" attribute is blocked by the CSP`);
  if (/<[a-z][^>]*\son[a-z]+="/i.test(html)) errors.push(`${rel}: inline event handler is blocked by the CSP`);
  if (/\s(?:src|srcset|poster|action|data-src[a-z0-9-]*)="http:\/\//i.test(html)) errors.push(`${rel}: insecure http:// resource`);
  for (const m of html.matchAll(/<form\b[^>]*\saction="([^"]*)"/gi)) {
    if (!/^\/(?!\/)|^https:\/\/buttondown\.com\//.test(m[1])) errors.push(`${rel}: form posts to ${m[1]} (not allowed by the CSP)`);
  }

  // banned copy, in visible text and attribute text people read
  const visible = html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<svg[\s\S]*?<\/svg>/g, " ");
  const text = visible.replace(/<[^>]+>/g, " ") + " " +
    [...visible.matchAll(/\s(?:alt|title|aria-label|content|data-caption|placeholder)="([^"]*)"/g)].map((m) => m[1]).join(" ");
  for (const re of BANNED) {
    const hit = text.match(re);
    if (hit) errors.push(`${rel}: banned term "${hit[0]}"`);
  }
}

// the park count is written in several places: each must match the number of park cards
{
  const home = await readFile(path.join(DIST, "index.html"), "utf8");
  const cards = [...home.matchAll(/<li class="park">/g)].length;
  const views = new Set([...home.matchAll(/<div class="park-view"><a class="js-shot" href="\/media\/parks\/(\w+)-1600\.webp"/g)].map((m) => m[1]));
  if (views.size !== cards) errors.push(`index.html: ${cards} park cards but ${views.size} different park pictures (tools/park-shots.mjs)`);
  // every card's label is a general time of day, never a clock time (owner, 2026-12-31)
  const times = [...home.matchAll(/<\/a><span class="park-time">([^<]*)<\/span>/g)].map((m) => m[1]);
  if (times.length !== cards) errors.push(`index.html: ${cards} park cards but ${times.length} time-of-day labels`);
  for (const t of times) if (!["Day", "Evening", "Dusk", "Night"].includes(t)) errors.push(`index.html: park label "${t}" should be Day, Evening, Dusk or Night`);
  for (const rel of ["index.html", "poster.html"]) {
    const html = await readFile(path.join(DIST, rel), "utf8").catch(() => "");
    const said = [...html.matchAll(/\b(\d+) parks\b|Swipe for all (\d+)/g)].map((m) => Number(m[1] || m[2]));
    if (!said.length) errors.push(`${rel}: no park count found (expected ${cards})`);
    for (const n of said) if (n !== cards) errors.push(`${rel}: says ${n} parks, but there are ${cards} park cards`);
  }
}

{
  const headers = await readFile(path.join(DIST, "_headers"), "utf8").catch(() => "");
  for (const h of ["Content-Security-Policy: default-src 'self'", "Strict-Transport-Security: max-age=63072000; includeSubDomains", "X-Content-Type-Options: nosniff", "Cross-Origin-Opener-Policy: same-origin", "frame-ancestors"]) {
    if (!headers.includes(h)) errors.push(`_headers is missing ${h}`);
  }
  // Google's tag is loaded by js/site.js, so the policy has to let it in (and only by name)
  const { googleTag } = config;
  if (googleTag && !/^GTM-[A-Z0-9]+$/.test(googleTag)) errors.push(`site.config.json: googleTag "${googleTag}" isn't a Tag Manager ID (GTM-...)`);
  if (googleTag && !/script-src [^;]*https:\/\/www\.googletagmanager\.com/.test(headers)) errors.push("_headers: script-src doesn't allow https://www.googletagmanager.com, so the Google tag can't load");
  if (/unsafe-inline|unsafe-eval/.test(headers)) errors.push("_headers: the CSP must never allow unsafe-inline or unsafe-eval");
}

// sitemap dates have to be true, or Google stops reading them: when a page's source changes, its
// date in site.config.json "updated" has to move too (skipped without git history)
try {
  const git = (cmd) => execSync(`git ${cmd}`, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  if (git("rev-parse --is-shallow-repository") === "false") {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    for (const [key, src] of Object.entries({ home: "src/index.html", faq: "src/faq/index.html", videos: "src/_data/videos.json", privacy: "src/privacy/index.html", guide: "src/16-inch-softball/index.html" })) {
      const changed = git(`status --porcelain -- ${src}`) ? today : git(`log -1 --format=%cs -- ${src}`);
      if (changed > config.updated[key]) errors.push(`site.config.json: "updated.${key}" is ${config.updated[key]}, but ${src} changed ${changed}`);
    }
  }
} catch {}

// what AI assistants read when they look for it: plain text, same rules as the pages
{
  const text = await readFile(path.join(DIST, "llms.txt"), "utf8").catch(() => "");
  for (const re of BANNED) { const hit = text.match(re); if (hit) errors.push(`llms.txt: banned term "${hit[0]}"`); }
  for (const m of text.matchAll(/\]\(https:\/\/playbeerleaguelegends\.com(\/[^)]*)\)/g)) if (!(await resolveLocal(path.join(DIST, "llms.txt"), m[1]))) errors.push(`llms.txt: broken link ${m[1]}`);
}

for (const req of ["robots.txt", "BingSiteAuth.xml", "llms.txt", "faq/index.html", "privacy/index.html", "16-inch-softball/index.html", "sitemap.xml", "favicon.ico", "img/og.jpg", "img/favicon-48.png", "img/logo-128.webp", "img/logo-420.webp", "img/logo-840.webp", "img/apple-touch-icon.png", "site.webmanifest", "404.html", "thanks/index.html", "devlog/index.html", "devlog/feed.xml", "_headers"]) {
  if (!(await exists(path.join(DIST, req)))) errors.push(`missing ${req}`);
}

console.log(`dist/: ${files.length} files, ${(total / 1048576).toFixed(1)} MiB`);
warnings.forEach((w) => console.log(`  warn: ${w}`));
if (errors.length) {
  errors.forEach((e) => console.error(`  FAIL: ${e}`));
  console.error(`${errors.length} problem(s).`);
  process.exit(1);
}
console.log("All checks passed.");
