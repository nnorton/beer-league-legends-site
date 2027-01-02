// A throwaway copy of the CURRENT game to take pictures in, for park-shots.mjs and gallery-shots.mjs.
// Never the read-only folder: it clones the game's main branch into WORK (default <temp>/bll-park-shots),
// or brings the clone that's there up to date, and changes only that copy. Each run of the game gets
// its own throwaway save folder (APPDATA), no sound and a window off the screen that never takes the focus.
// Needs Godot (GODOT=path, default: the one in Downloads), git access to the game, and ffmpeg.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export const WORK = process.env.WORK || path.join(os.tmpdir(), "bll-park-shots");
export const RAW = path.join(WORK, "raw");
const GAME = path.join(WORK, "game-shots");
const GODOT = process.env.GODOT || path.join(os.homedir(), "Downloads/Godot_v4.8-stable_win64.exe/Godot_v4.8-stable_win64_console.exe");
const REPO = "https://github.com/nnorton/slowpitch-sim.git";
const MAIN = "scripts/main.gd";

if (path.resolve(WORK).includes("slowpitch-sim-readonly")) throw new Error("never in the read-only game folder");

const env = (name) => {
  const home = path.join(WORK, "home", name);
  for (const d of ["r", "l"]) mkdirSync(path.join(home, d), { recursive: true });
  return { ...process.env, APPDATA: path.join(home, "r"), LOCALAPPDATA: path.join(home, "l") };
};
const git = (...a) => execFileSync("git", ["-C", GAME, ...a], { encoding: "utf8" }).trim();

/** The newest game, ready to run. `edit(source)` returns its main script with our cameras added. */
export function prepare(edit) {
  mkdirSync(RAW, { recursive: true });
  if (!existsSync(path.join(GAME, "project.godot"))) {
    execFileSync("git", ["clone", "-q", "--depth", "1", "--filter=blob:none", "--no-checkout", REPO, GAME], { stdio: "inherit" });
    git("sparse-checkout", "set", "--no-cone", "/*", "!/docs/", "!/tests/", "!/player_audio_pack/", "!/umpire_audio_pack/");
    git("checkout", "-q", "main");
  } else {
    git("fetch", "-q", "--depth", "1", "origin", "main");
    git("checkout", "-q", "--", "project.godot", MAIN);
    git("checkout", "-q", "--detach", "FETCH_HEAD");
  }
  const project = path.join(GAME, "project.godot");
  const settings = readFileSync(project, "utf8");
  console.log("game version", settings.match(/config\/version="([^"]+)"/)?.[1]);
  writeFileSync(project, settings.replace("window/size/mode=2", "window/size/mode=0\nwindow/size/no_focus=true"));
  const main = path.join(GAME, MAIN);
  writeFileSync(main, edit(readFileSync(main, "utf8").replaceAll("\r\n", "\n")));

  const mark = path.join(WORK, "imported.txt");
  const head = git("rev-parse", "HEAD");
  if (!existsSync(mark) || readFileSync(mark, "utf8") !== head) {
    console.log("importing the game's files (a few minutes the first time)");
    execFileSync(GODOT, ["--headless", "--audio-driver", "Dummy", "--path", GAME, "--import"], { env: env("import"), stdio: "ignore" });
    writeFileSync(mark, head);
  }
}

/** Puts `text` in place of the one `find` in the source, or says what to look at. */
export function swap(source, find, text) {
  if (source.split(find).length !== 2) throw new Error(`the game's ${MAIN} has changed: can't find "${find.trim().slice(0, 60)}" once`);
  return source.replace(find, () => text);
}

/** A team's name ("The Stepdads") to the game's id for it. */
export function teamId(name) {
  const ids = {};
  const dir = path.join(GAME, "data/teams");
  for (const f of readdirSync(dir)) if (f.endsWith(".json")) ids[JSON.parse(readFileSync(path.join(dir, f), "utf8")).name] = f.replace(".json", "");
  for (const m of readFileSync(path.join(GAME, "scripts/sim/local_teams.gd"), "utf8").matchAll(/^\t"(\w+)": \{[^\n]*?"name": "([^"]+)"/gm)) ids[m[2]] ??= m[1];
  const id = ids[name] || ids[name.replace(/^The /, "")];
  if (!id) throw new Error(`no team called ${name}`);
  return id;
}

/** Runs the game's screenshot mode; resolves when it has quit and `file` (in RAW) is there. */
export function play({ name, size, file, args, fast = false }) {
  return new Promise((resolve, reject) => {
    const child = spawn(GODOT, ["--audio-driver", "Dummy", "--path", GAME, "--windowed", "--resolution", size, "--position", "6000,6000",
      ...(fast ? ["--fixed-fps", "60"] : []), "--", `--shots=${RAW.replaceAll("\\", "/")}`, "--quality=ultra", "--no-splash", ...args], { env: env(name), stdio: "ignore" });
    const timer = setTimeout(() => child.kill(), 170_000);
    child.on("exit", (code) => {
      clearTimeout(timer);
      if (code !== 0 || !existsSync(path.join(RAW, file))) return reject(new Error(`${name}: the game stopped with ${code}`));
      console.log("ok", name);
      resolve();
    });
  });
}

/** One RAW picture to a WebP, `w` pixels wide. `crop` is ffmpeg's "width:height:x:y". */
export function webp(file, out, w, quality, crop) {
  mkdirSync(path.dirname(out), { recursive: true });
  execFileSync("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i", path.join(RAW, file), "-vf", `${crop ? `crop=${crop},` : ""}scale=${w}:-2:flags=lanczos`,
    "-frames:v", "1", "-c:v", "libwebp", "-quality", String(quality), "-compression_level", "6", out]);
}
