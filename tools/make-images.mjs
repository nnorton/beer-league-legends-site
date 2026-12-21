#!/usr/bin/env node
// Renders the share image (src/img/og.jpg, 1200x630) and the PNG/ICO icons with a
// headless Chromium browser (Edge ships with Windows; Chrome works too), so they use
// the site's own fonts and the SVG patch. Needs: build-tmp/og-still.jpg from
// `bash tools/make-media.sh stills`, and ffmpeg on PATH.
//
//   node tools/make-images.mjs

import { writeFile, readFile, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TMP = path.join(ROOT, "build-tmp");
const IMG = path.join(ROOT, "src", "img");
await mkdir(TMP, { recursive: true });

const browsers = [
  process.env.CHROME_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);
const browser = browsers.find((b) => existsSync(b));
if (!browser) throw new Error("No Chromium browser found; set CHROME_PATH.");

const fontUrl = (f) => pathToFileURL(path.join(ROOT, "src", "fonts", f)).href;
const fonts = `
@font-face { font-family: "Barlow Condensed"; font-weight: 800; src: url(${fontUrl("barlow-condensed-latin-800-normal.woff2")}); }
@font-face { font-family: "Barlow Condensed"; font-weight: 600; src: url(${fontUrl("barlow-condensed-latin-600-normal.woff2")}); }
@font-face { font-family: "Yellowtail"; src: url(${fontUrl("yellowtail-latin-400-normal.woff2")}); }`;

// The patch symbol lives in the sprite partial; reuse it verbatim.
const sprite = await readFile(path.join(ROOT, "src", "_partials", "sprite.html"), "utf8");

async function shot(name, html, w, h, transparent = false) {
  const file = path.join(TMP, `${name}.html`);
  const png = path.join(TMP, `${name}.png`);
  await writeFile(file, html);
  await rm(png, { force: true });
  execFileSync(browser, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
    "--run-all-compositor-stages-before-draw", "--virtual-time-budget=3000",
    ...(transparent ? ["--default-background-color=00000000"] : []),
    `--window-size=${w},${h}`, `--screenshot=${png}`, pathToFileURL(file).href,
  ], { stdio: "ignore" });
  if (!existsSync(png)) throw new Error(`screenshot failed for ${name}`);
  return png;
}

const ff = (...args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });

// ---------- share image ----------
const still = pathToFileURL(path.join(TMP, "og-still.jpg")).href;
const og = `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#13100d}
.bg{position:absolute;inset:0;background:radial-gradient(700px 420px at 22% -10%,rgba(255,190,80,.22),transparent 70%),#13100d}
.still{position:absolute;right:0;top:0;width:630px;height:630px;background:url(${still}) center/cover}
.fade{position:absolute;right:0;top:0;width:640px;height:630px;background:linear-gradient(90deg,#13100d 0%,rgba(19,16,13,.75) 18%,rgba(19,16,13,0) 48%),linear-gradient(0deg,rgba(19,16,13,.55),rgba(19,16,13,0) 30%)}
.copy{position:absolute;left:64px;top:58px;width:640px;color:#f5eedc}
.patch{width:118px;height:118px;filter:drop-shadow(0 8px 16px rgba(0,0,0,.5))}
.top{margin-top:18px;font:800 84px/.9 "Barlow Condensed";letter-spacing:.05em;text-transform:uppercase;text-shadow:0 3px 0 rgba(0,0,0,.5)}
.script{display:inline-block;margin:-6px 0 0 6px;font:400 148px/.95 "Yellowtail";color:#ffc23d;transform:rotate(-5deg);transform-origin:left center;text-shadow:5px 6px 0 #7d1f18}
.tag{margin-top:6px;font:600 31px/1.2 "Barlow Condensed";letter-spacing:.03em;color:#ebe2cf}
.board{display:inline-flex;gap:14px;align-items:center;margin-top:22px;padding:10px 18px;border-radius:10px;background:#0a0806;border:2px solid #3a2f22}
.board b{font:800 18px "Barlow Condensed";letter-spacing:.2em;color:#bcae96}
.board span{font:800 38px/1 "Barlow Condensed";letter-spacing:.08em;color:#ffc23d;text-shadow:0 0 10px rgba(255,194,61,.6)}
.url{position:absolute;right:28px;bottom:22px;padding:6px 12px;border-radius:6px;background:rgba(12,10,8,.78);font:800 22px "Barlow Condensed";letter-spacing:.08em;color:#f5eedc}
</style></head><body>${sprite}
<div class="bg"></div><div class="still"></div><div class="fade"></div>
<div class="copy">
  <svg class="patch" viewBox="0 0 120 120"><use href="#patch"/></svg>
  <div class="top">Beer League</div>
  <div class="script">Legends</div>
  <div class="tag">The slowpitch softball game for the beer league.<br>12-inch and Chicago 16-inch on real Chicago fields.</div>
  <div class="board"><b>COMING</b><span>FEBRUARY 2027</span></div>
</div>
<div class="url">PLAYBEERLEAGUELEGENDS.COM</div>
</body></html>`;
const ogPng = await shot("og", og, 1200, 630);
ff("-i", ogPng, "-q:v", "3", path.join(IMG, "og.jpg"));

// ---------- icons ----------
const favicon = await readFile(path.join(IMG, "favicon.svg"), "utf8");
const iconHtml = (pad, bg) => `<!doctype html><html><head><style>
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:${bg}}
svg{position:absolute;inset:${pad}%;width:${100 - 2 * pad}%;height:${100 - 2 * pad}%}
</style></head><body>${favicon}</body></html>`;

const icons = [
  ["apple-touch-icon", 180, 6, "#13100d", false],
  ["icon-192", 192, 0, "transparent", true],
  ["icon-512", 512, 0, "transparent", true],
  ["icon-maskable-512", 512, 14, "#13100d", false],
  ["favicon-32", 32, 0, "transparent", true],
];
for (const [name, size, pad, bg, transparent] of icons) {
  const png = await shot(name, iconHtml(pad, bg), size, size, transparent);
  if (name === "favicon-32") ff("-i", png, path.join(ROOT, "src", "favicon.ico"));
  else ff("-i", png, path.join(IMG, `${name}.png`));
}
console.log(`Rendered og.jpg and icons with ${path.basename(browser)}.`);
