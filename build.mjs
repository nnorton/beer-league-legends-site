// Static site build: src/ -> dist/, plus the devlog (devlog/*.md), sitemap and feed.
// No framework. One dependency (marked) for markdown.
//
// Templating in .html/.xml/.txt/.webmanifest and _headers/_redirects:
//   {{ name }}                                   value from site.config.json or derived vars
//   <!-- include signup.html id="hero" -->       src/_partials/signup.html, attributes become vars
// An unknown {{ name }} fails the build, so typos never ship.

import { readFile, writeFile, mkdir, readdir, rm, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, "src");
const DIST = path.join(ROOT, "dist");
const DEVLOG = path.join(ROOT, "devlog");
const TEMPLATED = new Set([".html", ".xml", ".txt", ".webmanifest", ""]);
const SKIP_DIRS = new Set(["_partials", "_templates"]);

const config = JSON.parse(await readFile(path.join(ROOT, "site.config.json"), "utf8"));
const now = new Date();
// Commit this build came from (Workers Builds sets WORKERS_CI_COMMIT_SHA). Shown in each page's
// <head> as <meta name="build">, so a deploy can be confirmed with curl.
const commit = (process.env.WORKERS_CI_COMMIT_SHA || (() => {
  try { return execSync("git rev-parse HEAD", { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); }
  catch { return "unknown"; }
})()).slice(0, 7);

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const hashOf = async (file) =>
  createHash("sha256").update(await readFile(path.join(SRC, file))).digest("hex").slice(0, 10);

const vars = {
  ...config,
  buttondownAction: `https://buttondown.com/api/emails/embed-subscribe/${config.buttondownUsername}`,
  year: String(now.getFullYear()),
  cssHash: await hashOf("css/site.css"),
  jsHash: await hashOf("js/site.js"),
  build: commit,
  analytics: config.analyticsToken
    ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${esc(config.analyticsToken)}"}'></script>`
    : "<!-- Cloudflare Web Analytics: automatic setup on the zone injects the beacon. -->",
};

// ---------- partials and rendering ----------
const partials = new Map();
for (const f of await readdir(path.join(SRC, "_partials"))) {
  partials.set(f, await readFile(path.join(SRC, "_partials", f), "utf8"));
}

function render(text, local, where, depth = 0) {
  if (depth > 8) throw new Error(`include nesting too deep in ${where}`);
  text = text.replace(/<!--\s*include\s+([\w./-]+)((?:\s+[\w-]+="[^"]*")*)\s*-->/g, (_, file, attrs) => {
    if (!partials.has(file)) throw new Error(`${where}: unknown partial ${file}`);
    const scoped = { ...local };
    for (const [, k, v] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) scoped[k] = v;
    return render(partials.get(file), scoped, `${where} > ${file}`, depth + 1);
  });
  return text.replace(/\{\{\s*([\w]+)\s*\}\}/g, (_, key) => {
    if (!(key in local)) throw new Error(`${where}: unknown variable {{ ${key} }}`);
    return local[key];
  });
}

// Page defaults used by the head partial; pages override via include attributes.
const pageDefaults = {
  ...vars,
  title: `${config.siteName}: the slowpitch softball game for the beer league`,
  description: config.description,
  path: "/",
  robots: "index,follow",
  ogType: "website",
  ogImage: `${config.siteUrl}/img/og.jpg`,
  ogImageAlt: "Beer League Legends: a batter squares one up under the lights. Coming February 2027.",
};

// ---------- copy / render src ----------
await rm(DIST, { recursive: true, force: true });

async function walk(dir, rel = "") {
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const relPath = path.join(rel, ent.name);
    if (ent.isDirectory()) {
      if (!SKIP_DIRS.has(ent.name)) await walk(path.join(dir, ent.name), relPath);
      continue;
    }
    const from = path.join(dir, ent.name);
    const to = path.join(DIST, relPath);
    await mkdir(path.dirname(to), { recursive: true });
    if (TEMPLATED.has(path.extname(ent.name))) {
      const out = render(await readFile(from, "utf8"), pageDefaults, relPath);
      await writeFile(to, out);
    } else {
      await copyFile(from, to);
    }
  }
}
await walk(SRC);

// ---------- devlog ----------
function frontmatter(src, file) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) throw new Error(`${file}: missing --- frontmatter ---`);
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) data[kv[1]] = kv[2].replace(/^["']|["']$/g, "").trim();
  }
  return { data, body: src.slice(m[0].length) };
}

const fmtDate = (iso) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

const posts = [];
let devlogFiles = [];
try {
  devlogFiles = (await readdir(DEVLOG)).filter((f) => f.endsWith(".md") && !f.startsWith("_"));
} catch {}
for (const file of devlogFiles) {
  const { data, body } = frontmatter(await readFile(path.join(DEVLOG, file), "utf8"), file);
  for (const k of ["title", "date", "summary"]) if (!data[k]) throw new Error(`devlog/${file}: missing "${k}"`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date)) throw new Error(`devlog/${file}: date must be YYYY-MM-DD`);
  if (data.draft === "true") continue;
  const slug = data.slug || file.replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "");
  posts.push({ ...data, slug, html: marked.parse(body), url: `/devlog/${slug}/` });
}
posts.sort((a, b) => (a.date < b.date ? 1 : -1));

const postTpl = await readFile(path.join(SRC, "_templates", "devlog-post.html"), "utf8");
const indexTpl = await readFile(path.join(SRC, "_templates", "devlog-index.html"), "utf8");

for (const p of posts) {
  const out = render(postTpl, {
    ...pageDefaults,
    title: esc(`${p.title} · Devlog · ${config.siteName}`),
    description: esc(p.summary),
    path: p.url,
    ogType: "article",
    postTitle: esc(p.title),
    postDate: p.date,
    postDateHuman: fmtDate(p.date),
    postAuthor: esc(p.author || "The League Office"),
    postBody: p.html,
  }, `devlog/${p.slug}`);
  await mkdir(path.join(DIST, "devlog", p.slug), { recursive: true });
  await writeFile(path.join(DIST, "devlog", p.slug, "index.html"), out);
}

const list = posts.length
  ? posts.map((p) => `
      <li class="post-card">
        <a href="${p.url}">
          <time datetime="${p.date}">${fmtDate(p.date)}</time>
          <h2>${esc(p.title)}</h2>
          <p>${esc(p.summary)}</p>
          <span class="post-more" aria-hidden="true">Read it &rarr;</span>
        </a>
      </li>`).join("")
  : `<li class="post-card post-card--empty"><p>No posts yet. The league office is still looking for the ball bag.</p></li>`;
await mkdir(path.join(DIST, "devlog"), { recursive: true });
await writeFile(
  path.join(DIST, "devlog", "index.html"),
  render(indexTpl, {
    ...pageDefaults,
    title: esc(`Devlog · ${config.siteName}`),
    description: esc(`Notes from the dugout: development updates on ${config.siteName}, the slowpitch softball game coming ${config.launchMonth}.`),
    path: "/devlog/",
    postList: list,
  }, "devlog/index"),
);

// RSS feed
const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${esc(config.siteName)} Devlog</title>
  <link>${config.siteUrl}/devlog/</link>
  <atom:link href="${config.siteUrl}/devlog/feed.xml" rel="self" type="application/rss+xml"/>
  <description>Development updates on ${esc(config.siteName)}.</description>
  <language>en-us</language>
${posts.map((p) => `  <item>
    <title>${esc(p.title)}</title>
    <link>${config.siteUrl}${p.url}</link>
    <guid>${config.siteUrl}${p.url}</guid>
    <pubDate>${new Date(`${p.date}T12:00:00Z`).toUTCString()}</pubDate>
    <description>${esc(p.summary)}</description>
  </item>`).join("\n")}
</channel>
</rss>
`;
await writeFile(path.join(DIST, "devlog", "feed.xml"), rss);

// ---------- sitemap ----------
const today = now.toISOString().slice(0, 10);
const urls = [
  { loc: "/", lastmod: today, priority: "1.0" },
  { loc: "/devlog/", lastmod: posts[0]?.date || today, priority: "0.6" },
  ...posts.map((p) => ({ loc: p.url, lastmod: p.date, priority: "0.5" })),
];
await writeFile(
  path.join(DIST, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${config.siteUrl}${u.loc}</loc><lastmod>${u.lastmod}</lastmod><priority>${u.priority}</priority></url>`).join("\n")}
</urlset>
`,
);

console.log(`Built dist/ with ${posts.length} devlog post(s). build ${commit} css ${vars.cssHash} js ${vars.jsHash}`);
