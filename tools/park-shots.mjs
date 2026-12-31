// The park cards' pictures: real screenshots from the game, one per park.
//
//   node tools/park-shots.mjs                 # every park
//   node tools/park-shots.mjs archer welles2  # some of them (the ids are the game's)
//   node tools/park-shots.mjs --try archer    # take it, but leave src/media alone (look at it in the work folder)
//
// It runs the CURRENT game from a throwaway copy, never from the read-only folder:
//   1. clones the game's main branch into the work folder (WORK, default <temp>/bll-park-shots),
//   2. adds the camera list below to that copy and turns its window's focus off,
//   3. runs the game's own field screenshots at top quality with the HUD hidden, muted, with a
//      throwaway save folder (APPDATA), so the owner's saves and settings are never touched,
//   4. writes src/media/parks/<id>-{480,960,1600}.webp.
// Needs Godot (GODOT=path, default: the one in Downloads), gh/git access to the game and ffmpeg.
// First run: a few minutes (clone and import). After that about 35 s for six parks at a time.
// For a new park: add a line to SHOTS, run it, look at the picture, then add the card.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WORK = process.env.WORK || path.join(os.tmpdir(), "bll-park-shots");
const GAME = path.join(WORK, "game-shots");
const RAW = path.join(WORK, "raw");
const OUT = path.join(ROOT, "src/media/parks");
const GODOT = process.env.GODOT || path.join(os.homedir(), "Downloads/Godot_v4.8-stable_win64.exe/Godot_v4.8-stable_win64_console.exe");
const REPO = "https://github.com/nnorton/slowpitch-sim.git";

// id: [camera, looks at, field of view, team in the field, team at bat, 16-inch?]
// Meters: home plate is 0,0,0; x grows toward first base, center field is -z.
const SHOTS = {
  clarendon: [[-22, 8, 8], [12, 3, -34], 52, "Duck Boys", "The Incredibles"],
  welles2: [[-10, 9, -52], [22, 5, 20], 45, "The Stepdads", "The Swamp Donkeys"],
  waveland: [[16, 11, 16], [-50, 6, -110], 38, "12 Inches Combined", "Cream Team"],
  lincoln5: [[0, 12, 13], [0, 3, -60], 48, "Ohio Elite", "The Incredibles", true],
  hamlin_nw: [[0, 13, 22], [0, 2, -46], 46, "Cody Kai", "The Stepdads", true],
  stanton: [[10, 8, -54], [-6, 6, 14], 46, "The Incredibles", "Patchwork Peacocks"],
  grant13: [[0, 14, 25], [0, 13, -80], 48, "Patchwork Peacocks", "12 Inches Combined", true],
  humboldt3: [[-8, 17, -54], [2, 2, 26], 46, "The Swamp Donkeys", "The Stepdads"],
  eckhart1: [[10, 6, -56], [-14, 12, 30], 44, "Cream Team", "Duck Boys"],
  union_sw: [[8, 9, -60], [-8, 14, 40], 46, "The Stepdads", "The Incredibles", true],
  harrison_sw: [[-18, 9, -56], [14, 6, 30], 46, "All Da Smoke", "12 Inches Combined", true],
  archer: [[12, 10, 13], [-20, 6, -62], 44, "Cooleros", "The Swamp Donkeys", true],
  armour1: [[-44, 18, -48], [15, 9, 20], 44, "Ohio Elite", "Cream Team"],
  washington17: [[18, 11, -56], [-4, 3, 6], 46, "Yuggernauts", "Patchwork Peacocks"],
  melas2: [[-6, 14, -62], [2, 4, 18], 44, "The Incredibles", "The Swamp Donkeys"],
  forest1: [[26, 9, -44], [-20, 5, 24], 46, "12 Inches Combined", "Duck Boys", true],
  mccaslin1: [[0, 14, -64], [0, 3, 10], 44, "Duck Boys", "Yuggernauts"],
  summerlakes1: [[12, 8, -52], [-10, 8, 18], 44, "Patchwork Peacocks", "The Stepdads"],
};

const args = process.argv.slice(2);
const tryOnly = args.includes("--try");
const named = args.filter((a) => !a.startsWith("--"));
const ids = named.length ? named : Object.keys(SHOTS);
for (const id of ids) if (!SHOTS[id]) throw new Error(`no camera for "${id}": add it to SHOTS`);

if (path.resolve(WORK).includes("slowpitch-sim-readonly")) throw new Error("never in the read-only game folder");
mkdirSync(RAW, { recursive: true });
const env = (name) => {
  const home = path.join(WORK, "home", name);
  mkdirSync(path.join(home, "r"), { recursive: true });
  mkdirSync(path.join(home, "l"), { recursive: true });
  return { ...process.env, APPDATA: path.join(home, "r"), LOCALAPPDATA: path.join(home, "l") };
};
const git = (...a) => execFileSync("git", ["-C", GAME, ...a], { stdio: "inherit" });

if (!existsSync(path.join(GAME, "project.godot"))) {
  execFileSync("git", ["clone", "-q", "--depth", "1", "--filter=blob:none", "--no-checkout", REPO, GAME], { stdio: "inherit" });
  git("sparse-checkout", "set", "--no-cone", "/*", "!/docs/", "!/tests/", "!/player_audio_pack/", "!/umpire_audio_pack/");
  git("checkout", "-q", "main");
}

// our cameras, in the copy only
{
  const f = path.join(GAME, "scripts/main.gd");
  let s = readFileSync(f, "utf8");
  if (!s.includes("views-file")) {
    const at = s.indexOf("hud.visible = false\n", s.indexOf("func _shot_park("));
    if (at < 0) throw new Error("the game's field screenshots have changed: look at _shot_park in its scripts/main.gd");
    const end = at + "hud.visible = false\n".length;
    s = s.slice(0, end) + `	if _args.has("views-file"):
		post_fx.visible = false
		var ours: Array = JSON.parse_string(FileAccess.get_file_as_string(str(_args["views-file"])))[park]
		camera.global_position = Vector3(ours[0][0], ours[0][1], ours[0][2])
		camera.look_at(Vector3(ours[1][0], ours[1][1], ours[1][2]), Vector3.UP)
		camera.fov = float(ours[2])
		await _settle_frames(12)
		_save_shot("%s/%s.png" % [dir, park])
		return
` + s.slice(end);
    writeFileSync(f, s);
  }
  const p = path.join(GAME, "project.godot");
  const g = readFileSync(p, "utf8");
  if (!g.includes("no_focus")) writeFileSync(p, g.replace("window/size/mode=2", "window/size/mode=0\nwindow/size/no_focus=true"));
}
if (!existsSync(path.join(GAME, ".godot/imported"))) {
  console.log("importing the game's files (a few minutes, once)");
  execFileSync(GODOT, ["--headless", "--audio-driver", "Dummy", "--path", GAME, "--import"], { env: env("import"), stdio: "ignore" });
}

// team names to the game's ids
const teams = {};
for (const f of readdirSync(path.join(GAME, "data/teams"))) {
  if (f.endsWith(".json")) teams[JSON.parse(readFileSync(path.join(GAME, "data/teams", f), "utf8")).name] = f.replace(".json", "");
}
for (const m of readFileSync(path.join(GAME, "scripts/sim/local_teams.gd"), "utf8").matchAll(/^\t"(\w+)": \{[^\n]*?"name": "([^"]+)"/gm)) teams[m[2]] ??= m[1];
const team = (name) => teams[name] || teams[name.replace(/^The /, "")] || (() => { throw new Error(`no team called ${name}`); })();

const views = path.join(WORK, "views.json");
writeFileSync(views, JSON.stringify(SHOTS));

const shoot = (id) => new Promise((resolve, reject) => {
  const [, , , field, bat, sixteen] = SHOTS[id];
  const child = spawn(GODOT, ["--audio-driver", "Dummy", "--path", GAME, "--windowed", "--resolution", "1920x1080", "--position", "6000,6000", "--",
    `--shots=${RAW.replaceAll("\\", "/")}`, "--shots-only=field", `--park=${id}`, "--quality=ultra", `--views-file=${views.replaceAll("\\", "/")}`,
    "--no-splash", `--home=${team(field)}`, `--away=${team(bat)}`, ...(sixteen ? ["--rules=chicago_16"] : [])], { env: env(id), stdio: "ignore" });
  const timer = setTimeout(() => child.kill(), 170_000);
  child.on("exit", (code) => {
    clearTimeout(timer);
    if (code !== 0 || !existsSync(path.join(RAW, `${id}.png`))) return reject(new Error(`${id}: the game stopped with ${code}`));
    if (!tryOnly) {
      mkdirSync(OUT, { recursive: true });
      for (const [w, q] of [[480, 78], [960, 78], [1600, 80]]) {
        execFileSync("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i", path.join(RAW, `${id}.png`), "-vf", `scale=${w}:-2:flags=lanczos`,
          "-frames:v", "1", "-c:v", "libwebp", "-quality", String(q), "-compression_level", "6", path.join(OUT, `${id}-${w}.webp`)]);
      }
    }
    console.log("ok", id);
    resolve();
  });
});

for (let i = 0; i < ids.length; i += 6) await Promise.all(ids.slice(i, i + 6).map(shoot));
console.log(tryOnly ? `pictures in ${RAW}` : `pictures in ${path.relative(ROOT, OUT)}; run npm run check`);
