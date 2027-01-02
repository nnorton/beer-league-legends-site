// The owner's dashboard: /admin/ lists every team signup and suggestion; /admin/teams.csv
// and /admin/feedback.csv download them. Password-protected (HTTP Basic auth against the
// ADMIN_PASSWORD secret; any username), HTTPS only, never cached or indexed. Ten wrong
// passwords from one visitor lock that visitor out for 15 minutes.
import { visitorKey, recent, note } from "./limits.js";

const TZ = "America/Chicago";
const LIMIT = 1000;

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const PLAYS = { "12-inch": "12&Prime;", "16-inch": "16&Prime;", both: "Both", neither: "Neither" };
const LEAGUES = { mens: "Men's", coed: "Co-ed", other: "Other" };
const when = (iso) => {
  const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d);
};

const SECURITY = {
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "content-security-policy": "default-src 'none'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
};
// The dashboard page's one style block is allowed by a fresh nonce, never 'unsafe-inline'.
const pageCsp = (nonce) => `default-src 'none'; style-src 'nonce-${nonce}'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'`;
const newNonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));

async function digest(s) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

async function authorized(request, env) {
  const header = request.headers.get("authorization") || "";
  if (!env.ADMIN_PASSWORD || !header.startsWith("Basic ")) return false;
  let decoded;
  try { decoded = new TextDecoder().decode(Uint8Array.from(atob(header.slice(6)), (c) => c.charCodeAt(0))); } catch { return false; }
  const password = decoded.slice(decoded.indexOf(":") + 1);
  // compare fixed-length hashes in constant time
  return crypto.subtle.timingSafeEqual(await digest(password), await digest(env.ADMIN_PASSWORD));
}

// Spreadsheet apps run cells that start with = + - @ as formulas; a visitor's text must
// never do that on the owner's machine, so those cells get a leading apostrophe.
function csvCell(v) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function csv(name, cols, rows) {
  const body = [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\r\n") + "\r\n";
  const day = new Date().toISOString().slice(0, 10);
  return new Response("\ufeff" + body, {
    headers: { ...SECURITY, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="bll-${name}-${day}.csv"` },
  });
}

const TEAM_COLS = ["id", "created_at", "team", "email", "where_play", "plays", "league", "note", "updates", "country"];
const FB_COLS = ["id", "created_at", "email", "plays", "where_play", "wish", "source", "country"];

async function counts(db) {
  const week = "strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-7 days')";
  return db.prepare(
    `SELECT (SELECT COUNT(*) FROM teams) AS teams, (SELECT COUNT(*) FROM teams WHERE created_at > ${week}) AS teams7,
            (SELECT COUNT(*) FROM feedback) AS fb, (SELECT COUNT(*) FROM feedback WHERE created_at > ${week}) AS fb7,
            (SELECT COUNT(*) FROM subscribe_log WHERE status IN ('subscribed', 'pending')) AS subs24,
            (SELECT COUNT(*) FROM visits WHERE path = '/poster') AS scans,
            (SELECT COUNT(*) FROM visits WHERE path = '/poster' AND created_at > ${week}) AS scans7,
            (SELECT COUNT(*) FROM signups WHERE source = 'poster' AND status IN ('subscribed', 'pending')) AS posterSubs,
            (SELECT COUNT(*) FROM signups WHERE channel = 'physical' AND status IN ('subscribed', 'pending')) AS phys,
            (SELECT COUNT(*) FROM signups WHERE channel IS NOT 'physical' AND status IN ('subscribed', 'pending')) AS digi,
            (SELECT COUNT(*) FROM signups WHERE tagged = 0) AS untagged, (SELECT COUNT(*) FROM signups WHERE tagged = 1) AS tagged`
  ).first();
}

const mail = (e) => (e ? `<a href="mailto:${esc(e)}">${esc(e)}</a>` : `<span class="dim">not given</span>`);
const cell = (v) => (v == null || v === "" ? `<span class="dim">-</span>` : esc(v));
const long = (v) => (v == null || v === "" ? `<span class="dim">-</span>` : `<div class="long">${esc(v)}</div>`);

const SOURCES = {
  hero: "Home page, top", mid: "Home page, middle", final: "Home page, bottom", poster: "Poster (QR code)",
  team: "Team signup (ticked updates)", post: "Devlog post", devlog: "Devlog page",
  video: "A video's page", faq: "Questions page", privacy: "Privacy page", guide: "16-inch guide, near the top", "guide-end": "16-inch guide, at the end",
};

// Poster vs everything else. A signup is the poster's if it came through the poster's form
// or from someone who scanned it (their visit is remembered for 30 days: utm_source poster).
const POSTER_SIGNUP = "(COALESCE(utm_source, '') = 'poster' OR COALESCE(source, '') = 'poster')";
const NEW_SIGNUP = "status IN ('subscribed', 'pending')";
const HOUR_LABEL = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric" });
const DAY_LABEL = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" });
const DAY_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const KINDS = ["scans", "other", "ps", "os"];
const utc = (iso) => Date.parse(iso.endsWith("Z") ? iso : iso + "Z");

// D1 has no time zones, so counts come back per UTC hour (Chicago is always a whole number
// of hours off UTC) and are grouped into Chicago hours and days here.
function traffic(visitRows, signupRows, all, now = Date.now()) {
  const hours = new Map();
  const bump = (h, kind, n) => {
    if (!hours.has(h)) hours.set(h, { at: Date.parse(`${h}:00:00Z`), scans: 0, other: 0, ps: 0, os: 0 });
    hours.get(h)[kind] += Number(n) || 0;
  };
  for (const r of visitRows) { bump(r.h, "scans", r.scans); bump(r.h, "other", r.other); }
  for (const r of signupRows) { bump(r.h, "ps", r.ps); bump(r.h, "os", r.os); }
  const since = all.otherSince ? utc(all.otherSince) : null;
  const sinceDay = since ? DAY_KEY.format(new Date(since)) : null;

  const lastHours = [...hours.values()].filter((r) => r.at > now - 48 * 3600e3).sort((a, b) => b.at - a.at)
    .map((r) => ({ ...r, label: HOUR_LABEL.format(new Date(r.at)), counted: since != null && r.at + 3600e3 > since }));
  const today = DAY_KEY.format(new Date(now));
  const first = DAY_KEY.format(new Date(now - 13 * 864e5));
  const days = new Map([[today, { key: today, at: now, scans: 0, other: 0, ps: 0, os: 0 }]]);
  for (const r of hours.values()) {
    const key = DAY_KEY.format(new Date(r.at));
    if (key < first) continue;
    if (!days.has(key)) days.set(key, { key, at: r.at, scans: 0, other: 0, ps: 0, os: 0 });
    for (const k of KINDS) days.get(key)[k] += r[k];
  }
  const daily = [...days.values()].sort((a, b) => (a.key < b.key ? 1 : -1))
    .map((d) => ({ ...d, label: d.key === today ? `Today (${DAY_LABEL.format(new Date(d.at))})` : DAY_LABEL.format(new Date(d.at)), counted: sinceDay != null && d.key >= sinceDay }));
  const sum = (rows) => Object.fromEntries(KINDS.map((k) => [k, rows.reduce((n, r) => n + r[k], 0)]));
  return {
    lastHours, daily, since,
    lastHoursTotal: { ...sum(lastHours), counted: since != null },
    allTime: { scans: all.scans || 0, other: all.other || 0, ps: all.ps || 0, os: all.os || 0, counted: since != null },
  };
}

const trafficRow = (label, r, attrs = "") => `<tr${attrs}>
    <td data-label="When" class="nowrap"><strong>${esc(label)}</strong></td>
    <td data-label="Poster scans" class="poster">${r.scans}</td>
    <td data-label="Other visits">${r.counted ? r.other : `<span class="dim">-</span>`}</td>
    <td data-label="Poster signups" class="poster">${r.ps}</td>
    <td data-label="Other signups">${r.os}</td>
  </tr>`;
const TRAFFIC_HEAD = `<thead><tr><th>When</th><th class="poster">Poster scans</th><th>Other visits</th><th class="poster">Signups from the poster</th><th>Other signups</th></tr></thead>`;

const CHANNELS = { physical: "Physical (print)", digital: "Digital" };
const MEDIA = { print: "print", social: "social", email: "email", referral: "another site", website: "the website, direct" };

function page({ c, t, teams, fb, sources, campaigns, notifying, nonce }) {
  const hourRows = t.lastHours.map((r) => trafficRow(r.label, r)).join("");
  const dayRows = t.daily.map((r) => trafficRow(r.label, r)).join("");
  const campaignRows = campaigns.map((r) => `<tr>
    <td data-label="Channel"><strong>${esc(CHANNELS[r.channel] || "Digital")}</strong></td>
    <td data-label="Source">${r.utm_source ? esc(r.utm_source) : `<span class="dim">before tagging</span>`}</td>
    <td data-label="Medium">${r.utm_medium ? esc(MEDIA[r.utm_medium] || r.utm_medium) : cell(null)}</td>
    <td data-label="Campaign">${cell(r.utm_campaign)}</td>
    <td data-label="New">${r.fresh}</td>
    <td data-label="Again">${r.again}</td>
    <td data-label="Latest" class="nowrap">${esc(when(r.latest))}</td>
  </tr>`).join("");
  const pct = c.scans ? ` (${Math.round((100 * c.posterSubs) / c.scans)}% of scans)` : "";
  const sourceRows = sources.map((s) => `<tr>
    <td data-label="Form"><strong>${esc(SOURCES[s.source] || s.source || "Not recorded")}</strong></td>
    <td data-label="New">${s.fresh}</td>
    <td data-label="Again">${s.again}</td>
    <td data-label="Latest" class="nowrap">${esc(when(s.latest))}</td>
  </tr>`).join("");
  const teamRows = teams.map((t) => `<tr>
    <td data-label="When" class="nowrap">${esc(when(t.created_at))}</td>
    <td data-label="Team"><strong>${esc(t.team)}</strong></td>
    <td data-label="Contact">${mail(t.email)}</td>
    <td data-label="Where">${cell(t.where_play)}</td>
    <td data-label="Plays">${t.plays ? PLAYS[t.plays] || esc(t.plays) : cell(null)}</td>
    <td data-label="League">${t.league ? LEAGUES[t.league] || esc(t.league) : cell(null)}</td>
    <td data-label="Note">${long(t.note)}</td>
    <td data-label="Updates">${t.updates ? "Yes" : "No"}</td>
  </tr>`).join("");
  const fbRows = fb.map((f) => `<tr>
    <td data-label="When" class="nowrap">${esc(when(f.created_at))}</td>
    <td data-label="Who">${mail(f.email)}</td>
    <td data-label="Plays">${f.plays ? PLAYS[f.plays] || esc(f.plays) : cell(null)}</td>
    <td data-label="Where">${cell(f.where_play)}</td>
    <td data-label="Wants">${long(f.wish)}</td>
    <td data-label="Form">${cell(f.source)}${f.country ? ` <span class="dim">${esc(f.country)}</span>` : ""}</td>
  </tr>`).join("");
  const empty = (n, text) => `<tr><td colspan="${n}" class="dim">${text}</td></tr>`;
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>Dashboard · Beer League Legends</title>
<style nonce="${nonce}">
  :root { color-scheme: dark; --bg: #080b11; --panel: #111823; --line: #243044; --text: #edf2fa; --muted: #adbac9; --gold: #ffd133; --ok: #8de59a; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .wrap { max-width: 1280px; margin: 0 auto; padding: 24px 16px 60px; }
  h1 { margin: 0; font-size: 1.5rem; } h1 span { color: var(--gold); }
  h2 { margin: 0; font-size: 1.15rem; }
  a { color: var(--gold); }
  .dim { color: var(--muted); }
  .top { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 20px; align-items: baseline; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin: 20px 0 28px; }
  .stat { padding: 14px 16px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel); }
  .stat b.inline { display: inline; font-size: 1.2rem; }
  .stat b { display: block; font-size: 1.8rem; line-height: 1.1; color: var(--gold); }
  .note { margin: 0 0 24px; padding: 10px 14px; border-radius: 8px; border: 1px dashed var(--line); color: var(--muted); }
  .note.on { border-color: rgba(141, 229, 154, .4); color: var(--ok); }
  section { margin-top: 30px; }
  .head { display: flex; flex-wrap: wrap; gap: 6px 16px; align-items: baseline; margin-bottom: 10px; }
  .scroll { overflow-x: auto; border: 1px solid var(--line); border-radius: 10px; }
  table { width: 100%; border-collapse: collapse; min-width: 860px; }
  th, td { padding: 10px 12px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--line); }
  th { position: sticky; top: 0; background: #0e1520; font-size: .78rem; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
  tr:last-child td { border-bottom: 0; }
  tbody tr:nth-child(odd) { background: rgba(255, 255, 255, .02); }
  .nowrap { white-space: nowrap; }
  h3 { margin: 18px 0 8px; font-size: .8rem; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
  .poster, th.poster { color: var(--gold); }
  tr.total td { border-top: 2px solid var(--line); background: #0e1520; }
  .long { max-width: 420px; white-space: pre-wrap; overflow-wrap: anywhere; }
  @media (max-width: 760px) {
    table { min-width: 0; } thead { display: none; }
    table, tbody, tr, td { display: block; }
    tr { padding: 12px 14px; border-bottom: 1px solid var(--line); }
    td { display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: 10px; padding: 3px 0; border: 0; }
    td::before { content: attr(data-label); padding-top: 2px; font-size: .74rem; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
    td[colspan] { display: block; } td[colspan]::before { content: none; }
    .long { max-width: none; }
    tr.total { border-top: 2px solid var(--line); background: #0e1520; } tr.total td { border-top: 0; background: none; }
  }
</style></head>
<body><div class="wrap">
  <div class="top">
    <h1>Beer League Legends <span>dashboard</span></h1>
    <p class="dim">Newest first. Times are Chicago time. <a href="/admin/">Refresh</a> &middot; <a href="/">Site</a> &middot; <a href="https://buttondown.com/subscribers" rel="noopener">Email list (Buttondown)</a></p>
  </div>
  <div class="stats">
    <div class="stat"><b>${c.teams}</b>team signups <span class="dim">(${c.teams7} this week)</span></div>
    <div class="stat"><b>${c.fb}</b>suggestions <span class="dim">(${c.fb7} this week)</span></div>
    <div class="stat"><b>${c.subs24}</b>email signups through the site, last 24 hours</div>
    <div class="stat"><b>${c.phys}</b>physical signups (poster, print) <span class="dim">vs</span> <b class="inline">${c.digi}</b> digital</div>
    <div class="stat"><b>${c.scans}</b>poster scans <span class="dim">(${c.scans7} this week)</span>, ${c.posterSubs} signed up${pct}</div>
  </div>
  <p class="note${notifying ? " on" : ""}">${notifying
    ? "Email alerts are on: each new team signup and suggestion is emailed to you."
    : "Email alerts are off (the NOTIFY binding or the NOTIFY_TO secret is missing). Everything still lands here."}</p>
  <section id="traffic">
    <div class="head"><h2>Poster vs everything else</h2><span class="dim">Chicago time.</span></div>
    <p class="dim"><span class="poster">Poster scans</span>: people opening the poster's QR code link. <strong>Other visits</strong>: people opening the home page or the devlog who didn't come by the poster in the last 30 days${t.since ? `, counted since ${esc(when(new Date(t.since).toISOString()))}` : " (counting starts with this update; none yet)"}. Each person counts once per half hour, and bots don't count. Signups go by where the person first came from, so a poster scan followed by a signup on the home page is the poster's.</p>
    <h3>Hour by hour, last 48 hours</h3>
    <div class="scroll"><table>
      ${TRAFFIC_HEAD}
      <tbody>${hourRows ? hourRows + trafficRow("Last 48 hours", t.lastHoursTotal, ' class="total" data-row="last-48"') : empty(5, "Nothing in the last 48 hours.")}</tbody>
    </table></div>
    <h3>Day by day, last 14 days</h3>
    <div class="scroll"><table>
      ${TRAFFIC_HEAD}
      <tbody>${dayRows}${trafficRow("All time", t.allTime, ' class="total" data-row="all-time"')}</tbody>
    </table></div>
  </section>

  <section id="campaigns">
    <div class="head"><h2>Physical vs digital</h2><span class="dim">Every signup is tagged in Buttondown too (UTM source, medium, campaign). Physical = medium "print".</span></div>
    ${c.untagged ? `<p class="note">Buttondown didn't accept the campaign tags for ${c.untagged} signup${c.untagged === 1 ? "" : "s"} (they're still subscribed, and counted here). Tell Claude.</p>` : c.tagged ? `<p class="dim">Buttondown has accepted the tags on all ${c.tagged} tagged signup${c.tagged === 1 ? "" : "s"} so far.</p>` : ""}
    <div class="scroll"><table>
      <thead><tr><th>Channel</th><th>Source</th><th>Medium</th><th>Campaign</th><th>New signups</th><th>Again</th><th>Latest</th></tr></thead>
      <tbody>${campaignRows || empty(7, "No signups recorded yet.")}</tbody>
    </table></div>
  </section>

  <section id="sources">
    <div class="head"><h2>Where people signed up</h2><span class="dim">Email signups by form since Dec 21, 2026. "Again" means already on the list. The list itself is in Buttondown.</span></div>
    <div class="scroll"><table>
      <thead><tr><th>Form</th><th>New signups</th><th>Again</th><th>Latest</th></tr></thead>
      <tbody>${sourceRows || empty(4, "No signups recorded yet.")}</tbody>
    </table></div>
  </section>

  <section id="teams">
    <div class="head"><h2>Team signups (${c.teams})</h2><a href="/admin/teams.csv">Download CSV</a></div>
    <div class="scroll"><table>
      <thead><tr><th>When</th><th>Team</th><th>Contact</th><th>Where they play</th><th>Plays</th><th>League</th><th>Anything else</th><th>Updates</th></tr></thead>
      <tbody>${teamRows || empty(8, "No team signups yet.")}</tbody>
    </table></div>
  </section>

  <section id="suggestions">
    <div class="head"><h2>Suggestions (${c.fb})</h2><a href="/admin/feedback.csv">Download CSV</a><span class="dim">"Help shape the game" answers. The email shows when they signed up first.</span></div>
    <div class="scroll"><table>
      <thead><tr><th>When</th><th>Who</th><th>Plays</th><th>Where they play</th><th>What they want to see</th><th>Form</th></tr></thead>
      <tbody>${fbRows || empty(6, "No suggestions yet.")}</tbody>
    </table></div>
  </section>

</div></body></html>`;
}

export async function admin(request, env, url) {
  // wrangler dev hands the Worker the production hostname over plain http, so local dev says so itself
  const local = env.DEV === "1" || url.hostname === "127.0.0.1" || url.hostname === "localhost";
  // Credentials only ever travel over HTTPS (the zone doesn't force it yet).
  if (url.protocol === "http:" && !local) return Response.redirect(`https://${url.host}${url.pathname}`, 301);
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: SECURITY });
  if (!env.ADMIN_PASSWORD) return new Response("The dashboard isn't set up yet (no ADMIN_PASSWORD secret).", { status: 503, headers: { ...SECURITY, "content-type": "text/plain; charset=utf-8" } });
  const failLimit = Number(env.ADMIN_FAIL_LIMIT || 10);
  const visitor = await visitorKey(env, request);
  if (visitor && (await recent(env, "admin-fail", visitor, 15)) >= failLimit) {
    return new Response("Too many wrong passwords from here. Try again in 15 minutes.", {
      status: 429, headers: { ...SECURITY, "content-type": "text/plain; charset=utf-8", "retry-after": "900" },
    });
  }
  if (!(await authorized(request, env))) {
    // only an actual wrong password counts (the first visit, before the prompt, has none)
    if (request.headers.get("authorization")) await note(env, "admin-fail", visitor);
    return new Response("Password required.", {
      status: 401,
      headers: { ...SECURITY, "content-type": "text/plain; charset=utf-8", "www-authenticate": 'Basic realm="Beer League Legends dashboard", charset="UTF-8"' },
    });
  }

  const db = env.FEEDBACK_DB;
  if (url.pathname === "/admin") return Response.redirect(`${url.origin}/admin/`, 301);
  if (url.pathname === "/admin/teams.csv") {
    const { results } = await db.prepare(`SELECT ${TEAM_COLS.join(", ")} FROM teams ORDER BY id DESC`).all();
    return csv("teams", TEAM_COLS, results);
  }
  if (url.pathname === "/admin/feedback.csv") {
    const { results } = await db.prepare(`SELECT ${FB_COLS.join(", ")} FROM feedback ORDER BY id DESC`).all();
    return csv("suggestions", FB_COLS, results);
  }
  if (url.pathname !== "/admin/") return new Response("Not found", { status: 404, headers: SECURITY });

  const fortnight = "strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-15 days')";
  const [c, teams, fb, sources, campaigns, visitHours, signupHours, visitAll, signupAll] = await Promise.all([
    counts(db),
    db.prepare(`SELECT ${TEAM_COLS.join(", ")} FROM teams ORDER BY id DESC LIMIT ${LIMIT}`).all(),
    db.prepare(`SELECT ${FB_COLS.join(", ")} FROM feedback ORDER BY id DESC LIMIT ${LIMIT}`).all(),
    db.prepare(`SELECT source, SUM(status IN ('subscribed', 'pending')) AS fresh, SUM(status = 'already') AS again, MAX(created_at) AS latest
                FROM signups GROUP BY source ORDER BY fresh DESC, latest DESC`).all(),
    db.prepare(`SELECT COALESCE(channel, 'digital') AS channel, utm_source, utm_medium, utm_campaign,
                SUM(status IN ('subscribed', 'pending')) AS fresh, SUM(status = 'already') AS again, MAX(created_at) AS latest
                FROM signups GROUP BY 1, 2, 3, 4 ORDER BY (channel = 'physical') DESC, fresh DESC, latest DESC`).all(),
    db.prepare(`SELECT substr(created_at, 1, 13) AS h, SUM(path = '/poster') AS scans, SUM(path <> '/poster') AS other
                FROM visits WHERE created_at > ${fortnight} GROUP BY h`).all(),
    db.prepare(`SELECT substr(created_at, 1, 13) AS h, SUM(${POSTER_SIGNUP}) AS ps, SUM(NOT ${POSTER_SIGNUP}) AS os
                FROM signups WHERE ${NEW_SIGNUP} AND created_at > ${fortnight} GROUP BY h`).all(),
    db.prepare(`SELECT SUM(path = '/poster') AS scans, SUM(path <> '/poster') AS other,
                MIN(CASE WHEN path <> '/poster' THEN created_at END) AS otherSince FROM visits`).first(),
    db.prepare(`SELECT SUM(${POSTER_SIGNUP}) AS ps, SUM(NOT ${POSTER_SIGNUP}) AS os FROM signups WHERE ${NEW_SIGNUP}`).first(),
  ]);
  const t = traffic(visitHours.results, signupHours.results, { ...visitAll, ...signupAll });
  const nonce = newNonce();
  const html = page({ c, t, teams: teams.results, fb: fb.results, sources: sources.results, campaigns: campaigns.results, notifying: !!(env.NOTIFY && env.NOTIFY_TO), nonce });
  return new Response(html, { headers: { ...SECURITY, "content-security-policy": pageCsp(nonce), "content-type": "text/html; charset=utf-8" } });
}
