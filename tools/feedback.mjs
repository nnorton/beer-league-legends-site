#!/usr/bin/env node
// Export what visitors sent through the site's own forms, from the remote D1 database:
//   - "help shape the game" answers  -> feedback/feedback-<date>.csv
//   - "put your team in the game"    -> feedback/teams-<date>.csv
//   npm run feedback            -> prints a summary of both and writes the CSVs
//   npm run feedback -- --local -> reads the local dev database instead
// feedback/ is gitignored: the CSVs hold email addresses, never commit them.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const where = process.argv.includes("--local") ? "--local" : "--remote";
const today = new Date().toISOString().slice(0, 10);

function query(sql) {
  const out = execFileSync("npx", ["wrangler", "d1", "execute", "bll-feedback", where, "--json", "--command", sql], {
    cwd: ROOT, encoding: "utf8", shell: process.platform === "win32", env: { ...process.env, WRANGLER_HIDE_BANNER: "true" },
  });
  return JSON.parse(out.slice(out.indexOf("[")))[0].results;
}

const cell = (v) => (v == null ? "" : /[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
function writeCsv(name, cols, rows) {
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n") + "\n";
  mkdirSync(path.join(ROOT, "feedback"), { recursive: true });
  const file = path.join(ROOT, "feedback", `${name}-${today}.csv`);
  writeFileSync(file, csv);
  return path.relative(ROOT, file);
}
const count = (rows, k) => rows.reduce((m, r) => ((m[r[k] || "(blank)"] = (m[r[k] || "(blank)"] || 0) + 1), m), {});

// ---- feedback answers
const fbCols = ["id", "created_at", "email", "plays", "where_play", "wish", "source", "country"];
const fb = query(`SELECT ${fbCols.join(", ")} FROM feedback ORDER BY id`);
console.log(`${fb.length} feedback answers (${where.slice(2)}). CSV: ${writeCsv("feedback", fbCols, fb)}`);
console.log("plays:", count(fb, "plays"));
console.log("country:", count(fb, "country"));
for (const r of fb.slice(-15)) console.log(`- ${r.created_at.slice(0, 10)} [${r.plays || "-"}] ${r.where_play || "-"} :: ${r.wish || "-"}`);

// ---- team signups
const tCols = ["id", "created_at", "team", "email", "where_play", "plays", "league", "note", "updates", "country"];
const teams = query(`SELECT ${tCols.join(", ")} FROM teams ORDER BY id`);
console.log(`\n${teams.length} team signups. CSV: ${writeCsv("teams", tCols, teams)}`);
console.log("league:", count(teams, "league"), " plays:", count(teams, "plays"));
for (const r of teams.slice(-15)) console.log(`- ${r.created_at.slice(0, 10)} ${r.team} <${r.email}> [${r.league || "-"}, ${r.plays || "-"}] ${r.where_play || "-"}${r.note ? " :: " + r.note : ""}`);
