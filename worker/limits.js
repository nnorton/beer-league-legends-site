// Per-visitor rate limits in D1 (table rate_log). A visitor is their IP, hashed with a
// secret salt so no raw IP is ever stored; rows older than a day are deleted.
// Buckets: "feedback", "team" (form posts), "admin-fail" (wrong dashboard passwords),
// "poster" (one counted scan per visitor per half hour), "visit" (one counted home page or
// devlog visit per visitor per half hour).

async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The hashed visitor key, or "" when there is no IP (never happens behind Cloudflare). */
export async function visitorKey(env, request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  const salt = env.BUTTONDOWN_API_KEY || env.ADMIN_PASSWORD || "";
  return ip ? (await sha256(`${salt}:rate:${ip}`)).slice(0, 32) : "";
}

/** How many events this visitor had in the bucket over the last `minutes`. */
export async function recent(env, bucket, key, minutes) {
  if (!key || !env.FEEDBACK_DB) return 0;
  const row = await env.FEEDBACK_DB.prepare(
    "SELECT COUNT(*) AS n FROM rate_log WHERE bucket = ? AND key_hash = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', ?)"
  ).bind(bucket, key, `-${Math.round(minutes)} minutes`).first();
  return (row && row.n) || 0;
}

/** Record one event for this visitor (and clear out rows older than a day). */
export async function note(env, bucket, key) {
  if (!key || !env.FEEDBACK_DB) return;
  await env.FEEDBACK_DB.batch([
    env.FEEDBACK_DB.prepare("INSERT INTO rate_log (bucket, key_hash) VALUES (?, ?)").bind(bucket, key),
    env.FEEDBACK_DB.prepare("DELETE FROM rate_log WHERE created_at < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 day')"),
  ]);
}

/** True if the visitor already used up `limit` events in the last `minutes`; otherwise records one. */
export async function overLimit(env, bucket, request, limit, minutes) {
  const key = await visitorKey(env, request);
  if (!key) return false;
  if ((await recent(env, bucket, key, minutes)) >= limit) return true;
  await note(env, bucket, key);
  return false;
}
