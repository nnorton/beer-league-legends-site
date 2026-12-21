// Runs only for /api/* (see run_worker_first in wrangler.jsonc). Everything else is
// served straight from the static assets in dist/.
const PLAYS = new Set(["", "12-inch", "16-inch", "both", "neither"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_BODY = 8192;
const BUTTONDOWN_API = "https://api.buttondown.com/v1/subscribers";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max);

// Same-site posts only (fetch sends Origin; so do browsers for plain form posts).
function sameSite(request, url) {
  const origin = request.headers.get("origin") || "";
  const referer = request.headers.get("referer") || "";
  return origin ? origin === url.origin : referer.startsWith(url.origin + "/");
}

async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// POST /api/subscribe {email}: adds the address through Buttondown's API as a "regular"
// subscriber, so there is no popup and no confirmation email (the owner's call,
// 2026-12-21). Buttondown only allows skipping confirmation per subscriber via the API.
// Answers: {ok, status: subscribed|already|pending} or {ok:false, error, fallback?}.
// fallback:true tells the page to hand off to Buttondown's own embed form instead.
async function subscribe(request, env, url) {
  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
  if (!sameSite(request, url)) return json({ ok: false, error: "origin" }, 403);
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY) return json({ ok: false, error: "too-large" }, 413);
  let data;
  try { data = await request.json(); } catch { return json({ ok: false, error: "bad-body" }, 400); }
  const email = clean(data.email, 254);
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: "email" }, 400);
  if (!env.BUTTONDOWN_API_KEY) return json({ ok: false, error: "not-configured", fallback: true }, 503);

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
    if (row && row.n >= limit) return json({ ok: false, error: "slow", fallback: true }, 429);
  }

  let res, body = null;
  try {
    res = await fetch(env.BUTTONDOWN_API_URL || BUTTONDOWN_API, {
      method: "POST",
      headers: {
        Authorization: `Token ${env.BUTTONDOWN_API_KEY}`,
        "Content-Type": "application/json",
        // An address that signed up through the old embed form and never confirmed is
        // "unactivated"; overwrite upgrades it. Unsubscribed/blocked addresses stay put (400).
        "X-Buttondown-Collision-Behavior": "overwrite",
      },
      // ip_address lets Buttondown's firewall judge the real visitor, not Cloudflare.
      body: JSON.stringify({ email_address: email, type: "regular", ...(ip ? { ip_address: ip } : {}) }),
    });
    body = await res.json().catch(() => null);
  } catch (err) {
    console.error("buttondown unreachable", err && err.message);
    return json({ ok: false, error: "upstream", fallback: true }, 502);
  }

  const text = JSON.stringify(body || {}).toLowerCase();
  let out;
  if (res.status === 200 || res.status === 201) out = { ok: true, status: body && body.type === "unactivated" ? "pending" : "subscribed" };
  else if (text.includes("newsletter_not_accepting_subscribers")) out = { ok: false, error: "closed" };
  else if (res.status === 400 && /already|exists/.test(text) && !text.includes("suppressed")) out = { ok: true, status: "already" };
  else out = { ok: false, error: `buttondown-${res.status}`, fallback: true };
  if (!out.ok) console.error("buttondown said", res.status, text.slice(0, 300));

  if (ipHash) {
    await env.FEEDBACK_DB.batch([
      env.FEEDBACK_DB.prepare("INSERT INTO subscribe_log (ip_hash, status) VALUES (?, ?)").bind(ipHash, out.ok ? out.status : out.error),
      env.FEEDBACK_DB.prepare("DELETE FROM subscribe_log WHERE created_at < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 day')"),
    ]);
  }
  return json(out, out.ok ? 200 : out.fallback ? 502 : 400);
}

async function feedback(request, env, url) {
  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
  if (!sameSite(request, url)) return json({ ok: false, error: "origin" }, 403);

  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_BODY) return json({ ok: false, error: "too-large" }, 413);

  const type = request.headers.get("content-type") || "";
  const isForm = !type.includes("application/json");
  let data;
  try {
    data = isForm ? Object.fromEntries(await request.formData()) : await request.json();
  } catch {
    return json({ ok: false, error: "bad-body" }, 400);
  }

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

  await env.FEEDBACK_DB.prepare(
    "INSERT INTO feedback (email, plays, where_play, wish, source, country) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(email || null, plays || null, where || null, wish || null, source || null, request.cf?.country || null).run();

  return done();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const routes = { "/api/subscribe": subscribe, "/api/feedback": feedback };
    const handler = routes[url.pathname];
    if (handler) {
      try {
        return await handler(request, env, url);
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
