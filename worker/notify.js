// Email the owner about each new suggestion or team signup, through Cloudflare Email
// Sending's send_email binding (NOTIFY in wrangler.jsonc). Needs Email Sending on for the
// domain, and the NOTIFY_TO secret must name a verified destination address (the free plan
// sends to those only). The address lives only in that secret, never in this public repo.

const MAX_PER_HOUR = 30; // a bot flood fills the dashboard, not the owner's inbox
const SITE = "https://playbeerleaguelegends.com";

const oneLine = (s) => String(s ?? "").replace(/[\r\n]+/g, " ").trim();

// RFC 2047 encoded-word so any team name or emoji survives in the subject line
function encodeHeader(text) {
  const bytes = new TextEncoder().encode(oneLine(text));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return `=?UTF-8?B?${btoa(bin)}?=`;
}

function base64Body(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/.{1,76}/g, "$&\r\n");
}

async function tooMany(env) {
  const row = await env.FEEDBACK_DB.prepare(
    `SELECT (SELECT COUNT(*) FROM feedback WHERE created_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 hour'))
          + (SELECT COUNT(*) FROM teams WHERE created_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 hour')) AS n`
  ).first();
  return row && row.n > MAX_PER_HOUR;
}

/**
 * @param {object} env  Worker env (NOTIFY binding, NOTIFY_TO secret, FEEDBACK_DB)
 * @param {{subject: string, body: string, replyTo?: string}} msg
 * @returns {Promise<string>} "sent" | "off" | "throttled"
 */
export async function notifyOwner(env, { subject, body, replyTo }) {
  if (!env.NOTIFY || !env.NOTIFY_TO) return "off";
  if (await tooMany(env)) return "throttled";
  const { EmailMessage } = await import("cloudflare:email");
  const from = env.NOTIFY_FROM || "notify@playbeerleaguelegends.com";
  const to = oneLine(env.NOTIFY_TO);
  const headers = [
    `From: Beer League Legends <${from}>`,
    `To: <${to}>`,
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@playbeerleaguelegends.com>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ];
  // replyTo is a validated email address (no spaces or line breaks), so "Reply" writes back to them
  if (replyTo && /^[^\s@<>]+@[^\s@<>]+$/.test(replyTo)) headers.push(`Reply-To: <${replyTo}>`);
  const raw = headers.join("\r\n") + "\r\n\r\n" + base64Body(body + `\n\nEverything so far: ${SITE}/admin/\n`);
  await env.NOTIFY.send(new EmailMessage(from, to, raw));
  return "sent";
}

const show = (v) => (v == null || v === "" ? "-" : String(v));
const row = (label, value) => `${(label + ":").padEnd(17)}${value}`;
const PLAYS = { "12-inch": "12-inch", "16-inch": "16-inch", both: "Both", neither: "Neither (just likes the game)" };
const LEAGUES = { mens: "Men's", coed: "Co-ed", other: "Something else" };

export function teamEmail(t) {
  return {
    subject: `New team signup: ${t.team}`,
    replyTo: t.email,
    body: [
      `${t.team} wants to be in Beer League Legends.`,
      "",
      row("Contact", `${t.email}  (hit Reply to write back)`),
      row("Where they play", show(t.where)),
      row("Plays", show(PLAYS[t.plays] || t.plays)),
      row("League", show(LEAGUES[t.league] || t.league)),
      row("Wants updates", t.updates ? "yes (added to the email list)" : "no"),
      "",
      "Anything else:",
      show(t.note),
    ].join("\n"),
  };
}

export function feedbackEmail(f) {
  const gist = f.wish ? f.wish.slice(0, 60) + (f.wish.length > 60 ? "..." : "") : `plays ${show(PLAYS[f.plays] || f.plays)}`;
  return {
    subject: `New suggestion: ${gist}`,
    replyTo: f.email || undefined,
    body: [
      row("From", f.email ? `${f.email}  (hit Reply to write back)` : "a visitor who didn't leave an email"),
      row("Plays", show(PLAYS[f.plays] || f.plays)),
      row("Where they play", show(f.where)),
      row("Form", `${show(f.source)}${f.country ? ` (${f.country})` : ""}`),
      "",
      "What they want to see in the game:",
      show(f.wish),
    ].join("\n"),
  };
}
