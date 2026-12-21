#!/usr/bin/env node
// Renders the site's brand images from the game's own art (read-only from the game repo):
//   - src/img/logo-{840,420,128}.webp   the official crest (assets/branding/logo.png)
//   - src/img/og.jpg (1200x630)         the store capsule art + launch badges
//   - icons + src/favicon.ico            from the game's app icon (assets/icon/icon.png)
// The owner asked on 2026-12-21 for the site's logo and look to match the game.
// Uses headless Edge/Chrome for compositing (site fonts) and ffmpeg for encoding.
//
//   node tools/make-images.mjs            (GAME_REPO defaults to ~/code/slowpitch-sim-readonly)

import { writeFile, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TMP = path.join(ROOT, "build-tmp");
const IMG = path.join(ROOT, "src", "img");
const GAME = process.env.GAME_REPO || path.join(os.homedir(), "code", "slowpitch-sim-readonly");
const LOGO = path.join(GAME, "assets", "branding", "logo.png");
const ICON = path.join(GAME, "assets", "icon", "icon.png");
const CAPSULE = path.join(GAME, "steam", "store", "main_capsule.jpg");
for (const f of [LOGO, ICON, CAPSULE]) if (!existsSync(f)) throw new Error(`missing ${f}`);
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

const url = (f) => pathToFileURL(f).href;
const fonts = `
@font-face { font-family: "Barlow Condensed"; font-weight: 700; src: url(${url(path.join(ROOT, "src/fonts/barlow-condensed-latin-700-normal.woff2"))}); }
@font-face { font-family: "Barlow Condensed"; font-weight: 600; src: url(${url(path.join(ROOT, "src/fonts/barlow-condensed-latin-600-normal.woff2"))}); }`;

async function shot(name, html, w, h, transparent = false) {
  const file = path.join(TMP, `${name}.html`);
  const png = path.join(TMP, `${name}.png`);
  await writeFile(file, html);
  await rm(png, { force: true });
  execFileSync(browser, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
    "--run-all-compositor-stages-before-draw", "--virtual-time-budget=3000", "--allow-file-access-from-files",
    ...(transparent ? ["--default-background-color=00000000"] : []),
    `--window-size=${w},${h}`, `--screenshot=${png}`, url(file),
  ], { stdio: "ignore" });
  if (!existsSync(png)) throw new Error(`screenshot failed for ${name}`);
  return png;
}
const ff = (...args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });

// ---------- crest for the page ----------
for (const w of [840, 420, 128]) {
  ff("-i", LOGO, "-vf", `scale=${w}:-1:flags=lanczos`, "-c:v", "libwebp", "-quality", "88", "-pix_fmt", "yuva420p", path.join(IMG, `logo-${w}.webp`));
}

// ---------- share image: capsule art (crest over a night field) + launch badges ----------
const og = `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#080b11}
.art{position:absolute;inset:0;background:url(${url(CAPSULE)}) 50% 12%/1200px auto no-repeat}
.shade{position:absolute;inset:0;background:linear-gradient(0deg,rgba(8,11,17,.82) 0%,rgba(8,11,17,0) 24%)}
.badge{position:absolute;bottom:26px;display:flex;align-items:center;gap:12px;padding:9px 16px;border-radius:8px;background:rgba(9,13,19,.88);border-top:3px solid #ffd133}
.when{left:30px}.when b{font:600 18px "Barlow Condensed";letter-spacing:.2em;color:#adbac9}.when span{font:700 34px/1 "Barlow Condensed";letter-spacing:.06em;color:#ffd133}
.url{right:30px;font:700 24px "Barlow Condensed";letter-spacing:.08em;color:#edf2fa}
</style></head><body><div class="art"></div><div class="shade"></div>
<div class="badge when"><b>COMING</b><span>FEBRUARY 2027</span></div>
<div class="badge url">PLAYBEERLEAGUELEGENDS.COM</div>
</body></html>`;
ff("-i", await shot("og", og, 1200, 630), "-q:v", "3", path.join(IMG, "og.jpg"));

// ---------- icons from the game's app icon (ffmpeg; headless windows can't be this small) ----------
const BG = "0x0b1018";
const icon = (out, size, inner, bg) => bg
  ? ff("-i", ICON, "-filter_complex", `color=c=${BG}:s=${size}x${size}[bg];[0]scale=${inner}:${inner}:flags=lanczos[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2:format=auto,format=rgb24`, "-frames:v", "1", out)
  : ff("-i", ICON, "-vf", `scale=${size}:${size}:flags=lanczos`, "-frames:v", "1", out);
icon(path.join(IMG, "apple-touch-icon.png"), 180, 166, true);
icon(path.join(IMG, "icon-192.png"), 192, 192, false);
icon(path.join(IMG, "icon-512.png"), 512, 512, false);
icon(path.join(IMG, "icon-maskable-512.png"), 512, 390, true);
icon(path.join(IMG, "favicon-48.png"), 48, 48, false);
icon(path.join(TMP, "favicon-32.png"), 32, 32, false);
ff("-i", path.join(TMP, "favicon-32.png"), path.join(ROOT, "src", "favicon.ico"));
console.log(`Rendered crest, og.jpg and icons from ${GAME} with ${path.basename(browser)}.`);
