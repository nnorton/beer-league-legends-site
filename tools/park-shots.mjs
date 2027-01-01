// The park cards' pictures: real screenshots from the game, one per park.
//
//   node tools/park-shots.mjs                 # every park
//   node tools/park-shots.mjs archer welles2  # some of them (the ids are the game's)
//   node tools/park-shots.mjs --try archer    # take it, but leave src/media alone (look at it in the work folder)
//
// It runs the CURRENT game from a throwaway copy, never from the read-only folder (game-copy.mjs), with
// the camera list below added to that copy: the game's own field screenshots at top quality, HUD hidden.
// First run: a few minutes (clone and import). After that about 35 s for six parks at a time.
// For a new park: add a line to SHOTS, run it, look at the picture, then add the card.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { play, prepare, RAW, swap, teamId, webp, WORK } from "./game-copy.mjs";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/media/parks");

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

// our cameras, in the copy only
prepare((main) => {
  const at = main.indexOf("func _shot_park(");
  if (at < 0) throw new Error("the game's field screenshots have changed: look at _shot_park in its scripts/main.gd");
  const end = main.indexOf("\nfunc ", at + 1);
  return main.slice(0, at) + swap(main.slice(at, end), "hud.visible = false\n", `hud.visible = false
	if _args.has("views-file"):
		post_fx.visible = false
		var ours: Array = JSON.parse_string(FileAccess.get_file_as_string(str(_args["views-file"])))[park]
		camera.global_position = Vector3(ours[0][0], ours[0][1], ours[0][2])
		camera.look_at(Vector3(ours[1][0], ours[1][1], ours[1][2]), Vector3.UP)
		camera.fov = float(ours[2])
		await _settle_frames(12)
		_save_shot("%s/%s.png" % [dir, park])
		return
`) + main.slice(end);
});

const views = path.join(WORK, "views.json");
writeFileSync(views, JSON.stringify(SHOTS));

const shoot = async (id) => {
  const [, , , field, bat, sixteen] = SHOTS[id];
  await play({ name: id, size: "1920x1080", file: `${id}.png`, args: ["--shots-only=field", `--park=${id}`, `--views-file=${views.replaceAll("\\", "/")}`,
    `--home=${teamId(field)}`, `--away=${teamId(bat)}`, ...(sixteen ? ["--rules=chicago_16"] : [])] });
  if (!tryOnly) for (const [w, q] of [[480, 78], [960, 78], [1600, 80]]) webp(`${id}.png`, path.join(OUT, `${id}-${w}.webp`), w, q);
};

for (let i = 0; i < ids.length; i += 6) await Promise.all(ids.slice(i, i + 6).map(shoot));
console.log(tryOnly ? `pictures in ${RAW}` : "pictures in src/media/parks; run npm run check");
