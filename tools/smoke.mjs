#!/usr/bin/env node
// Browser smoke test of the built site, on a phone-sized viewport.
//   npm run dev            (in another terminal: serves dist/ on :8788)
//   npm run smoke          (or: node tools/smoke.mjs http://127.0.0.1:8788)
//
// buttondown.com is mapped to a dead local port, so NO test signup ever reaches
// the real list; the test records the form fields the browser would have sent.

import puppeteer from "puppeteer-core";
import { existsSync } from "node:fs";

const BASE = process.argv[2] || "http://127.0.0.1:8788";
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

const browser = await puppeteer.launch({
  executablePath: browserPath,
  headless: true,
  args: [
    "--host-resolver-rules=MAP buttondown.com 127.0.0.1:9, MAP *.buttondown.com 127.0.0.1:9",
    "--autoplay-policy=no-user-gesture-required",
  ],
});

async function newPage(path = "/") {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/buttondown|ERR_CONNECTION_REFUSED/i.test(m.text())) page.errors.push(`console: ${m.text()}`); });
  page.on("requestfailed", (r) => { if (!/buttondown/.test(r.url())) page.errors.push(`requestfailed: ${r.url()}`); });
  page.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(BASE)) page.errors.push(`HTTP ${r.status()}: ${r.url()}`); });
  await page.evaluateOnNewDocument(() => {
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
  check("hero video loads the phone-size loop and plays", /hero-480\.(webm|mp4)$/.test(vid.src) && !vid.paused, JSON.stringify(vid));

  const form = "form[data-form='hero']";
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

  // valid submit (blocked from reaching Buttondown by host-resolver-rules)
  await page.$eval(`${form} input[type=email]`, (i) => { i.value = ""; });
  await page.type(`${form} input[type=email]`, "smoke-test@example.com");
  await page.click(`${form} input[value='plays-16-inch']`);
  const popupPromise = new Promise((res) => browser.once("targetcreated", (t) => res(t)));
  await page.click(`${form} button[type=submit]`);
  const popup = await Promise.race([popupPromise, sleep(3000).then(() => null)]);
  await sleep(600);
  st = await page.evaluate((sel) => {
    const f = document.querySelector(sel);
    return {
      sent: window.__sent, target: f.target, action: f.action,
      fieldsHidden: f.querySelector(".signup-fields").hidden, doneShown: !f.querySelector(".signup-done").hidden,
      doneEmail: f.querySelector(".js-done-email").textContent, path: location.pathname, title: document.title,
    };
  }, form);
  const sent = Object.fromEntries(st.sent[0] || []);
  check("valid submit posts email + tag + embed to Buttondown's embed endpoint",
    sent.email === "smoke-test@example.com" && sent.tag === "plays-16-inch" && sent.embed === "1" &&
    st.action === "https://buttondown.com/api/emails/embed-subscribe/beerleaguelegends", JSON.stringify({ sent, action: st.action }));
  check("Buttondown's response opens in a separate window/tab", !!popup && (st.target === "bll-buttondown" || st.target === "_blank"), `target=${st.target}`);
  check("success state replaces the form and names the email", st.fieldsHidden && st.doneShown && st.doneEmail === "smoke-test@example.com", JSON.stringify(st));
  check("conversion: URL becomes /thanks/ (Web Analytics page view)", st.path === "/thanks/", st.path);
  if (popup) { const p = await popup.page().catch(() => null); if (p) await p.close().catch(() => {}); }

  // share prompt
  const shareShown = await page.$eval(`${form} .js-share`, (b) => !b.hidden);
  await page.click(`${form} .js-copy`);
  await sleep(300);
  st = await page.$eval(`${form} .share-status`, (s) => s.textContent);
  check("share prompt: copy link gives feedback", st.length > 5, `${st} (Web Share button shown: ${shareShown})`);

  // final form still independent
  st = await page.$eval("form[data-form='final'] .signup-fields", (d) => !d.hidden);
  check("the other signup form is untouched", st);

  // lightbox
  await page.click(".js-shot");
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

  // trailer
  await page.click(".trailer-link.js-trailer");
  await sleep(800);
  st = await page.evaluate(() => { const v = document.querySelector(".js-trailer-video"); return { open: document.querySelector(".js-trailer-dialog").open, src: v.currentSrc || v.getAttribute("src"), paused: v.paused }; });
  check("trailer opens in a dialog and plays with sound on click", st.open && /trailer\.mp4$/.test(st.src) && !st.paused, JSON.stringify(st));
  await page.keyboard.press("Escape");
  await sleep(200);
  st = await page.$eval(".js-trailer-video", (v) => v.paused);
  check("closing the trailer pauses it", st === true);

  // soundtrack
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

  // ---------- other pages ----------
  for (const path of ["/devlog/", "/devlog/the-sign-up-sheet-is-open/", "/thanks/", "/definitely-not-a-page"]) {
    const p = await newPage(path);
    await sleep(400);
    const info = await p.evaluate(() => ({ h1: document.querySelector("h1")?.textContent.trim(), forms: document.querySelectorAll(".js-signup").length, share: document.querySelectorAll(".js-copy").length }));
    const okShape = path === "/thanks/" ? info.share > 0 : path.startsWith("/devlog") ? info.forms === 1 : /Foul ball/.test(info.h1 || "");
    check(`${path} renders (${info.h1})`, info.h1 && okShape && p.errors.filter((e) => !(path.includes("definitely-not") && /404/.test(e))).length === 0, p.errors.join(" | "));
    await p.close();
  }
} finally {
  await browser.close();
}

let failed = 0;
for (const r of results) {
  console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok ? "" : `\n      ${r.detail}`}`);
  if (!r.ok) failed++;
}
console.log(failed ? `\n${failed} failed.` : `\nAll ${results.length} smoke checks passed.`);
process.exit(failed ? 1 : 0);
