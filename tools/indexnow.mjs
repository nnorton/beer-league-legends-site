#!/usr/bin/env node
// Tells Bing (whose results also feed DuckDuckGo and Copilot), Yandex and the other IndexNow
// search engines that pages are new or changed. Google doesn't take part: it reads the sitemap.
//   npm run indexnow                      every page in the live sitemap
//   npm run indexnow -- /faq/ /videos/trailer-2/     just these
// Run it after a deploy is live. The key isn't a secret: IndexNow proves ownership by finding
// the same key in a public file on the site (src/<key>.txt).

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { siteUrl } = JSON.parse(await readFile(path.join(ROOT, "site.config.json"), "utf8"));
const keyFile = (await readdir(path.join(ROOT, "src"))).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error("no IndexNow key file (src/<32 hex characters>.txt)");
const key = path.basename(keyFile, ".txt");

const live = await fetch(`${siteUrl}/${keyFile}`);
if (!live.ok || (await live.text()).trim() !== key) throw new Error(`${siteUrl}/${keyFile} isn't live yet (${live.status}): deploy first`);

const sitemap = await (await fetch(`${siteUrl}/sitemap.xml`)).text();
const known = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const asked = process.argv.slice(2).map((p) => siteUrl + p);
for (const u of asked) if (!known.includes(u)) throw new Error(`${u} isn't in the live sitemap`);
const urlList = asked.length ? asked : known;

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(siteUrl).host, key, keyLocation: `${siteUrl}/${keyFile}`, urlList }),
});
console.log(`IndexNow answered ${res.status} for ${urlList.length} page(s)${res.ok ? "" : ": " + (await res.text()).slice(0, 200)}`);
if (!res.ok) process.exit(1);
