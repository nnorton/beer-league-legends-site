#!/usr/bin/env node
// Browser smoke test of the built site, on a phone-sized viewport.
//   npm run dev            (in another terminal: serves dist/ on :8788)
//   npm run smoke          (or: node tools/smoke.mjs http://127.0.0.1:8788)
//
// NO test signup ever reaches the real list: the browser's calls to /api/subscribe are
// answered by this script (request interception), so it is safe against production too,
// and buttondown.com is mapped to a dead port with its form posts answered by a stub.
// Against a local `npm run dev` it also tests the Worker's /api/subscribe directly,
// with Buttondown's API replaced by a mock on :8799 (see the dev script's --var flags).

import puppeteer from "puppeteer-core";
import { existsSync } from "node:fs";
import { createServer } from "node:http";

const BASE = process.argv[2] || "http://127.0.0.1:8788";
const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(BASE);
const browserPath = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean).find((p) => existsSync(p));
if (!browserPath) throw new Error("No Chrome/Edge found; set CHROME_PATH.");

const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// What the browser tests' fake /api/subscribe answers, by email.
const MOCK_SUBSCRIBE = {
  "already@example.com": { status: 200, json: { ok: true, status: "already" } },
  "slow@example.com": { status: 429, json: { ok: false, error: "slow", fallback: true } },
};

// Google's tag doesn't load on a local address, so its test opens the local build under the real name.
const TAG_BASE = LOCAL ? "http://playbeerleaguelegends.com" : BASE;

const browser = await puppeteer.launch({
  executablePath: browserPath,
  headless: true,
  args: [
    "--host-resolver-rules=MAP buttondown.com 127.0.0.1:9, MAP *.buttondown.com 127.0.0.1:9" + (LOCAL ? `, MAP playbeerleaguelegends.com ${new URL(BASE).host}` : ""),
    "--autoplay-policy=no-user-gesture-required",
    // the stand-in real name is plain http on this machine: don't let Chrome switch it to https
    ...(LOCAL ? ["--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable,HttpsFirstModeV2"] : []),
  ],
});

async function newPage(path = "/", { person = false } = {}) {
  const page = await browser.newPage();
  // Automated browsers don't send the visit ping; `person` makes this page look like a person's.
  if (person) await page.evaluateOnNewDocument(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/buttondown|ERR_CONNECTION_REFUSED/i.test(m.text())) page.errors.push(`console: ${m.text()}`); });
  page.on("requestfailed", (r) => {
    if (/buttondown/.test(r.url())) return;
    // switching trailers (or closing one) mid-download cancels that video's request: expected
    if (/\/media\/video\//.test(r.url()) && /ERR_ABORTED/.test(r.failure()?.errorText || "")) return;
    page.errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText || ""}`);
  });
  page.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(BASE)) page.errors.push(`HTTP ${r.status()}: ${r.url()}`); });
  page.subscribeCalls = [];
  page.teamCalls = [];
  page.buttondownPosts = [];
  page.visitCalls = [];
  page.googleCalls = [];
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    if (req.isInterceptResolutionHandled()) return;
    const url = req.url();
    if (url.startsWith(BASE + "/api/subscribe")) {
      let body = {};
      try { body = JSON.parse(req.postData() || "{}"); } catch { /* keep {} */ }
      page.subscribeCalls.push(body);
      const reply = MOCK_SUBSCRIBE[body.email] || { status: 200, json: { ok: true, status: "subscribed" } };
      return req.respond({ status: reply.status, contentType: "application/json", body: JSON.stringify(reply.json) });
    }
    // visit pings never reach the Worker from here, so test runs never count as traffic
    if (new URL(url).pathname === "/api/visit") {
      try { page.visitCalls.push(JSON.parse(req.postData() || "{}")); } catch { page.visitCalls.push({}); }
      return req.respond({ status: 200, contentType: "application/json", body: '{"ok":true}' });
    }
    if (url.startsWith(BASE + "/api/team")) {
      let body = {};
      try { body = JSON.parse(req.postData() || "{}"); } catch { /* keep {} */ }
      page.teamCalls.push(body);
      return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, updates: body.updates ? "subscribed" : null }) });
    }
    // Against a deployed site, don't write test answers into the real feedback table.
    if (!LOCAL && url.startsWith(BASE + "/api/feedback")) {
      return req.respond({ status: 200, contentType: "application/json", body: '{"ok":true}' });
    }
    // nothing reaches the owner's Google Analytics from here either
    if (/^https:\/\/([a-z0-9-]+\.)*(googletagmanager|google-analytics|analytics\.google)\.com\//.test(url)) {
      page.googleCalls.push(url);
      return req.respond({ status: 200, contentType: "application/javascript", body: "window.__googleTag = true;" });
    }
    if (/^https?:\/\/([a-z0-9-]+\.)*buttondown\.com\//.test(url)) {
      page.buttondownPosts.push(req.postData() || "");
      return req.respond({ status: 200, contentType: "text/html", body: "<!doctype html><title>stub</title><h1>Buttondown stub</h1>" });
    }
    req.continue();
  });
  await page.evaluateOnNewDocument(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`), true);
    window.__sent = [];
    document.addEventListener("formdata", (e) => window.__sent.push([...e.formData.entries()]), true);
  });
  await page.goto(BASE + path, { waitUntil: "load" });
  return page;
}

try {
  // ---------- home ----------
  const page = await newPage("/");
  await sleep(2500);

  const vid = await page.$eval(".js-hero-video", (v) => ({ src: v.currentSrc, paused: v.paused, ready: v.readyState }));
  check("hero video loads the phone-size loop and plays", /hero-\d+-480\.(webm|mp4)$/.test(vid.src) && !vid.paused, JSON.stringify(vid));

  // sticky phone CTA: hidden at the hero form, shown once no signup form is on screen
  let bar = await page.$eval(".js-cta-bar", (b) => b.classList.contains("is-shown"));
  await page.evaluate(() => document.getElementById("career").scrollIntoView());
  await sleep(700);
  const barMid = await page.$eval(".js-cta-bar", (b) => b.classList.contains("is-shown"));
  check("sticky phone CTA appears once the hero form scrolls away", bar === false && barMid === true, JSON.stringify({ atHero: bar, midPage: barMid }));
  await page.click(".js-cta-bar-btn");
  await sleep(1800);
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
  bar = await page.$eval(".js-cta-bar", (b) => b.classList.contains("is-shown"));
  check("tapping it focuses the closing signup form and the bar steps aside", focused === "email-final" && bar === false, JSON.stringify({ focused, bar }));
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(500);

  const form = "form[data-form='hero']";
  const box = ".signup[data-signup='hero']";
  const extraFields = await page.$$eval(".js-signup", (fs) => fs.flatMap((f) => [...f.elements].map((e) => e.name).filter((n) => n && !["email", "embed"].includes(n))));
  check("signup forms ask for the email and nothing else", extraFields.length === 0, extraFields.join(","));
  // invalid email
  await page.type(`${form} input[type=email]`, "nope");
  await page.click(`${form} button[type=submit]`);
  let st = await page.$eval(form, (f) => ({ invalid: f.querySelector("input[type=email]").getAttribute("aria-invalid"), msg: f.querySelector(".field-msg").textContent, path: location.pathname, sent: window.__sent.length }));
  check("invalid email shows an inline error and doesn't submit", st.invalid === "true" && st.msg.length > 10 && st.path === "/" && st.sent === 0, JSON.stringify(st));

  // empty email
  await page.$eval(`${form} input[type=email]`, (i) => { i.value = ""; });
  await page.click(`${form} button[type=submit]`);
  st = await page.$eval(form, (f) => f.querySelector(".field-msg").textContent);
  check("empty email asks for an email", /Enter your email/.test(st), st);

  // typo suggestion
  await page.$eval(`${form} input[type=email]`, (i) => { i.value = ""; });
  await page.type(`${form} input[type=email]`, "pat@gmial.com");
  await page.click(`${form} button[type=submit]`);
  st = await page.$eval(form, (f) => f.querySelector(".field-msg").textContent);
  check("common domain typo gets a suggestion", st.includes("pat@gmail.com"), st);
  await page.click(`${form} .field-msg button`);
  st = await page.$eval(`${form} input[type=email]`, (i) => i.value);
  check("tapping the suggestion fixes the email", st === "pat@gmail.com", st);

  // valid submit -> /api/subscribe (answered by the mock above), success shown in place
  await page.$eval(`${form} input[type=email]`, (i) => { i.value = ""; });
  await page.type(`${form} input[type=email]`, "smoke-test@example.com");
  const pagesBefore = (await browser.pages()).length;
  await page.click(`${form} button[type=submit]`);
  await sleep(1000);
  st = await page.evaluate((sel, boxSel) => {
    const f = document.querySelector(sel);
    const b = document.querySelector(boxSel);
    return {
      fieldsHidden: f.hidden, doneShown: !b.querySelector(".signup-done").hidden,
      title: b.querySelector(".js-done-title").textContent, copy: b.querySelector(".js-done-copy").textContent,
      path: location.pathname,
    };
  }, form, box);
  const pagesAfter = (await browser.pages()).length;
  check("valid submit sends the email, which form and which page to /api/subscribe (a direct visit: no campaign)",
    page.subscribeCalls.length === 1 && JSON.stringify(page.subscribeCalls[0]) === '{"email":"smoke-test@example.com","source":"hero","page":"/"}',
    JSON.stringify(page.subscribeCalls));
  check("no popup, no new tab, nothing posted to Buttondown's page", pagesAfter === pagesBefore && page.buttondownPosts.length === 0,
    JSON.stringify({ pagesBefore, pagesAfter, posts: page.buttondownPosts.length }));
  check("success says \"You're subscribed\" in place, names the email, nothing to confirm",
    st.fieldsHidden && st.doneShown && st.title === "You're subscribed" && st.copy.includes("smoke-test@example.com") && /Nothing to confirm/.test(st.copy),
    JSON.stringify(st));
  check("conversion: URL becomes /thanks/ (Web Analytics page view)", st.path === "/thanks/", st.path);

  // share prompt
  const shareShown = await page.$eval(`${box} .js-share`, (b) => !b.hidden);
  await page.click(`${box} .js-copy`);
  await sleep(300);
  st = await page.$eval(`${box} .share-status`, (s) => s.textContent);
  check("share prompt: copy link gives feedback", st.length > 5, `${st} (Web Share button shown: ${shareShown})`);

  // optional feedback after signup -> /api/feedback (local D1 under wrangler dev)
  const fbEmail = await page.$eval(`${box} .js-feedback-email`, (i) => i.value);
  check("feedback form knows the email they just signed up with", fbEmail === "smoke-test@example.com", fbEmail);
  await page.click(`${box} .js-feedback button[type=submit]`);
  await sleep(200);
  st = await page.$eval(`${box} .feedback-msg`, (m) => m.textContent);
  check("empty feedback asks for an answer instead of sending", /Pick an answer/.test(st), st);
  await page.click(`${box} .js-feedback input[value='16-inch']`);
  await page.type(`${box} .js-feedback input[name=where]`, "Smoke test park");
  await page.type(`${box} .js-feedback textarea[name=wish]`, "Automated smoke test, please ignore.");
  await page.click(`${box} .js-feedback button[type=submit]`);
  await sleep(1200);
  st = await page.$eval(`${box} .js-feedback`, (f) => ({ sent: f.classList.contains("is-sent"), msg: f.querySelector(".feedback-msg").textContent }));
  check("feedback saves to /api/feedback and says thanks", st.sent && /Thanks/.test(st.msg), JSON.stringify(st));
  bar = await page.$eval(".js-cta-bar", (b) => b.classList.contains("is-shown"));
  check("sticky CTA stays hidden after signing up", bar === false);

  // final form still independent
  st = await page.$eval("form[data-form='final']", (d) => !d.hidden);
  check("the other signup form is untouched", st);

  // lightbox
  await page.click(".gallery .js-shot");
  await sleep(300);
  st = await page.evaluate(() => ({ open: document.querySelector(".js-lightbox").open, src: document.querySelector(".js-lightbox-img").getAttribute("src"), count: document.querySelector(".js-lightbox-count").textContent }));
  check("gallery opens the lightbox with the full-size shot", st.open && /-1080\.webp$/.test(st.src) && st.count === "1 / 8", JSON.stringify(st));
  await page.keyboard.press("ArrowRight");
  st = await page.$eval(".js-lightbox-count", (c) => c.textContent);
  check("arrow keys step through screenshots", st === "2 / 8", st);
  await page.keyboard.press("Escape");
  await sleep(200);
  st = await page.$eval(".js-lightbox", (d) => d.open);
  check("Escape closes the lightbox", st === false);

  // the park cards: a real picture on each, opening the parks' own set of 16:9 shots
  const parkCards = (await page.$$(".parks .park:not(.park--soon)")).length;
  await page.click(".parks .js-shot");
  await sleep(400);
  st = await page.evaluate(() => { const i = document.querySelector(".js-lightbox-img"); return { src: i.getAttribute("src"), loaded: i.naturalWidth > 0, wide: +(i.clientWidth / i.clientHeight).toFixed(2), count: document.querySelector(".js-lightbox-count").textContent }; });
  check("a park's picture opens full size, in the parks' own set", st.loaded && st.wide === 1.78 && /^\/media\/parks\/.*-1600\.webp$/.test(st.src) && st.count === "1 / " + parkCards, JSON.stringify(st));
  await page.keyboard.press("Escape");
  await sleep(200);

  // trailers: the hero link plays trailer 2 (vertical); the gallery has both
  const trailerState = () => page.evaluate(() => {
    const d = document.querySelector(".js-trailer-dialog"), v = d.querySelector(".js-trailer-video");
    return { open: d.open, tall: d.classList.contains("trailer--tall"), src: v.currentSrc || v.getAttribute("src"), poster: v.getAttribute("poster"), paused: v.paused, ratio: +(v.clientWidth / v.clientHeight).toFixed(3) };
  });
  await page.click(".trailer-link.js-trailer");
  await sleep(800);
  st = await trailerState();
  check("trailer 2 opens from the hero in a tall (9:16) player and plays with sound", st.open && st.tall && /trailer-2\.mp4$/.test(st.src) && /trailer-2-poster/.test(st.poster) && !st.paused && Math.abs(st.ratio - 0.5625) < 0.01, JSON.stringify(st));
  await page.keyboard.press("Escape");
  await sleep(200);
  st = await page.$eval(".js-trailer-video", (v) => v.paused);
  check("closing the trailer pauses it", st === true);
  await page.click('.gallery a.js-trailer[data-video$="/trailer.mp4"]');
  await sleep(800);
  st = await trailerState();
  check("trailer 1 still plays from the gallery, in its 4:5 player", st.open && !st.tall && /\/trailer\.mp4$/.test(st.src) && /\/trailer-poster\.webp$/.test(st.poster) && !st.paused && Math.abs(st.ratio - 0.8) < 0.01, JSON.stringify(st));
  await page.keyboard.press("Escape");
  await sleep(200);
  // the five videos about the modes: each card plays its own in the tall player, and so do the links in the sections
  const modeLinks = await page.$$(".videos a.js-trailer, a.watch-link.js-trailer");
  const played = [];
  for (const link of modeLinks) {
    const want = await link.evaluate((el) => { el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); return { href: el.dataset.video, title: el.dataset.title }; });
    await link.click();
    await page.waitForFunction(() => { const v = document.querySelector(".js-trailer-video"); return v.readyState >= 2 && !v.paused && v.currentTime > 0; }, { timeout: 8000 }).catch(() => {});
    const got = await trailerState();
    const label = await page.$eval(".js-trailer-dialog", (d) => d.getAttribute("aria-label"));
    const ok = got.open && got.tall && !got.paused && got.src.endsWith(want.href) && got.poster === want.href.replace(".mp4", "-poster.webp") && label === want.title + " video" && Math.abs(got.ratio - 0.5625) < 0.01;
    played.push(ok ? "ok" : JSON.stringify({ want, got, label }));
    await page.keyboard.press("Escape");
    await sleep(150);
  }
  check("all five mode videos play from their cards, and three from their sections", played.length === 8 && played.every((p) => p === "ok"), played.join(", "));
  const sizes = await page.evaluate(() => Promise.all([...new Set([...document.querySelectorAll("a.js-trailer")].map((a) => a.dataset.video))].map((u) => fetch(u, { method: "HEAD" }).then((r) => `${r.status} ${r.headers.get("content-type")}`))));
  check("the trailers and the five mode videos are served as video", sizes.length === 7 && sizes.every((s) => /^200 video\/mp4/.test(s)), sizes.join(", "));
  st = await page.evaluate(() => { const a = [...document.querySelectorAll("#teams .league-col li")].find((li) => /^Duck Boys/.test(li.textContent.trim()))?.querySelector("a"); return a && { href: a.getAttribute("href"), target: a.target, rel: a.rel, text: a.textContent }; });
  check("the Duck Boys link to their Instagram from the league list (new tab)", st && st.href === "https://www.instagram.com/duckboyssoftball/" && st.target === "_blank" && /noopener/.test(st.rel) && /@duckboyssoftball/.test(st.text), JSON.stringify(st));

  // news line (the news changes; the link has to land on a section of this page)
  st = await page.evaluate(() => { const href = document.querySelector(".news")?.getAttribute("href") || ""; return { href, found: /^#[\w-]+$/.test(href) && !!document.querySelector(`main section${href}`) }; });
  check("news line goes to a section of the page", st.found, JSON.stringify(st));

  // soundtrack: the game's own album leads, linked out to Spotify
  st = await page.evaluate(() => ({
    first: document.querySelector("#soundtrack a[href*='spotify']")?.getAttribute("href"),
    clips: [...document.querySelectorAll(".js-track audio")].map((a) => a.getAttribute("src")),
  }));
  check("the soundtrack's first Spotify link is the game's album", st.first === "https://open.spotify.com/album/37nOKfUOxz0B71bGZEjRym", JSON.stringify(st));
  const clipStatus = await page.evaluate((srcs) => Promise.all(srcs.map((s) => fetch(s, { method: "HEAD" }).then((r) => `${r.status} ${r.headers.get("content-type")}`))), st.clips);
  check("every soundtrack clip is there", st.clips.length === 6 && clipStatus.every((s) => /^200 audio\//.test(s)), clipStatus.join(", "));
  const autoplaying = await page.$$eval(".js-track audio", (as) => as.some((a) => !a.paused));
  check("no soundtrack audio plays on its own", !autoplaying);
  const btns = await page.$$(".js-track-play");
  await btns[0].click();
  await sleep(1200);
  st = await page.$$eval(".js-track", (ts) => ts.map((t) => ({ pressed: t.querySelector(".js-track-play").getAttribute("aria-pressed"), paused: t.querySelector("audio").paused })));
  check("play button starts a clip", st[0].pressed === "true" && !st[0].paused, JSON.stringify(st[0]));
  await btns[1].click();
  await sleep(800);
  st = await page.$$eval(".js-track audio", (as) => as.map((a) => a.paused));
  check("starting another clip pauses the first", st[0] === true && st[1] === false, JSON.stringify(st));
  await btns[1].click();

  check("home page: no console errors or failed requests", page.errors.length === 0, page.errors.join(" | "));
  await page.close();

  // ---------- other signup outcomes (fresh pages) ----------
  {
    const p = await newPage("/");
    const f = "form[data-form='final']", b = ".signup[data-signup='final']";
    await p.type(`${f} input[type=email]`, "already@example.com");
    await p.click(`${f} button[type=submit]`);
    await sleep(800);
    const s2 = await p.$eval(b, (x) => ({ shown: !x.querySelector(".signup-done").hidden, title: x.querySelector(".js-done-title").textContent, copy: x.querySelector(".js-done-copy").textContent }));
    check("an address already on the list hears \"Already on the list\"", s2.shown && /Already on the list/.test(s2.title) && s2.copy.includes("already@example.com"), JSON.stringify(s2));
    await p.close();
  }
  {
    const p = await newPage("/");
    const f = "form[data-form='hero']";
    await p.type(`${f} input[type=email]`, "slow@example.com");
    const before = (await browser.pages()).length;
    await Promise.all([p.waitForNavigation({ timeout: 6000 }).catch(() => null), p.click(`${f} button[type=submit]`)]);
    const posted = new URLSearchParams(p.buttondownPosts[0] || "");
    const after = (await browser.pages()).length;
    check("rate-limited or failed signups fall back to Buttondown's own form (same tab)",
      posted.get("email") === "slow@example.com" && posted.get("embed") === "1" && /buttondown\.com/.test(p.url()) && after === before,
      JSON.stringify({ posted: p.buttondownPosts, url: p.url(), before, after }));
    await p.close();
  }

  // ---------- put your team in the game ----------
  {
    const p = await newPage("/");
    const t = ".js-team";
    await p.$eval("#team-form", (el) => el.scrollIntoView());
    await p.click(`${t} button[type=submit]`);
    await sleep(200);
    let s3 = await p.$eval("#team-name-msg", (m) => m.textContent);
    check("team form: no team name asks for one", /team called/.test(s3) && p.teamCalls.length === 0, s3);
    await p.type("#team-name", "Smoke Test Softball");
    await p.type("#team-email", "nope");
    await p.click(`${t} button[type=submit]`);
    await sleep(200);
    s3 = await p.$eval("#team-email-msg", (m) => m.textContent);
    check("team form: a bad email gets an inline error", /email/.test(s3) && p.teamCalls.length === 0, s3);
    await p.$eval("#team-email", (i) => { i.value = ""; });
    await p.type("#team-email", "captain@example.com");
    await p.type("#team-where", "Smoke Test Park");
    await p.click(`${t} input[name=plays][value='16-inch']`);
    await p.click(`${t} input[name=league][value='coed']`);
    await p.type("#team-note", "Automated smoke test, please ignore.");
    const ticked = await p.$eval(`${t} input[name=updates]`, (c) => c.checked);
    await p.click(`${t} input[name=updates]`);
    await p.click(`${t} button[type=submit]`);
    await sleep(900);
    const call = p.teamCalls[0] || {};
    check("team form: the updates box starts unticked", ticked === false);
    check("team form: sends team, email, where, game, league, note and the updates opt-in",
      call.team === "Smoke Test Softball" && call.email === "captain@example.com" && call.where === "Smoke Test Park" &&
      call.plays === "16-inch" && call.league === "coed" && /smoke test/.test(call.note || "") && call.updates === "1",
      JSON.stringify(call));
    s3 = await p.evaluate(() => ({
      done: document.querySelector(".team-card").classList.contains("is-done"),
      title: document.querySelector(".js-team-done-title").textContent,
      copy: document.querySelector(".js-team-done-copy").textContent,
      formShown: getComputedStyle(document.querySelector(".js-team")).display !== "none",
      path: location.pathname,
      bar: document.querySelector(".js-cta-bar").classList.contains("is-shown"),
    }));
    check("team form: thanks by team name, names the email, confirms updates",
      s3.done && !s3.formShown && s3.title.includes("Smoke Test Softball") && s3.copy.includes("captain@example.com") && /updates too/.test(s3.copy),
      JSON.stringify(s3));
    check("team form: opting in to updates counts as a signup (/thanks/, no sticky bar)", s3.path === "/thanks/" && !s3.bar, JSON.stringify(s3));
    check("team section: lists the league and open slots", await p.$$eval(".league-open a", (as) => as.length === 2 && as.every((a) => a.getAttribute("href") === "#team-form")));
    await p.close();
  }

  // ---------- other pages ----------
  for (const path of ["/devlog/", "/devlog/the-sign-up-sheet-is-open/", "/faq/", "/privacy/", "/16-inch-softball/", "/thanks/", "/definitely-not-a-page"]) {
    const p = await newPage(path);
    await sleep(400);
    const info = await p.evaluate(() => ({ h1: document.querySelector("h1")?.textContent.trim(), forms: document.querySelectorAll(".js-signup").length, ids: [...document.querySelectorAll(".js-signup")].map((f) => f.dataset.form).join(" "), wide: document.documentElement.scrollWidth > innerWidth, share: document.querySelectorAll(".js-copy").length, feedback: document.querySelectorAll(".js-feedback").length }));
    const okShape = path === "/thanks/" ? info.share > 0 && info.feedback === 1 : path === "/16-inch-softball/" ? info.ids === "guide guide-end" && !info.wide : /^\/(devlog|faq|privacy)/.test(path) ? info.forms === 1 : /Foul ball/.test(info.h1 || "");
    check(`${path} renders (${info.h1})`, info.h1 && okShape && p.errors.filter((e) => !(path.includes("definitely-not") && /404/.test(e))).length === 0, p.errors.join(" | "));
    await p.close();
  }
  // ---------- each video's own page, and what search engines and AI assistants read ----------
  try {
    const p = await newPage("/");
    const links = await p.evaluate(() => [...new Set([...document.querySelectorAll("a.js-trailer")].map((a) => a.getAttribute("href")))]);
    await p.close();
    const bad = [];
    for (const path of links) {
      const v = await newPage(path);
      const st = await v.evaluate(async () => {
        const el = document.querySelector("main video.watch-video");
        el.muted = true;
        await el.play().catch(() => {});
        await new Promise((r) => { const t0 = Date.now(); const tick = () => (el.currentTime > 0 || Date.now() - t0 > 8000 ? r() : setTimeout(tick, 50)); tick(); });
        el.pause();
        const box = el.getBoundingClientRect();
        return { playing: el.currentTime > 0, seen: box.width > 150 && box.top < innerHeight * .75, forms: document.querySelectorAll('.js-signup[data-form="video"]').length, more: document.querySelectorAll(".watch-more a").length, wide: document.documentElement.scrollWidth > innerWidth, ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)["@graph"][0]["@type"])[0] };
      });
      if (!st.playing || !st.seen || st.forms !== 1 || st.more !== links.length - 1 || st.wide || st.ld !== "VideoObject" || v.errors.length) bad.push(path + " " + JSON.stringify(st) + v.errors.join(" | "));
      await v.close();
    }
    check("each of the seven videos has its own page that plays it, with one signup form", links.length === 7 && !bad.length, links.length + " " + bad.join("; "));
    const text = async (u) => { const r = await fetch(BASE + u); return [r.status, r.headers.get("content-type") || "", await r.text()]; };
    const [rs, , robots] = await text("/robots.txt");
    check("robots.txt lets every crawler in and names the sitemap", rs === 200 && /User-agent: \*\s+Allow: \//.test(robots) && !/Disallow: \S/.test(robots) && /Sitemap: https:\/\/playbeerleaguelegends\.com\/sitemap\.xml/.test(robots), robots.slice(0, 200));
    const [, , map] = await text("/sitemap.xml");
    const locs = [...map.matchAll(/<loc>https:\/\/playbeerleaguelegends\.com([^<]*)<\/loc>/g)].map((m) => m[1]);
    const gone = (await Promise.all(locs.map(async (u) => { const r = await fetch(BASE + u, { redirect: "manual", headers: { "user-agent": "bll-smoke-test bot" } }); return r.status === 200 && /content="index,follow"/.test(await r.text()) ? "" : u + " " + r.status; }))).filter(Boolean);
    check("every page in the sitemap opens directly and can be indexed", locs.length >= 13 && links.every((l) => locs.includes(l)) && locs.includes("/faq/") && locs.includes("/privacy/") && locs.includes("/16-inch-softball/") && !gone.length, gone.join(", ") || locs.length);
    const inMap = [...map.matchAll(/<url><loc>[^<]*(\/videos\/[^<]+)<\/loc>(?:(?!<\/url>)[\s\S])*?<video:thumbnail_loc>https:\/\/playbeerleaguelegends\.com([^<]+)<[\s\S]*?<video:content_loc>https:\/\/playbeerleaguelegends\.com([^<]+)</g)];
    const missing = (await Promise.all(inMap.flatMap((m) => [m[2], m[3]]).map(async (u) => ((await fetch(BASE + u, { method: "HEAD" })).ok ? "" : u)))).filter(Boolean);
    check("the sitemap lists all seven videos, with files that exist", inMap.length === 7 && !missing.length, inMap.length + " " + missing.join(", "));
    const [ls, lt, llms] = await text("/llms.txt");
    check("llms.txt is plain text about the game", ls === 200 && /^text\/plain/.test(lt) && /^# Beer League Legends/.test(llms) && !/\{\{/.test(llms), lt);
  } catch (err) {
    check("video pages and search files", false, String(err && err.message));
  }

  // ---------- /poster: where the poster's QR code lands ----------
  try {
    const res = await fetch(BASE + "/poster", { redirect: "manual", headers: { "user-agent": "bll-smoke-test bot" } });
    const html = await res.text();
    check("poster: /poster opens directly (no redirect) and stays out of search results",
      res.status === 200 && /<meta name="robots" content="noindex/.test(html) && /rel="canonical" href="[^"]*\/poster"/.test(html), String(res.status));
    const p = await newPage("/poster");
    await sleep(1200);
    const st = await p.evaluate(() => {
      const btn = document.querySelector('form[data-form="poster"] button[type=submit]');
      const r = btn && btn.getBoundingClientRect();
      return { h1: (document.querySelector("h1") || {}).textContent, forms: document.querySelectorAll(".js-signup").length, btnBottom: r ? Math.round(r.bottom) : null, vh: innerHeight };
    });
    check("poster: one signup form, button on the first screen of a phone", st.forms === 1 && st.btnBottom && st.btnBottom <= st.vh, JSON.stringify(st));
    await p.type("#email-poster", "poster-test@example.com");
    await p.click('form[data-form="poster"] button[type=submit]');
    await sleep(1000);
    const done = await p.evaluate(() => ({
      shown: !document.querySelector('[data-signup="poster"] .signup-done').hidden,
      title: document.querySelector('[data-signup="poster"] .js-done-title').textContent, path: location.pathname,
    }));
    check("poster: signing up sends source \"poster\" and says You're subscribed in place",
      p.subscribeCalls.length === 1 && p.subscribeCalls[0].source === "poster" && p.subscribeCalls[0].email === "poster-test@example.com" &&
      done.shown && done.title === "You're subscribed" && done.path === "/thanks/", JSON.stringify({ calls: p.subscribeCalls, done }));
    check("poster: no console errors or failed requests", p.errors.length === 0, p.errors.join(" | "));
    await p.close();
  } catch (err) {
    check("poster page", false, String(err && err.message));
  }
  // ---------- campaign tagging: physical (poster) vs digital ----------
  try {
    const p = await newPage("/devlog/");
    await p.evaluate(() => localStorage.removeItem("bll-attr"));
    await p.goto(BASE + "/poster", { waitUntil: "load" });
    await p.goto(BASE + "/devlog/", { waitUntil: "load" });
    await p.type("#email-devlog", "poster-later@example.com");
    await p.click('form[data-form="devlog"] button[type=submit]');
    await sleep(1000);
    const c1 = p.subscribeCalls[p.subscribeCalls.length - 1] || {};
    check("campaigns: scan the poster, sign up later on another page: still tagged as the poster",
      c1.email === "poster-later@example.com" && c1.source === "devlog" && c1.landing === "/poster" && !c1.utm_medium, JSON.stringify(c1));
    await p.evaluate(() => localStorage.removeItem("bll-attr"));
    await p.goto(BASE + "/?utm_source=Instagram&utm_medium=social&utm_campaign=launch-teaser#teams", { waitUntil: "load" });
    const addr = await p.evaluate(() => location.search + location.hash);
    await p.goto(BASE + "/devlog/", { waitUntil: "load" });
    await p.type("#email-devlog", "insta@example.com");
    await p.click('form[data-form="devlog"] button[type=submit]');
    await sleep(1000);
    const c2 = p.subscribeCalls[p.subscribeCalls.length - 1] || {};
    check("campaigns: a tagged link (UTM) is remembered for the signup, and the address bar is tidied",
      addr === "#teams" && c2.utm_source === "Instagram" && c2.utm_medium === "social" && c2.utm_campaign === "launch-teaser" && c2.landing === "/",
      JSON.stringify({ addr, c2 }));
    check("campaigns: no console errors", p.errors.length === 0, p.errors.join(" | "));
    await p.evaluate(() => localStorage.removeItem("bll-attr"));
    await p.close();
  } catch (err) {
    check("campaign tagging", false, String(err && err.message));
  }

  // ---------- security: headers, and nothing on any page trips the CSP ----------
  try {
    const res = await fetch(BASE + "/", { headers: { "user-agent": "bll-smoke-test bot" } });
    const h = (n) => res.headers.get(n) || "";
    const csp = h("content-security-policy");
    check("security: pages send a strict Content-Security-Policy",
      /default-src 'self'/.test(csp) && /script-src 'self'( |;)/.test(csp) && !/unsafe-inline|unsafe-eval/.test(csp) && /object-src 'none'/.test(csp) && /frame-ancestors 'self'/.test(csp) && /base-uri 'self'/.test(csp), csp);
    check("security: HSTS, nosniff, framing, referrer, permissions and opener headers",
      /max-age=63072000; includeSubDomains/.test(h("strict-transport-security")) && h("x-content-type-options") === "nosniff" &&
      h("x-frame-options") === "SAMEORIGIN" && h("referrer-policy") === "strict-origin-when-cross-origin" &&
      /camera=\(\)/.test(h("permissions-policy")) && h("cross-origin-opener-policy") === "same-origin",
      JSON.stringify(Object.fromEntries([...res.headers].filter(([k]) => /security|policy|x-|cross/.test(k)))));
    const pr = await fetch(BASE + "/poster", { headers: { "user-agent": "bll-smoke-test bot" } });
    check("security: /poster (served through the Worker) gets the same headers", /default-src 'self'/.test(pr.headers.get("content-security-policy") || "") && /includeSubDomains/.test(pr.headers.get("strict-transport-security") || ""));
    const api = await fetch(BASE + "/api/feedback");
    check("security: API answers are nosniff, no-store and noindex",
      api.headers.get("x-content-type-options") === "nosniff" && api.headers.get("cache-control") === "no-store" && /noindex/.test(api.headers.get("x-robots-tag") || ""));
    const feedXml = await (await fetch(BASE + "/devlog/feed.xml")).text();
    const post = ((feedXml.match(/<link>([^<]*\/devlog\/[^<]+\/)<\/link>/) || [])[1] || "").replace(/^https?:\/\/[^/]+/, "");
    const violations = {};
    for (const path of ["/", "/poster", "/thanks/", "/faq/", "/privacy/", "/16-inch-softball/", "/videos/trailer-2/", "/devlog/", post, "/not-a-page"].filter(Boolean)) {
      const p = await newPage(path);
      await sleep(1500);
      await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(800);
      const v = await p.evaluate(() => window.__csp);
      if (v.length) violations[path] = v;
      await p.close();
    }
    check("security: no page breaks the Content-Security-Policy (home, poster, thanks, questions, privacy, the 16-inch guide, a video, devlog, a post, 404)", Object.keys(violations).length === 0, JSON.stringify(violations));
  } catch (err) {
    check("security headers and CSP", false, String(err && err.message));
  }

  // ---------- Google Analytics, through Tag Manager ----------
  try {
    const robot = await newPage("/");
    await sleep(500);
    check("google tag: automated browsers don't load it", robot.googleCalls.length === 0, JSON.stringify(robot.googleCalls));
    await robot.close();
    const p = await newPage("/", { person: true });
    await sleep(500);
    if (LOCAL) check("google tag: a local copy of the site doesn't load it", p.googleCalls.length === 0, JSON.stringify(p.googleCalls));
    p.googleCalls.length = 0;
    await p.goto(TAG_BASE + "/?utm_source=flyer&utm_medium=print&utm_campaign=bar-flyers", { waitUntil: "load" });
    await sleep(800);
    const g = await p.evaluate(() => ({ ran: window.__googleTag === true, csp: window.__csp, search: location.search, layer: window.dataLayer.map((a) => [...a].map((x) => (x instanceof Date ? "date" : x))) }));
    check("google tag: loads once for a person, and the CSP lets it", g.ran && g.csp.length === 0 && p.googleCalls.length === 1 && /gtm\.js\?id=GTM-[A-Z0-9]+$/.test(p.googleCalls[0]), JSON.stringify({ calls: p.googleCalls, csp: g.csp }));
    const [eu, rest, set, js] = g.layer;
    const adsOff = (c) => c && c[0] === "consent" && c[1] === "default" && ["ad_storage", "ad_user_data", "ad_personalization"].every((k) => c[2][k] === "denied");
    check("google tag: ads are off everywhere, and Europe gets no analytics cookies",
      adsOff(eu) && adsOff(rest) && eu[2].analytics_storage === "denied" && ["DE", "FR", "GB", "CH"].every((r) => eu[2].region.includes(r)) && rest[2].analytics_storage === "granted" && !rest[2].region, JSON.stringify(g.layer));
    check("google tag: a campaign link is passed on before the first page view", set && set[0] === "set" && set[1].campaign_source === "flyer" && set[1].campaign_medium === "print" && set[1].campaign_name === "bar-flyers" && js && js[0] === "js" && g.search === "", JSON.stringify({ set, js, search: g.search }));
    await p.evaluate(() => localStorage.removeItem("bll-attr"));
    await p.close();
    // the events Analytics can't see by itself, and nothing a visitor typed in any of them
    const e = await newPage("/");
    const events = () => e.evaluate(() => window.dataLayer.filter((a) => a[0] === "event").map((a) => [a[1], a[2]]));
    await e.evaluate(() => document.querySelector(".js-trailer").click());
    await e.evaluate(() => { document.querySelector(".js-trailer-dialog").close(); document.querySelector(".js-trailer").click(); document.querySelector(".js-trailer-dialog").close(); });
    const join = async (email) => { await e.$eval("#email-hero", (i, v) => { i.value = v; i.form.requestSubmit(); }, email); await sleep(700); };
    await join("new-fan@example.com");
    const sent = await events();
    check("google tag: a video played once and a signup each send one event, with no email in them",
      JSON.stringify(sent) === JSON.stringify([["video_start", { video_title: "trailer-2", video_provider: "site" }], ["sign_up", { method: "hero" }]]) && !/@/.test(JSON.stringify(await e.evaluate(() => window.dataLayer.map((a) => [...a])))), JSON.stringify(sent));
    await e.close();
    const a = await newPage("/");
    await a.$eval("#email-hero", (i) => { i.value = "already@example.com"; i.form.requestSubmit(); });
    await sleep(700);
    check("google tag: somebody already on the list isn't counted as a new signup", await a.evaluate(() => !window.dataLayer.some((x) => x[1] === "sign_up")));
    await a.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await a.close();
  } catch (err) {
    check("google tag", false, String(err && err.message));
  }

  // ---------- the visit ping (poster vs everything else on the dashboard) ----------
  try {
    const robot = await newPage("/");
    check("visits: automated browsers don't ping /api/visit", robot.visitCalls.length === 0, JSON.stringify(robot.visitCalls));
    await robot.close();
    const p = await newPage("/thanks/", { person: true });
    await p.evaluate(() => localStorage.removeItem("bll-attr"));
    await p.goto(BASE + "/", { waitUntil: "load" });
    await sleep(200);
    const home = p.visitCalls.slice();
    await p.goto(BASE + "/devlog/", { waitUntil: "load" });
    const post = await p.evaluate(() => { const a = document.querySelector('a[href^="/devlog/"][href$="/"]:not([href="/devlog/"])'); return a ? a.getAttribute("href") : null; });
    if (post) await p.goto(BASE + post, { waitUntil: "load" });
    await sleep(200);
    const devlog = p.visitCalls.slice(home.length);
    check("visits: the home page and the devlog each send one ping with their path (and /thanks/ doesn't)",
      home.length === 1 && home[0].path === "/" && devlog.length === (post ? 2 : 1) && devlog[0].path === "/devlog/" && (!post || devlog[1].path === post),
      JSON.stringify({ home, devlog }));
    const before = p.visitCalls.length;
    await p.goto(BASE + "/", { waitUntil: "load", referer: BASE + "/poster" });
    await sleep(200);
    const fromPoster = p.visitCalls.length - before;
    await p.goto(BASE + "/poster", { waitUntil: "load" });
    await p.goto(BASE + "/", { waitUntil: "load" });
    await sleep(200);
    check("visits: /poster, a page opened straight from the poster, and later visits by a poster scanner send no ping (they're poster traffic)",
      fromPoster === 0 && p.visitCalls.length === before, JSON.stringify(p.visitCalls.slice(before)));
    check("visits: no console errors", p.errors.length === 0, p.errors.join(" | "));
    await p.evaluate(() => localStorage.removeItem("bll-attr"));
    await p.close();
  } catch (err) {
    check("visit ping", false, String(err && err.message));
  }
} finally {
  await browser.close();
}

// ---------- the owner's dashboard is locked (any site) ----------
{
  const res = await fetch(BASE + "/admin/", { redirect: "manual" });
  check("dashboard: /admin/ asks for a password", res.status === 401 && /^Basic /.test(res.headers.get("www-authenticate") || "") && /noindex/.test(res.headers.get("x-robots-tag") || ""),
    `${res.status} ${res.headers.get("www-authenticate")}`);
  const wrong = await fetch(BASE + "/admin/teams.csv", { headers: { authorization: "Basic " + Buffer.from("admin:not-the-password").toString("base64") } });
  check("dashboard: a wrong password gets nothing", wrong.status === 401);
}

// ---------- the Worker's /api/subscribe (local dev only) ----------
if (LOCAL) {
  const seen = [];
  const replies = {
    "new@example.com": [201, { id: "x", email_address: "new@example.com", type: "regular" }],
    "pending@example.com": [201, { id: "x", email_address: "pending@example.com", type: "unactivated" }],
    "dupe@example.com": [400, { code: "email_already_exists", detail: "That email address is already subscribed." }],
    "closed@example.com": [400, { code: "newsletter_not_accepting_subscribers", detail: "Not accepting subscribers." }],
    "gone@example.com": [400, { code: "subscriber_suppressed", detail: "This address unsubscribed." }],
    "boom@example.com": [500, { detail: "oops" }],
    "captain@example.com": [201, { id: "x", email_address: "captain@example.com", type: "regular" }],
  };
  const mock = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      let body = {};
      try { body = JSON.parse(raw); } catch { /* keep {} */ }
      seen.push({ path: req.url, auth: req.headers.authorization, collision: req.headers["x-buttondown-collision-behavior"], body });
      const [status, json] = body.email_address === "picky@example.com"
        ? (body.utm_source ? [400, { code: "invalid", detail: "Invalid utm_source." }] : [201, { id: "x", email_address: "picky@example.com", type: "regular" }])
        : replies[body.email_address] || [500, {}];
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(json));
    });
  });
  try {
    await new Promise((ok, bad) => mock.once("error", bad).listen(8799, "127.0.0.1", ok));
    const api = async (payload, headers = { origin: BASE }) => {
      const r = await fetch(BASE + "/api/subscribe", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(payload) });
      return { status: r.status, body: await r.json().catch(() => null) };
    };
    let r = await api({ email: "new@example.com" }, {});
    check("API: cross-site posts are refused", r.status === 403, JSON.stringify(r));
    r = await api({ email: "not-an-email" });
    check("API: a bad email is refused before Buttondown hears of it", r.status === 400 && r.body.error === "email" && seen.length === 0, JSON.stringify(r));
    r = await api({ email: "new@example.com" });
    const call = seen[seen.length - 1] || {};
    check("API: a new address is subscribed as a regular (no confirmation) subscriber",
      r.body && r.body.ok && r.body.status === "subscribed" && call.path === "/v1/subscribers" && call.auth === "Token dev-only-not-a-key" &&
      call.collision === "overwrite" && call.body.email_address === "new@example.com" && call.body.type === "regular",
      JSON.stringify({ r, call }));
    r = await api({ email: "pending@example.com" });
    check("API: if Buttondown still wants confirmation, the page is told so", r.body && r.body.ok && r.body.status === "pending", JSON.stringify(r));
    r = await api({ email: "dupe@example.com" });
    check("API: an address already on the list is a friendly success", r.body && r.body.ok && r.body.status === "already", JSON.stringify(r));
    r = await api({ email: "closed@example.com" });
    check("API: a closed newsletter is reported, not retried elsewhere", r.body && !r.body.ok && r.body.error === "closed" && !r.body.fallback, JSON.stringify(r));
    r = await api({ email: "gone@example.com" });
    const r2 = await api({ email: "boom@example.com" });
    check("API: anything else hands the visitor to Buttondown's own form", r.body && r.body.fallback && r2.body && r2.body.fallback, JSON.stringify([r, r2]));

    const teamApi = async (payload, headers = { origin: BASE }) => {
      const res = await fetch(BASE + "/api/team", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(payload) });
      return { status: res.status, body: await res.json().catch(() => null) };
    };
    r = await teamApi({ team: "", email: "captain@example.com" });
    check("API team: a team name is required", r.status === 400 && r.body.error === "team", JSON.stringify(r));
    r = await teamApi({ team: "Smoke Test Softball", email: "nope" });
    check("API team: a valid email is required", r.status === 400 && r.body.error === "email", JSON.stringify(r));
    let before = seen.length;
    r = await teamApi({ team: "Smoke Test Softball", email: "captain@example.com", plays: "16-inch", league: "coed", note: "smoke test" });
    check("API team: saved without touching the list when updates is unticked", r.body && r.body.ok && r.body.updates === null && seen.length === before, JSON.stringify(r));
    before = seen.length;
    r = await teamApi({ team: "Smoke Test Softball", email: "captain@example.com", updates: "1" });
    const tcall = seen[seen.length - 1] || {};
    check("API team: ticking updates also subscribes the captain", r.body && r.body.ok && r.body.updates === "subscribed" && seen.length === before + 1 && tcall.body.email_address === "captain@example.com", JSON.stringify({ r, tcall }));
    r = await teamApi({ team: "Smoke Test Softball", email: "captain@example.com", plays: "cricket" });
    check("API team: odd answers are refused", r.status === 400 && r.body.error === "plays", JSON.stringify(r));
    const nojs = await fetch(BASE + "/api/team", { method: "POST", redirect: "manual", headers: { origin: BASE, "content-type": "application/x-www-form-urlencoded" }, body: "team=Smoke+Test+Softball&email=captain%40example.com" });
    check("API team: without JavaScript the form comes back to the thank-you", nojs.status === 303 && /\/\?team=sent#team-sent$/.test(nojs.headers.get("location") || ""), `${nojs.status} ${nojs.headers.get("location")}`);

    // dashboard (npm run dev sets ADMIN_PASSWORD=dev-admin)
    await teamApi({ team: "<script>alert(1)</script> Nine", email: "captain@example.com", note: "=HYPERLINK(\"http://evil.example\",\"click\")" });
    const auth = { authorization: "Basic " + Buffer.from("admin:dev-admin").toString("base64") };
    const dash = await fetch(BASE + "/admin/", { headers: auth });
    const html = await dash.text();
    check("dashboard: the right password shows team signups and suggestions",
      dash.status === 200 && html.includes("Smoke Test Softball") && html.includes("captain@example.com") && /Suggestions \(\d+\)/.test(html) && dash.headers.get("cache-control") === "no-store",
      `${dash.status} ${html.slice(0, 120)}`);
    check("dashboard: visitor text is escaped, never run", html.includes("&lt;script&gt;alert(1)&lt;/script&gt; Nine") && !html.includes("<script>alert(1)"));
    const tcsv = await fetch(BASE + "/admin/teams.csv", { headers: auth });
    const tbody = await tcsv.text();
    check("dashboard: team CSV downloads, with formulas neutralized",
      tcsv.status === 200 && /text\/csv/.test(tcsv.headers.get("content-type") || "") && /attachment/.test(tcsv.headers.get("content-disposition") || "") &&
      tbody.includes("team,email") && tbody.includes("'=HYPERLINK") && !/,=HYPERLINK|,"=HYPERLINK/.test(tbody),
      tbody.split("\n").slice(0, 3).join(" | "));
    const fcsv = await fetch(BASE + "/admin/feedback.csv", { headers: auth });
    check("dashboard: suggestions CSV downloads", fcsv.status === 200 && (await fcsv.text()).includes("wish"));
    const odd = await fetch(BASE + "/admin/nope", { headers: auth });
    check("dashboard: unknown dashboard pages are 404", odd.status === 404);

    // dashboard: wrong passwords lock that visitor out (a made-up visitor address; Cloudflare
    // overwrites this header in production, so it can only be set like this locally)
    const fake = { "cf-connecting-ip": `198.51.100.${1 + Math.floor(Math.random() * 250)}` };
    const wrongAuth = { authorization: "Basic " + Buffer.from("admin:nope").toString("base64") };
    let codes = [];
    for (let i = 0; i < 10; i++) codes.push((await fetch(BASE + "/admin/", { headers: { ...wrongAuth, ...fake } })).status);
    const locked = await fetch(BASE + "/admin/", { headers: { ...auth, ...fake } });
    const others = await fetch(BASE + "/admin/", { headers: auth });
    check("dashboard: 10 wrong passwords lock that visitor out for 15 minutes, even with the right one; others are unaffected",
      codes.every((c) => c === 401) && locked.status === 429 && locked.headers.get("retry-after") === "900" && others.status === 200,
      JSON.stringify({ codes, locked: locked.status, others: others.status }));
    const dcsp = others.headers.get("content-security-policy") || "";
    const nonce = (dcsp.match(/'nonce-([^']+)'/) || [])[1];
    check("dashboard: its CSP allows only its own style block (fresh nonce, no 'unsafe-inline')",
      nonce && !/unsafe-inline/.test(dcsp) && (await others.text()).includes(`<style nonce="${nonce}">`) && /default-src 'none'/.test(dcsp), dcsp);

    // API input limits
    const big = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"wish":"' + "x".repeat(20000) + '"}')); c.close(); } });
    const r413 = await fetch(BASE + "/api/feedback", { method: "POST", headers: { origin: BASE, "content-type": "application/json" }, body: big, duplex: "half" });
    check("API: an oversized body is refused even without a Content-Length", r413.status === 413, String(r413.status));
    const r415 = await fetch(BASE + "/api/feedback", { method: "POST", headers: { origin: BASE, "content-type": "text/plain" }, body: '{"wish":"x"}' });
    check("API: unexpected content types are refused", r415.status === 415, String(r415.status));
    const rxs = await fetch(BASE + "/api/team", { method: "POST", headers: { origin: BASE, "content-type": "application/json", "sec-fetch-site": "cross-site" }, body: '{"team":"x","email":"a@b.co"}' });
    check("API: browsers' cross-site posts are refused", rxs.status === 403, String(rxs.status));

    // campaign tagging: what Buttondown receives
    const last = () => (seen[seen.length - 1] || {}).body || {};
    await api({ email: "new@example.com", source: "poster", page: "/poster" });
    let b = last();
    check("campaigns: a poster signup reaches Buttondown as source poster, medium print, campaign poster (physical)",
      b.utm_source === "poster" && b.utm_medium === "print" && b.utm_campaign === "poster" && b.metadata && b.metadata.channel === "physical" &&
      b.metadata.form === "poster" && /\/poster$/.test(b.referrer_url || ""), JSON.stringify(b));
    await api({ email: "new@example.com", source: "hero", page: "/", landing: "/poster" });
    b = last();
    check("campaigns: poster scanners who sign up later on the home page are physical too", b.utm_medium === "print" && b.metadata.channel === "physical" && b.metadata.form === "hero", JSON.stringify(b));
    await api({ email: "new@example.com", source: "hero", page: "/", utm_source: "Instagram", utm_medium: "social", utm_campaign: "Launch Teaser!" });
    b = last();
    check("campaigns: a tagged digital link keeps its UTM tags (tidied) and is digital",
      b.utm_source === "instagram" && b.utm_medium === "social" && b.utm_campaign === "launch-teaser" && b.metadata.channel === "digital", JSON.stringify(b));
    await api({ email: "new@example.com", source: "mid", page: "/", ref: "www.reddit.com" });
    b = last();
    check("campaigns: visitors from another site are digital referrals", b.utm_source === "www.reddit.com" && b.utm_medium === "referral" && b.metadata.channel === "digital", JSON.stringify(b));
    await api({ email: "new@example.com", source: "final", page: "/" });
    b = last();
    check("campaigns: direct visitors are digital, source direct, medium website", b.utm_source === "direct" && b.utm_medium === "website" && b.metadata.channel === "digital", JSON.stringify(b));
    await api({ email: "new@example.com", source: "flyer-test", page: "/", utm_source: "flyer", utm_medium: "print", utm_campaign: "bar-flyers" });
    b = last();
    check("campaigns: any print campaign link (e.g. a flyer QR code) counts as physical", b.metadata.channel === "physical" && b.utm_campaign === "bar-flyers", JSON.stringify(b));
    const seenBefore = seen.length;
    r = await api({ email: "picky@example.com", source: "hero", page: "/" });
    check("campaigns: if Buttondown ever refuses the campaign fields, the person is still signed up without them",
      r.body && r.body.ok && r.body.status === "subscribed" && seen.length === seenBefore + 2 && seen[seenBefore].body.utm_source && !seen[seenBefore + 1].body.utm_source,
      JSON.stringify({ r, calls: seen.slice(seenBefore).map((x) => Object.keys(x.body)) }));
    const warn = await (await fetch(BASE + "/admin/", { headers: auth })).text();
    check("dashboard: says when Buttondown didn't take the tags (so it's never silent)", /didn't accept the campaign tags for \d+ signup/.test(warn));
    const tteam = await teamApi({ team: "Campaign Test", email: "captain@example.com", updates: true, page: "/", landing: "/poster" });
    b = last();
    check("campaigns: a team captain who opts in is tagged too", tteam.body && tteam.body.updates === "subscribed" && b.metadata && b.metadata.form === "team" && b.metadata.channel === "physical", JSON.stringify(b));
    const camp = await (await fetch(BASE + "/admin/", { headers: auth })).text();
    check("dashboard: physical vs digital totals and a campaign table",
      /<b>\d+<\/b>physical signups/.test(camp) && /Physical vs digital<\/h2>/.test(camp) && /Physical \(print\)/.test(camp) && /bar-flyers/.test(camp),
      (camp.match(/<b>\d+<\/b>physical signups.{0,160}/) || [""])[0]);

    // poster scans (people only) and signups by form
    const scans = async () => Number(((await (await fetch(BASE + "/admin/", { headers: auth })).text()).match(/<b>(\d+)<\/b>poster scans/) || [])[1]);
    const scansBefore = await scans();
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
    const scanner = { "cf-connecting-ip": `192.0.2.${1 + Math.floor(Math.random() * 250)}` };
    const visit = await fetch(BASE + "/poster", { headers: { "user-agent": iphone, ...scanner } });
    await fetch(BASE + "/poster", { headers: { "user-agent": iphone, ...scanner } }); // same person, again
    await fetch(BASE + "/poster", { headers: { "user-agent": "facebookexternalhit/1.1" } });
    await fetch(BASE + "/poster", { headers: { "user-agent": iphone, "sec-purpose": "prefetch" } });
    await sleep(500);
    const scansAfter = await scans();
    check("dashboard: a phone opening /poster counts as one scan (once per half hour); link previews and prefetches don't",
      visit.status === 200 && scansAfter === scansBefore + 1, JSON.stringify({ status: visit.status, scansBefore, scansAfter }));
    // other visits (/api/visit) next to poster scans on the dashboard
    const allTime = async () => {
      const html = await (await fetch(BASE + "/admin/", { headers: auth })).text();
      const row = (html.match(/data-row="all-time">([\s\S]*?)<\/tr>/) || [])[1] || "";
      const n = (label) => Number((row.match(new RegExp(`data-label="${label}"[^>]*>(\\d+)<`)) || [0, "0"])[1]);
      return { html, scans: n("Poster scans"), other: n("Other visits"), ps: n("Poster signups"), os: n("Other signups") };
    };
    const ping = (payload, headers = {}) => fetch(BASE + "/api/visit", { method: "POST", headers: { "content-type": "application/json", origin: BASE, "user-agent": iphone, ...headers }, body: JSON.stringify(payload) });
    const t0 = await allTime();
    const visitor = { "cf-connecting-ip": `198.51.100.${1 + Math.floor(Math.random() * 250)}` };
    const v1 = await ping({ path: "/" }, visitor);
    await ping({ path: "/devlog/" }, visitor); // same person, half an hour hasn't passed
    await ping({ path: "/" }, { "user-agent": "Googlebot/2.1", "cf-connecting-ip": "203.0.113.9" });
    const bad = await ping({ path: "/poster" }, { "cf-connecting-ip": "203.0.113.10" });
    const cross = await ping({ path: "/" }, { origin: "https://example.com", "cf-connecting-ip": "203.0.113.11" });
    await sleep(500);
    const t1 = await allTime();
    check("visits: a person's home page ping counts once per half hour; bots, other paths and other sites don't",
      v1.status === 200 && bad.status === 400 && cross.status === 403 && t1.other === t0.other + 1 && t1.scans === t0.scans,
      JSON.stringify({ v1: v1.status, bad: bad.status, cross: cross.status, before: t0.other, after: t1.other }));
    check("dashboard: Poster vs everything else, hour by hour and day by day, with all-time totals that match the poster scan count",
      /Poster vs everything else<\/h2>/.test(t1.html) && /Hour by hour, last 48 hours/.test(t1.html) && /data-row="last-48"/.test(t1.html) && /Today \(/.test(t1.html) &&
      t1.scans === (await scans()) && t1.ps + t1.os > 0, JSON.stringify({ scans: t1.scans, other: t1.other, ps: t1.ps, os: t1.os }));

    r = await api({ email: "new@example.com", source: "poster" });
    const src = await (await fetch(BASE + "/admin/", { headers: auth })).text();
    check("dashboard: signups are counted by form, poster included",
      r.body && r.body.ok && /Poster \(QR code\)/.test(src) && /Home page, top|Team signup/.test(src) && /\d+<\/b>poster scans[^<]*<span[^>]*>[^<]*<\/span>, [1-9]\d* signed up/.test(src),
      (src.match(/<b>\d+<\/b>poster scans.{0,120}/) || [""])[0]);
  } catch (err) {
    check("API: mock Buttondown on :8799 and the dev server", false, String(err && err.message));
  } finally {
    mock.close();
  }
}

let failed = 0;
for (const r of results) {
  console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok ? "" : `\n      ${r.detail}`}`);
  if (!r.ok) failed++;
}
console.log(failed ? `\n${failed} failed.` : `\nAll ${results.length} smoke checks passed.`);
process.exit(failed ? 1 : 0);
