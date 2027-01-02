// The gallery's gameplay screenshots, staged and taken in the CURRENT game (see game-copy.mjs).
//
//   node tools/gallery-shots.mjs --try              # take them all, but leave src/media alone (look in <WORK>/raw)
//   node tools/gallery-shots.mjs --try dive swing   # some of them
//   node tools/gallery-shots.mjs --keep             # write the ones last taken to src/media/gallery/<name>-<VERSION>-{540,1080}.webp
//
// The game plays a fresh at-bat every time, so no two runs are the same: --try until they're good, then --keep.
// The swings and the pitch are taken six times (square-it-up.png, square-it-up_2.png ...): copy the best over the first.
// Media is cached for a week, so new pictures get new names: raise VERSION, update index.html and
// poster.html, and delete the old files.
// Look at every picture before it goes on the site: no Duck Boy's name, no neighborhood, no league
// name, no real bar. That's why the teams here are made-up ones and the ceremonies' captions are hidden.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { play, prepare, swap, teamId, webp } from "./game-copy.mjs";

const VERSION = 2;
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/media/gallery");

// name: { size, widths and crop (when it isn't the gallery's square), park, field (in the field), bat (at the plate), at: the moment (the ceremonies), ui: HUD size, cam: [camera, looks at, field of view] }
const SHOTS = {
  "under-the-lights": { part: "above", park: "clarendon", field: "The Stepdads", bat: "The Swamp Donkeys", cam: [[-9, 16, 27], [2, 3, -30], 56] },
  "square-it-up": { part: "swing", park: "eckhart1", field: "12 Inches Combined", bat: "Cream Team", cam: [[2.6, 1.25, -3.3], [-0.1, 1.45, 0.4], 46] },
  "cheers": { part: "cheers", park: "lincoln5", field: "Cream Team", bat: "12 Inches Combined", ui: 1.45 },
  "benches-clear": { part: "brawl", park: "hamlin_nw", field: "The Swamp Donkeys", bat: "The Stepdads", ui: 1.45, cam: [[-1.2, 2.5, 2.2], [0.7, 1.5, -7], 58] },
  "dive": { part: "dive", park: "grant13", field: "The Incredibles", bat: "Cream Team", rules: "chicago_16" },
  "arc-check": { part: "arc", park: "welles2", field: "The Incredibles", bat: "Cream Team", ui: 1.45 },
  "hall-of-fame": { part: "hall", field: "The Stepdads", bat: "The Swamp Donkeys", at: 20.8, zoom: 0.86 },
  // for /16-inch-softball/: the same swing with each ball (catcher with and without a glove), and the big ball up close
  "ball-12": { part: "swing", park: "forest1", field: "The Incredibles", bat: "Cream Team", size: "1440x1080", crop: "1080:810:0:190", cam: [[2.5, 1.2, -3.1], [-0.72, 1.0, 0.4], 42] },
  "ball-16": { part: "swing", park: "forest1", field: "The Incredibles", bat: "Cream Team", rules: "chicago_16", size: "1440x1080", crop: "1080:810:0:190", cam: [[2.5, 1.2, -3.1], [-0.72, 1.0, 0.4], 42] },
  "big-ball": { part: "pitch", park: "grant13", field: "The Incredibles", bat: "Cream Team", rules: "chicago_16", size: "1920x1080", widths: [1600, 960], cam: [[0.45, -0.12, 1.15], [-0.12, 0.1, 0], 50] },
  "champions": { part: "champions", field: "The Swamp Donkeys", bat: "The Stepdads", at: 19.4, zoom: 0.92 },
};

// Our stage directions, added to the copy's main script.
const STAGE = `

func _site_shot(dir: String) -> void:
	var o: Dictionary = JSON.parse_string(str(_args["site"]))
	var file := "%s/%s.png" % [dir, o["name"]]
	var s: Dictionary = menus.settings.duplicate(true)
	s["home"] = o["home"]
	s["away"] = o["away"]
	s["trash_talk"] = true
	s["drinking"] = true
	get_tree().root.content_scale_factor = float(o.get("ui", 1.0))
	RenderingServer.render_loop_enabled = false
	match str(o["part"]):
		"above":
			director.autopilot = true
			_on_start("game", {"settings": s, "user_side": 0})
			await _wait_state([GameDirector.S.FLIGHT], 60.0)
			await _wait_secs(0.7)
			await _site_look(o, file, false)
		"swing":
			director.autopilot = true
			director.bot_swing = "baseball"
			_on_start("game", {"settings": s, "user_side": 0})
			for k in range(1, 7):
				var t := 0.0
				while t < 600.0:
					await get_tree().process_frame
					t += get_process_delta_time()
					if director.st == GameDirector.S.FLIGHT and not director.swing.is_empty() and director.contact_t > 0.0 \\
							and absf(float(director.swing.get("arrive_t", 0.0)) - director.contact_t) < 0.03 and director.flight_t >= director.contact_t - 0.017:
						break
				await _site_look(o, file if k == 1 else file.replace(".png", "_%d.png" % k), false, director.batter_fig.global_position)
				await _wait_state([GameDirector.S.PRE_PITCH], 60.0)
		"pitch":
			director.autopilot = true
			_on_start("game", {"settings": s, "user_side": 0})
			for k in range(1, 7):
				await _wait_state([GameDirector.S.FLIGHT], 60.0)
				await _wait_secs(0.06 * k)
				await _site_look(o, file if k == 1 else file.replace(".png", "_%d.png" % k), false, director.ball.global_position)
				await _wait_state([GameDirector.S.PRE_PITCH], 60.0)
		"cheers":
			_on_start("game", {"settings": s, "user_side": 0})
			director.autopilot = false
			await _wait_state([GameDirector.S.PRE_PITCH], 30.0)
			await _wait_secs(2.0)
			director._talk_pitch[0] = -1
			director._talk_want[0] = "beer"
			await _wait_banner("CHEERS", 10.0)
			await _wait_secs(0.5)
			await _site_look(o, file, true)
		"brawl":
			director.autopilot = true
			_on_start("game", {"settings": s, "user_side": 0})
			await _wait_secs(3.5)
			await _wait_state([GameDirector.S.PRE_PITCH], 60.0)
			director.trash.fight_forfeit = 0.0
			for n in 200:
				director.trash.heat = 100.0
				director.trash.fights = 0
				director.trash.offenses = [0, 0]
				if _shot_talk(0, "opp", "fight"):
					break
			var b := 0.0
			while director._brawl.is_empty() and b < 30.0:
				await get_tree().process_frame
				b += get_process_delta_time()
			await _wait_secs(2.1)   # everybody's there, and the umpire's card is up
			await _site_look(o, file, true)
		"hall", "champions":
			_to_menu(true)
			var scene: Node
			if str(o["part"]) == "hall":
				var c := demo_career(1)
				var plaque := Career.retire_jersey(c)
				play_career_scene(c, plaque, func() -> void: pass, {"narrator": ""})
				scene = career_scene
			else:
				var season := demo_beer_season(str(o["home"]))
				play_shirt_scene(season, BeerLeague.award(season, menus_record_line(season)), func() -> void: pass)
				scene = shirt_scene
			scene.playing = false
			RenderingServer.render_loop_enabled = true
			await _settle_frames(20)
			for at in o["at"]:
				scene.pose_at(float(at))
				_site_bare()
				scene.cam.fov *= float(o.get("zoom", 1.0))
				await _settle_frames(8)
				_save_shot(file if at == o["at"][0] else file.replace(".png", "_%s.png" % at))
	get_tree().quit()


func _site_bare() -> void:
	for l in get_tree().root.find_children("*", "CanvasLayer", true, false):
		if l != post_fx:
			l.visible = false


func _site_look(o: Dictionary, file: String, with_hud: bool, from := Vector3.ZERO) -> void:
	get_tree().paused = true
	hud.visible = with_hud
	if not with_hud:
		_site_bare()
		for f in director.fielder_figs.values() + [director.umpire_fig]:
			f.set_ghost(1.0)   # (solid again: from behind the plate you see through them)
	if o.has("cam"):
		camera.process_mode = Node.PROCESS_MODE_ALWAYS
		camera.set_mode("free", true)
		camera.global_position = from + Vector3(o["cam"][0][0], o["cam"][0][1], o["cam"][0][2])
		camera.look_at(from + Vector3(o["cam"][1][0], o["cam"][1][1], o["cam"][1][2]), Vector3.UP)
		camera.fov = float(o["cam"][2])
	RenderingServer.render_loop_enabled = true
	await _settle_frames(12)
	_save_shot(file)
	RenderingServer.render_loop_enabled = false
	get_tree().paused = false
`;

const args = process.argv.slice(2);
const keep = args.includes("--keep");
if (keep === args.includes("--try")) throw new Error("say --try (take them) or --keep (put the ones last taken on the site)");
const named = args.filter((a) => !a.startsWith("--"));
const names = named.length ? named : Object.keys(SHOTS);
for (const n of names) if (!SHOTS[n]) throw new Error(`no shot called "${n}": ${Object.keys(SHOTS).join(", ")}`);

const file = (name) => ({ arc: "18_training_arc.png", dive: "layout_chicago_16_man_dive_2_ball.png" })[SHOTS[name].part] || `${name}.png`;

if (!keep) prepare((main) => {
  // our own stage, ahead of the game's screenshot modes
  main = swap(main, `	if _args.get("shots-only", "") == "roofs":\n`, `	if _args.has("ui-scale"):
		get_tree().root.content_scale_factor = float(_args["ui-scale"])
	if _args.has("site"):
		await _site_shot(dir)
		return
	if _args.get("shots-only", "") == "roofs":\n`);
  // the game's own diving catches and Hall of Fame career, with our teams in them
  main = swap(main, `		s["home"] = g[2]\n		s["away"] = g[3]\n`, `		s["home"] = str(_args.get("home", g[2]))\n		s["away"] = str(_args.get("away", g[3]))\n`);
  main = swap(main, `					_save_shot("%s/layout_%s_%s_%s.png" % [`, `					_site_bare()\n					await _settle_frames(2)\n					_save_shot("%s/layout_%s_%s_%s.png" % [`);
  main = swap(main, `	Career.join_team(c, "duck_boys")\n	Career.make_captain(c)\n	Career.start_season(c)\n	for y in seasons:\n		quick_season(c)\n		Career.end_season(c)\n		if y < seasons - 1:\n			Career.start_season(c)\n	# (it has been`,
    `	Career.join_team(c, "stepdads")\n	Career.make_captain(c)\n	Career.start_season(c)\n	for y in seasons:\n		quick_season(c)\n		Career.end_season(c)\n		if y < seasons - 1:\n			Career.start_season(c)\n	# (it has been`);
  return main + STAGE;
});

const take = async (name) => {
  const { part, park, field, bat, rules, at, ui, cam, zoom, size = "1080x1080" } = SHOTS[name];
  const home = teamId(field), away = teamId(bat);
  const common = [...(park ? [`--park=${park}`] : []), `--home=${home}`, `--away=${away}`, ...(rules ? [`--rules=${rules}`] : [])];
  const own = part === "arc" ? ["--shots-only=training", `--ui-scale=${ui}`] : part === "dive" ? ["--shots-only=layouts", "--want=dive"]
    : [`--site=${JSON.stringify({ name, part, home, away, ui, cam, zoom, at: at && [at, at - 0.6, at + 0.6] })}`];
  await play({ name, size, file: file(name), args: [...own, ...common], fast: part !== "arc" && part !== "dive" });
};

if (keep) {
  for (const n of names) {
    const [big, small] = SHOTS[n].widths || [1080, 540];
    webp(file(n), path.join(OUT, `${n}-${VERSION}-${big}.webp`), big, 82, SHOTS[n].crop);
    webp(file(n), path.join(OUT, `${n}-${VERSION}-${small}.webp`), small, 78, SHOTS[n].crop);
  }
} else for (let i = 0; i < names.length; i += 5) {
  const done = await Promise.allSettled(names.slice(i, i + 5).map(take));
  for (const d of done) if (d.status === "rejected") { console.error(d.reason.message); process.exitCode = 1; }
}
