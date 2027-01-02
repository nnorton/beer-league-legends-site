// Static site build: src/ -> dist/, plus the devlog (devlog/*.md), a page for each video
// (src/_data/videos.json), the structured data search engines read, sitemap and feed.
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
const SKIP_DIRS = new Set(["_partials", "_templates", "_data"]);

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

// The park count is the number of park cards on the home page, so the other pages can't fall behind.
const parkCount = String((await readFile(path.join(SRC, "index.html"), "utf8")).match(/<li class="park">/g).length);
const videos = JSON.parse(await readFile(path.join(SRC, "_data", "videos.json"), "utf8"));
const videoUrl = (v) => `/videos/${v.slug}/`;

const longDate = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

const vars = {
  ...config,
  parkCount,
  videoList: videos.map((v) => `- [${v.title}](${config.siteUrl}${videoUrl(v)}): ${v.time} long`).join("\n"),
  buttondownAction: `https://buttondown.com/api/emails/embed-subscribe/${config.buttondownUsername}`,
  year: String(now.getFullYear()),
  privacyDate: longDate(config.updated.privacy),
  guideDate: longDate(config.updated.guide),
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

// ---------- structured data (schema.org JSON-LD) ----------
// Only what the pages say themselves. My mom's five stars stay a joke on the page: marking them
// up as a review would be a fake rating.
const ld = (graph) =>
  '<script type="application/ld+json">\n' + JSON.stringify({ "@context": "https://schema.org", "@graph": graph }, null, 1).replace(/</g, "\\u003c") + "\n</script>";
const abs = (p) => config.siteUrl + p;
const ORG = { "@id": abs("/#organization") };
const GAME = { "@id": abs("/#game") };
const SITE = { "@id": abs("/#website") };
const noon = (date) => `${date}T12:00:00-06:00`;

const organization = {
  "@type": "Organization", ...ORG, name: config.siteName, url: abs("/"),
  logo: { "@type": "ImageObject", url: abs("/img/icon-512.png"), width: 512, height: 512 },
};
const website = { "@type": "WebSite", ...SITE, name: config.siteName, url: abs("/"), inLanguage: "en-US", publisher: ORG };
const videoLd = (v) => ({
  "@type": "VideoObject",
  "@id": abs(`${videoUrl(v)}#video`),
  name: v.title,
  description: v.description,
  url: abs(videoUrl(v)),
  thumbnailUrl: abs(`/media/video/${v.thumb}`),
  contentUrl: abs(`/media/video/${v.file}.mp4`),
  uploadDate: noon(v.uploadDate),
  duration: `PT${v.seconds >= 60 ? Math.floor(v.seconds / 60) + "M" : ""}${v.seconds % 60}S`,
  width: v.width,
  height: v.height,
  inLanguage: "en-US",
  about: GAME,
  publisher: ORG,
});
const game = {
  "@type": "VideoGame", ...GAME, name: config.siteName, url: abs("/"), description: config.description,
  image: abs("/img/og.jpg"),
  genre: ["Sports", "Softball", "Simulation"],
  applicationCategory: "Game",
  gamePlatform: ["PC", "Mac"],
  operatingSystem: "Windows, macOS",
  playMode: ["SinglePlayer", "MultiPlayer"],
  numberOfPlayers: { "@type": "QuantitativeValue", minValue: 1, maxValue: 2 },
  datePublished: config.launchDate,
  inLanguage: "en-US",
  publisher: ORG,
  musicBy: { "@type": "MusicGroup", name: "The Duck Boys", sameAs: "https://open.spotify.com/artist/2rZdRJnKnmP3TbH1eiLZgk" },
  trailer: videos.filter((v) => v.trailer).map(videoLd),
  subjectOf: videos.filter((v) => !v.trailer).map(videoLd),
};
const breadcrumbs = (trail) => ({
  "@type": "BreadcrumbList",
  itemListElement: trail.map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(p) })),
});

// Page defaults used by the head partial; pages override via include attributes.
const pageDefaults = {
  ...vars,
  title: `${config.siteName}: A Slowpitch Softball Video Game`,
  description: config.description,
  path: "/",
  robots: "index,follow",
  ogType: "website",
  ogImage: `${config.siteUrl}/img/og.jpg`,
  ogImageAlt: "Beer League Legends: a batter squares one up under the lights. Coming February 2027.",
  homeJsonLd: ld([website, organization, game]),
  guideJsonLd: ld([
    {
      "@type": "Article", "@id": abs("/16-inch-softball/#article"),
      headline: "What is 16-inch softball?",
      url: abs("/16-inch-softball/"), mainEntityOfPage: abs("/16-inch-softball/"),
      datePublished: noon("2027-01-02"), dateModified: noon(config.updated.guide),
      image: [abs("/media/gallery/big-ball-2-1600.webp"), abs("/media/gallery/ball-16-2-1080.webp"), abs("/media/gallery/dive-2-1080.webp")],
      author: { "@type": "Organization", name: config.siteName, url: abs("/") },
      publisher: ORG, isPartOf: SITE, inLanguage: "en-US",
    },
    breadcrumbs([[config.siteName, "/"], ["What is 16-inch softball?", "/16-inch-softball/"]]),
  ]),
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

// ---------- a page for each video ----------
// Search engines only list a video that has a page of its own, where it's the main thing.
const videoTpl = await readFile(path.join(SRC, "_templates", "video.html"), "utf8");
for (const v of videos) {
  const where = `videos/${v.slug}`;
  const out = render(videoTpl, {
    ...pageDefaults,
    title: esc(v.title),
    description: esc(v.description),
    path: videoUrl(v),
    ogType: "video.other",
    h1: esc(v.h1),
    videoTime: v.time,
    videoSrc: `/media/video/${v.file}.mp4`,
    videoPoster: `/media/video/${v.file}-poster.webp`,
    videoWidth: String(v.width),
    videoHeight: String(v.height),
    videoBody: v.body.map((p) => `<p>${render(p, vars, where)}</p>`).join("\n"),
    moreVideos: videos.filter((o) => o !== v).map((o) => `
            <li><a href="${videoUrl(o)}">${esc(o.name)} <span class="watch-link-time">${o.time}</span></a></li>`).join(""),
    jsonLd: ld([videoLd(v), breadcrumbs([[config.siteName, "/"], [v.h1, videoUrl(v)]])]),
  }, where);
  await mkdir(path.join(DIST, "videos", v.slug), { recursive: true });
  await writeFile(path.join(DIST, "videos", v.slug, "index.html"), out);
}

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
    jsonLd: ld([{
      "@type": "BlogPosting",
      headline: p.title,
      description: p.summary,
      url: abs(p.url),
      mainEntityOfPage: abs(p.url),
      image: abs("/img/og.jpg"),
      datePublished: noon(p.date),
      dateModified: noon(p.updated || p.date),
      author: { "@type": "Organization", name: p.author || "The League Office", url: abs("/") },
      publisher: organization,
      about: GAME,
      inLanguage: "en-US",
    }, breadcrumbs([[config.siteName, "/"], ["Devlog", "/devlog/"], [p.title, p.url]])]),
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
    description: esc(`News about ${config.siteName}, a slowpitch softball video game coming out in ${config.launchMonth}.`),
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
// lastmod is when the page's content really changed (Google ignores dates it can't trust, and
// ignores priority altogether), so it comes from site.config.json "updated", not the build date.
const urls = [
  { loc: "/", lastmod: config.updated.home },
  { loc: "/16-inch-softball/", lastmod: config.updated.guide },
  { loc: "/faq/", lastmod: config.updated.faq },
  ...videos.map((v) => ({ loc: videoUrl(v), lastmod: config.updated.videos, video: v })),
  { loc: "/devlog/", lastmod: posts[0]?.date || config.updated.home },
  { loc: "/privacy/", lastmod: config.updated.privacy },
  ...posts.map((p) => ({ loc: p.url, lastmod: p.updated || p.date })),
];
// Google finds videos sooner when the sitemap says which page each one is on.
const videoEntry = (v) => `
    <video:video>
      <video:thumbnail_loc>${config.siteUrl}/media/video/${v.thumb}</video:thumbnail_loc>
      <video:title>${esc(v.title)}</video:title>
      <video:description>${esc(v.description)}</video:description>
      <video:content_loc>${config.siteUrl}/media/video/${v.file}.mp4</video:content_loc>
      <video:duration>${v.seconds}</video:duration>
      <video:publication_date>${noon(v.uploadDate)}</video:publication_date>
    </video:video>
  `;
await writeFile(
  path.join(DIST, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${urls.map((u) => `  <url><loc>${config.siteUrl}${u.loc}</loc><lastmod>${u.lastmod}</lastmod>${u.video ? videoEntry(u.video) : ""}</url>`).join("\n")}
</urlset>
`,
);

console.log(`Built dist/ with ${posts.length} devlog post(s), ${videos.length} video pages. build ${commit} css ${vars.cssHash} js ${vars.jsHash}`);
