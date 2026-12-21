#!/usr/bin/env node
// Export the "help shape the game" answers from the remote D1 database.
//   npm run feedback            -> prints a summary, writes feedback/feedback-<date>.csv
//   npm run feedback -- --local -> reads the local dev database instead
// feedback/ is gitignored: the CSV holds subscriber emails, never commit it.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const where = process.argv.includes("--local") ? "--local" : "--remote";
const sql = "SELECT id, created_at, email, plays, where_play, wish, source, country FROM feedback ORDER BY id";
const out = execFileSync("npx", ["wrangler", "d1", "execute", "bll-feedback", where, "--json", "--command", sql], {
  cwd: ROOT, encoding: "utf8", shell: process.platform === "win32", env: { ...process.env, WRANGLER_HIDE_BANNER: "true" },
});
const rows = JSON.parse(out.slice(out.indexOf("[")))[0].results;

const cols = ["id", "created_at", "email", "plays", "where_play", "wish", "source", "country"];
const cell = (v) => (v == null ? "" : /[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n") + "\n";
mkdirSync(path.join(ROOT, "feedback"), { recursive: true });
const file = path.join(ROOT, "feedback", `feedback-${new Date().toISOString().slice(0, 10)}.csv`);
writeFileSync(file, csv);

const count = (k) => rows.reduce((m, r) => ((m[r[k] || "(blank)"] = (m[r[k] || "(blank)"] || 0) + 1), m), {});
console.log(`${rows.length} answers (${where.slice(2)}). CSV: ${path.relative(ROOT, file)}`);
console.log("plays:", count("plays"));
console.log("country:", count("country"));
for (const r of rows.slice(-15)) console.log(`- ${r.created_at.slice(0, 10)} [${r.plays || "-"}] ${r.where_play || "-"} :: ${r.wish || "-"}`);
