// Runs only for /api/* and /admin* (see run_worker_first in wrangler.jsonc). Everything
// else is served straight from the static assets in dist/.
import { admin } from "./admin.js";
import { notifyOwner, teamEmail, feedbackEmail } from "./notify.js";
import { overLimit, visitorKey, recent, note } from "./limits.js";

const PLAYS = new Set(["", "12-inch", "16-inch", "both", "neither"]);
const TEAM_PLAYS = new Set(["", "12-inch", "16-inch", "both"]);
const LEAGUES = new Set(["", "mens", "coed", "other"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_BODY = 8192;
const BUTTONDOWN_API = "https://api.buttondown.com/v1/subscribers";

const API_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex",
  "cross-origin-resource-policy": "same-origin",
  "strict-transport-security": "max-age=63072000; includeSubDomains",
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: API_HEADERS });

// Campaign tagging. Every signup is physical (print: the poster, flyers...) or digital, and
// carries a UTM source / medium / campaign, which Buttondown stores on the subscriber and can
// filter by on every plan (tags would need a paid plan). The page sends what it saw: UTM
// parameters from a campaign link, the poster landing, or an outside referrer, remembered
// for 30 days (src/js/site.js). Physical = medium print (or another offline medium).
const PHYSICAL_MEDIA = new Set(["print", "offline", "qr", "poster", "flyer", "sticker", "event"]);
const utmValue = (v, max = 60) => String(v ?? "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, max);
function attribution(data, form) {
  let utm_source = utmValue(data.utm_source);
  let utm_medium = utmValue(data.utm_medium);
  let utm_campaign = utmValue(data.utm_campaign);
  const landing = String(data.landing ?? "").slice(0, 100);
  const ref = utmValue(data.ref, 100);
  if (!utm_source && !utm_medium) {
    if (form === "poster" || landing === "/poster") { utm_source = "poster"; utm_medium = "print"; utm_campaign = utm_campaign || "poster"; }
    else if (ref) { utm_source = ref; utm_medium = "referral"; }
    else { utm_source = "direct"; utm_medium = "website"; }
  }
  return { utm_source, utm_medium, utm_campaign, channel: PHYSICAL_MEDIA.has(utm_medium) ? "physical" : "digital" };
}
// The page the form was on, as a full URL for Buttondown's referrer_url.
const pageUrl = (url, page) => {
  const p = String(page ?? "").split(/[?#]/)[0].slice(0, 200);
  return /^\/(?!\/)[\w\-./]*$/.test(p) ? url.origin + p : "";
};

const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max);

// Same-site posts only (fetch sends Origin; so do browsers for plain form posts).
function sameSite(request, url) {
  if ((request.headers.get("sec-fetch-site") || "") === "cross-site") return false;
  const origin = request.headers.get("origin") || "";
  const referer = request.headers.get("referer") || "";
  return origin ? origin === url.origin : referer.startsWith(url.origin + "/");
}

// Method, origin and size checks, then the body as an object (JSON from fetch, or a
// plain form post when JavaScript is off). Returns { error: Response } on failure.
async function readPost(request, url) {
  if (request.method !== "POST") return { error: json({ ok: false, error: "method" }, 405) };
  if (!sameSite(request, url)) return { error: json({ ok: false, error: "origin" }, 403) };
  const type = request.headers.get("content-type") || "";
  const isJson = /^application\/json\b/i.test(type);
  const isForm = /^(application\/x-www-form-urlencoded|multipart\/form-data)\b/i.test(type);
  if (!isJson && !isForm) return { error: json({ ok: false, error: "content-type" }, 415) };
  const raw = await readBody(request);
  if (!raw) return { error: json({ ok: false, error: "too-large" }, 413) };
  try {
    const data = isJson
      ? JSON.parse(new TextDecoder().decode(raw))
      : Object.fromEntries(await new Response(raw, { headers: { "content-type": type } }).formData());
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("not an object");
    return { isForm, data };
  } catch {
    return { error: json({ ok: false, error: "bad-body" }, 400) };
  }
}

// The body, read up to MAX_BODY bytes; null if it's bigger. The stream is cut off rather
// than trusted to match Content-Length (a chunked upload has none).
async function readBody(request) {
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}

// Forms that write to D1 and email the owner: a few per visitor per hour is plenty for a
// person (shared bar Wi-Fi included) and stops a script from flooding the dashboard.
const formLimit = (env) => Number(env.FORM_LIMIT_PER_HOUR || 15);

async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Adds an address through Buttondown's API as a "regular" subscriber, so there is no
// popup and no confirmation email (the owner's call, 2026-12-21). Buttondown only allows
// skipping confirmation per subscriber via the API.
// Returns {ok, status: subscribed|already|pending} or {ok:false, error, fallback?}.
// fallback:true means "hand the visitor to Buttondown's own embed form instead".
async function addSubscriber(env, request, email, source, attr = null, referrerUrl = "") {
  if (!env.BUTTONDOWN_API_KEY) return { ok: false, error: "not-configured", fallback: true };

  // Single opt-in means anyone could add anyone, so throttle per visitor. The IP is
  // hashed with the secret API key as salt (never stored raw) and kept for a day.
  // Over the limit, the visitor isn't refused: the page hands them to Buttondown's own
  // form, which asks for confirmation (people share IPs on phone networks and bar Wi-Fi).
  const ip = request.headers.get("cf-connecting-ip") || "";
  const ipHash = ip ? (await sha256(env.BUTTONDOWN_API_KEY + ":" + ip)).slice(0, 32) : "";
  const limit = Number(env.SUBSCRIBE_LIMIT_PER_HOUR || 10);
  if (ipHash) {
    const row = await env.FEEDBACK_DB.prepare(
      "SELECT COUNT(*) AS n FROM subscribe_log WHERE ip_hash = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 hour')"
    ).bind(ipHash).first();
    if (row && row.n >= limit) return { ok: false, error: "slow", fallback: true };
  }

  // ip_address lets Buttondown's firewall judge the real visitor, not Cloudflare.
  const base = { email_address: email, type: "regular", ...(ip ? { ip_address: ip } : {}) };
  const tagged = attr ? {
    ...base,
    ...(attr.utm_source ? { utm_source: attr.utm_source } : {}),
    ...(attr.utm_medium ? { utm_medium: attr.utm_medium } : {}),
    ...(attr.utm_campaign ? { utm_campaign: attr.utm_campaign } : {}),
    ...(referrerUrl ? { referrer_url: referrerUrl } : {}),
    metadata: { channel: attr.channel, form: source || "" },
  } : base;
  const send = async (payload) => {
    const r = await fetch(env.BUTTONDOWN_API_URL || BUTTONDOWN_API, {
      method: "POST",
      headers: {
        Authorization: `Token ${env.BUTTONDOWN_API_KEY}`,
        "Content-Type": "application/json",
        // An address that signed up through the old embed form and never confirmed is
        // "unactivated"; overwrite upgrades it. Unsubscribed/blocked addresses stay put (400).
        "X-Buttondown-Collision-Behavior": "overwrite",
      },
      body: JSON.stringify(payload),
    });
    return [r, await r.json().catch(() => null)];
  };
  let res, body = null;
  let taggedOk = tagged !== base;
  try {
    [res, body] = await send(tagged);
    if (tagged !== base && (res.status === 400 || res.status === 422) && !/already|exists|not_accepting|suppressed|blocked/i.test(JSON.stringify(body || {}))) {
      console.error("buttondown refused the campaign fields; signing up without them", res.status, JSON.stringify(body || {}).slice(0, 200));
      [res, body] = await send(base);
      taggedOk = false;
    }
  } catch (err) {
    console.error("buttondown unreachable", err && err.message);
    return { ok: false, error: "upstream", fallback: true };
  }

  const text = JSON.stringify(body || {}).toLowerCase();
  let out;
  if (res.status === 200 || res.status === 201) out = { ok: true, status: body && body.type === "unactivated" ? "pending" : "subscribed" };
  else if (text.includes("newsletter_not_accepting_subscribers")) out = { ok: false, error: "closed" };
  else if (res.status === 400 && /already|exists/.test(text) && !text.includes("suppressed")) out = { ok: true, status: "already" };
  else out = { ok: false, error: `buttondown-${res.status}`, fallback: true };
  if (!out.ok) console.error("buttondown said", res.status, text.slice(0, 300));

  const writes = [];
  if (ipHash) {
    writes.push(
      env.FEEDBACK_DB.prepare("INSERT INTO subscribe_log (ip_hash, status) VALUES (?, ?)").bind(ipHash, out.ok ? out.status : out.error),
      env.FEEDBACK_DB.prepare("DELETE FROM subscribe_log WHERE created_at < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 day')"),
    );
  }
  // Which form it came from (hero, poster, team...), for the dashboard. No email kept here.
  if (out.ok) {
    writes.push(env.FEEDBACK_DB.prepare(
      "INSERT INTO signups (source, status, country, channel, utm_source, utm_medium, utm_campaign, tagged) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(source || null, out.status, request.cf?.country || null,
      attr?.channel || null, attr?.utm_source || null, attr?.utm_medium || null, attr?.utm_campaign || null,
      attr ? (taggedOk ? 1 : 0) : null));
  }
  if (writes.length) await env.FEEDBACK_DB.batch(writes);
  return out;
}

// POST /api/subscribe {email, source}: the signup forms. source = which form (hero, poster...).
async function subscribe(request, env, url) {
  const { error, data } = await readPost(request, url);
  if (error) return error;
  const email = clean(data.email, 254);
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: "email" }, 400);
  const source = clean(data.source, 20).toLowerCase().replace(/[^a-z0-9-]/g, "");
  const out = await addSubscriber(env, request, email, source, attribution(data, source), pageUrl(url, data.page));
  const status = out.ok ? 200 : out.error === "slow" ? 429 : out.error === "not-configured" ? 503 : out.fallback ? 502 : 400;
  return json(out, status);
}

// POST /api/feedback: the optional "help shape the game" answers.
async function feedback(request, env, url, ctx) {
  const { error, isForm, data } = await readPost(request, url);
  if (error) return error;

  const done = () => (isForm ? Response.redirect(`${url.origin}/thanks/?feedback=sent#feedback`, 303) : json({ ok: true }));
  if (clean(data.website, 200)) return done(); // honeypot: bots fill every field

  const plays = clean(data.plays, 20);
  const where = clean(data.where, 200);
  const wish = clean(data.wish, 2000);
  let email = clean(data.email, 254).toLowerCase();
  if (email && !EMAIL_RE.test(email)) email = "";
  const source = clean(data.source, 20).replace(/[^a-z0-9-]/g, "");
  if (!PLAYS.has(plays)) return json({ ok: false, error: "plays" }, 400);
  if (!plays && !where && !wish) return json({ ok: false, error: "empty" }, 400);
  if (await overLimit(env, "feedback", request, formLimit(env), 60)) return json({ ok: false, error: "slow" }, 429);

  await env.FEEDBACK_DB.prepare(
    "INSERT INTO feedback (email, plays, where_play, wish, source, country) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(email || null, plays || null, where || null, wish || null, source || null, request.cf?.country || null).run();

  alert(ctx, env, feedbackEmail({ email, plays, where, wish, source, country: request.cf?.country }));
  return done();
}

// POST /api/team: "put your team in the game". Saved first, so a team is never lost;
// then, only if they ticked the box, the email goes on the updates list too.
// Answers {ok:true, updates: subscribed|already|pending|failed|null}.
async function team(request, env, url, ctx) {
  const { error, isForm, data } = await readPost(request, url);
  if (error) return error;

  const done = (extra = {}) => (isForm ? Response.redirect(`${url.origin}/?team=sent#team-sent`, 303) : json({ ok: true, ...extra }));
  if (clean(data.website, 200)) return done({ updates: null }); // honeypot

  const name = clean(data.team, 100);
  const email = clean(data.email, 254).toLowerCase();
  const where = clean(data.where, 200);
  const plays = clean(data.plays, 20);
  const league = clean(data.league, 20);
  const note = clean(data.note, 2000);
  const wantsUpdates = ["1", "on", "true", "yes"].includes(String(data.updates ?? "").toLowerCase());
  if (!name) return json({ ok: false, error: "team" }, 400);
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: "email" }, 400);
  if (!TEAM_PLAYS.has(plays)) return json({ ok: false, error: "plays" }, 400);
  if (!LEAGUES.has(league)) return json({ ok: false, error: "league" }, 400);

  if (await overLimit(env, "team", request, formLimit(env), 60)) return json({ ok: false, error: "slow" }, 429);
  await env.FEEDBACK_DB.prepare(
    "INSERT INTO teams (team, email, where_play, plays, league, note, updates, country) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(name, email, where || null, plays || null, league || null, note || null, wantsUpdates ? 1 : 0, request.cf?.country || null).run();

  let updates = null;
  if (wantsUpdates) {
    try {
      const out = await addSubscriber(env, request, email, "team", attribution(data, "team"), pageUrl(url, data.page));
      updates = out.ok ? out.status : "failed";
    } catch (err) {
      console.error("team updates signup failed", err && err.message);
      updates = "failed";
    }
  }
  alert(ctx, env, teamEmail({ team: name, email, where, plays, league, note, updates: ["subscribed", "already", "pending"].includes(updates) }));
  return done({ updates });
}

// GET /poster: the poster's QR code lands here. Serve the page as usual and count the
// visit for the dashboard (people only: bots, link previews and scripts are skipped).
const NOT_A_PERSON = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|slack|embedly|headless|lighthouse|curl|wget|python|okhttp|go-http|java\/|undici|^node\b/i;
async function poster(request, env, url, ctx) {
  // QR codes made with http:// still land on the secure page
  if (url.protocol === "http:" && env.DEV !== "1") return Response.redirect(`https://${url.host}${url.pathname}${url.search}`, 301);
  const res = await env.ASSETS.fetch(request);
  const ua = request.headers.get("user-agent") || "";
  const prefetch = /prefetch|prerender/i.test(request.headers.get("sec-purpose") || request.headers.get("purpose") || "");
  if (request.method === "GET" && res.status === 200 && ua && !NOT_A_PERSON.test(ua) && !prefetch) countVisit(env, ctx, request, "poster", "/poster");
  return res;
}

// One row in `visits` for the dashboard, after the response goes out. The same person
// reloading (or a script hammering it) counts once per half hour per bucket.
function countVisit(env, ctx, request, bucket, path) {
  if (!env.FEEDBACK_DB) return;
  const job = (async () => {
    const key = await visitorKey(env, request);
    if (key && (await recent(env, bucket, key, 30)) > 0) return;
    await env.FEEDBACK_DB.prepare("INSERT INTO visits (path, country) VALUES (?, ?)").bind(path, request.cf?.country || null).run();
    await note(env, bucket, key);
  })().catch((err) => console.error("visit not counted", err && err.message));
  if (ctx && ctx.waitUntil) ctx.waitUntil(job);
}

// POST /api/visit {path}: the home page and the devlog ping this once per page view
// (js/site.js), so the dashboard can show poster traffic next to everything else. The
// pages stay static (no Worker run, no free-plan limit on them); a failed ping breaks
// nothing. The page leaves out /poster (counted above), anyone who came by the poster in
// the last 30 days, and automated browsers; bots are skipped here too.
const VISIT_PATH = /^\/(devlog\/([a-z0-9-]+\/)?)?$/;
async function visit(request, env, url, ctx) {
  const { error, data } = await readPost(request, url);
  if (error) return error;
  const path = clean(data.path, 100);
  if (!VISIT_PATH.test(path)) return json({ ok: false, error: "path" }, 400);
  const ua = request.headers.get("user-agent") || "";
  if (ua && !NOT_A_PERSON.test(ua)) countVisit(env, ctx, request, "visit", path);
  return json({ ok: true });
}

// Email the owner after the response goes out; a mail problem never fails the form.
function alert(ctx, env, message) {
  const job = notifyOwner(env, message).catch((err) => console.error("notify failed", err && err.message));
  if (ctx && ctx.waitUntil) ctx.waitUntil(job);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) return admin(request, env, url);
    if (url.pathname === "/poster" || url.pathname === "/poster/") return poster(request, env, url, ctx);
    const routes = { "/api/subscribe": subscribe, "/api/feedback": feedback, "/api/team": team, "/api/visit": visit };
    const handler = routes[url.pathname];
    if (handler) {
      try {
        return await handler(request, env, url, ctx);
      } catch (err) {
        console.error(url.pathname, "failed", err && err.message);
        // a broken subscribe must never cost a signup: let the page fall back to Buttondown
        return json({ ok: false, error: "server", fallback: url.pathname === "/api/subscribe" }, 500);
      }
    }
    if (url.pathname.startsWith("/api/")) return json({ ok: false, error: "not-found" }, 404);
    return env.ASSETS.fetch(request);
  },
};
