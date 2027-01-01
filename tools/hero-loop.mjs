// The silent loop behind the crest (home page and /poster), filmed in the CURRENT game (see game-copy.mjs).
//
//   node tools/hero-loop.mjs --try              # film every scene (frames in <WORK>/raw/film/<scene>), then look at them
//   node tools/hero-loop.mjs --try swing coed   # some of them
//   node tools/hero-loop.mjs --keep             # cut the ones last filmed into src/media/video/hero-<VERSION>-{720,480}.{webm,mp4} + poster
//
// The game plays a fresh at-bat every time: film until they're good, then --keep.
// Media is cached for a week, so a new loop gets a new name: raise VERSION, update index.html and
// poster.html, delete the old files. As in gallery-shots.mjs, no Duck Boys (their names are on their
// backs), no neighborhood, no league name and no real bar on screen.
import { execFile } from "node:child_process";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { play, prepare, RAW, swap, teamId } from "./game-copy.mjs";

const VERSION = 2;
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/media/video");
const FILM = path.join(RAW, "film");

// In the loop's order. cam: [camera, looks at] at the start, the same at the end, field of view.
// cut: [first frame, how many] of what was filmed, at 30 a second.
const SCENES = {
  above: { park: "clarendon", field: "The Stepdads", bat: "The Swamp Donkeys", secs: 2.6, cam: [[-9, 15, 27], [2, -5, -30], [-6, 12.5, 24.5], [1, -4, -30], 56], cut: [0, 72] },
  coed: { park: "waveland", field: "Lord of the Swings", bat: "Smells Like Team Spirit", rules: "chicago_coed_12", woman: true, secs: 2.6, cam: [[2.9, 1.3, -3.4], [0, 1.15, 0.3], [2.4, 1.25, -3.6], [0, 1.15, 0.3], 46], cut: [8, 54] },
  dive: { park: "grant13", field: "The Incredibles", bat: "Cream Team", rules: "chicago_16", cut: [0, 50] },
  swing: { park: "eckhart1", field: "12 Inches Combined", bat: "Cream Team", secs: 2.6, cam: [[2.7, 1.2, -3.1], [-0.1, 1.3, 0.4], [2.5, 1.3, -3.7], [-0.1, 1.3, 0.4], 46], cut: [8, 62] },
  brawl: { park: "hamlin_nw", field: "The Swamp Donkeys", bat: "The Stepdads", secs: 2.8, cam: [[-1.6, 2.3, 1.2], [0.7, 1.1, -7], [-0.6, 2.0, -0.6], [0.7, 1.1, -7], 54], cut: [6, 72] },
  champions: { field: "Cream Team", bat: "The Stepdads", secs: 2.6, at: 17.6, cut: [0, 72] },
};

const STAGE = `

func _site_bare() -> void:
	for l in get_tree().root.find_children("*", "CanvasLayer", true, false):
		if l != post_fx:
			l.visible = false
	# and the words that float over the players: the page's own text goes over this
	for l in get_tree().root.find_children("*", "Label3D", true, false):
		if l.billboard == BaseMaterial3D.BILLBOARD_ENABLED:
			l.layers = 0


func _site_film() -> void:
	var o: Dictionary = JSON.parse_string(str(_args["film"]))
	var s: Dictionary = menus.settings.duplicate(true)
	s["home"] = o["home"]
	s["away"] = o["away"]
	s["trash_talk"] = true
	RenderingServer.render_loop_enabled = false
	camera.see_through_on = false
	if str(o["name"]) == "champions":
		_to_menu(true)
		var season := demo_beer_season(str(o["home"]))
		play_shirt_scene(season, BeerLeague.award(season, menus_record_line(season)), func() -> void: pass)
		shirt_scene.playing = false
		await _site_roll(o, Vector3.ZERO)
	else:
		director.autopilot = true
		director.bot_swing = "baseball"
		_on_start("game", {"settings": s, "user_side": 0})
		await _wait_secs(3.5)
		await _wait_state([GameDirector.S.PRE_PITCH], 60.0)
		if str(o["name"]) == "brawl":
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
			await _wait_secs(0.7)
			await _site_roll(o, Vector3.ZERO)
		else:
			# at-bats until a right-handed batter (a woman, where that's asked) puts one in play
			for n in 60:
				var t := 0.0
				while t < 120.0:
					await get_tree().process_frame
					t += get_process_delta_time()
					if director.st == GameDirector.S.FLIGHT and director.contact_t > 0.0 and director.flight_t >= director.contact_t - 1.0:
						break
				var who = director.batter_fig
				if str(o["name"]) != "above" and (who.global_position.x > 0.0 or bool(o.get("woman", false)) != bool(who.woman)):
					await _wait_state([GameDirector.S.PRE_PITCH], 60.0)
					continue
				await _site_roll(o, Vector3.ZERO if str(o["name"]) == "above" else who.global_position)
				if director.st == GameDirector.S.PLAY:
					break
				await _wait_state([GameDirector.S.PRE_PITCH], 60.0)
	get_tree().quit()


## Films o["secs"] at 30 frames a second (run with --fixed-fps 60).
func _site_roll(o: Dictionary, from: Vector3) -> void:
	var own := Camera3D.new()
	add_child(own)
	RenderingServer.render_loop_enabled = true
	var n := int(float(o["secs"]) * 60.0)
	for i in n + 8:          # (the first few settle the picture and aren't kept)
		var k := clampf(float(i - 8) / float(n - 1), 0.0, 1.0)
		_site_bare()
		if shirt_scene != null:
			shirt_scene.pose_at(float(o["at"]) + k * float(o["secs"]))
		else:
			var c: Array = o["cam"]
			own.global_position = from + _v(c[0]).lerp(_v(c[2]), k)
			own.look_at(from + _v(c[1]).lerp(_v(c[3]), k), Vector3.UP)
			own.fov = float(c[4])
			own.current = true
			director.fielder_figs["C"].set_ghost(1.0)
			director.umpire_fig.set_ghost(1.0)
		if i < 8 and shirt_scene == null:
			Engine.time_scale = 0.01
		elif str(o["name"]) in ["swing", "coed"]:      # slower round the hit
			Engine.time_scale = 0.45 if director.st == GameDirector.S.FLIGHT and director.flight_t > director.contact_t - 0.22 or director.st == GameDirector.S.PLAY and director.play != null and director.play.t < 0.12 else 1.0
		else:
			Engine.time_scale = 1.0
		await RenderingServer.frame_post_draw
		if i >= 8 and i % 2 == 0:
			get_viewport().get_texture().get_image().save_jpg("%s/%03d.jpg" % [o["dir"], (i - 8) / 2], 0.97)
	Engine.time_scale = 1.0
	RenderingServer.render_loop_enabled = false
	own.queue_free()
	camera.current = true


func _v(a: Array) -> Vector3:
	return Vector3(a[0], a[1], a[2])
`;

const args = process.argv.slice(2);
const keep = args.includes("--keep");
if (keep === args.includes("--try")) throw new Error("say --try (film) or --keep (cut the loop from what was last filmed)");
const named = args.filter((a) => !a.startsWith("--"));
const names = named.length ? named : Object.keys(SCENES);
for (const n of names) if (!SCENES[n]) throw new Error(`no scene called "${n}": ${Object.keys(SCENES).join(", ")}`);
const CLIP = "clip_chicago_16_man_dive_"; // the game's own film of a diving catch: numbered from 001, in RAW

const film = async (name) => {
  const { park, field, bat, rules, cut, ...o } = SCENES[name];
  const home = teamId(field), away = teamId(bat), dir = path.join(FILM, name);
  const common = [...(park ? [`--park=${park}`] : []), `--home=${home}`, `--away=${away}`, ...(rules ? [`--rules=${rules}`] : [])];
  if (name === "dive") {
    for (const f of readdirSync(RAW)) if (f.startsWith(CLIP)) rmSync(path.join(RAW, f));
    return play({ name, size: "1080x1080", file: `${CLIP}040.png`, args: ["--shots-only=layouts", "--want=dive", "--clip", ...common] });
  }
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  await play({ name, size: "1080x1080", file: `film/${name}/040.jpg`, fast: true, args: [`--film=${JSON.stringify({ name, home, away, dir: dir.replaceAll("\\", "/"), ...o })}`, ...common] });
};

if (!keep) {
  prepare((main) => {
    main = swap(main, `	if _args.get("shots-only", "") == "roofs":\n`, `	if _args.has("film"):\n		await _site_film()\n		return\n	if _args.get("shots-only", "") == "roofs":\n`);
    main = swap(main, `		s["home"] = g[2]\n		s["away"] = g[3]\n`, `		s["home"] = str(_args.get("home", g[2]))\n		s["away"] = str(_args.get("away", g[3]))\n`);
    main = swap(main, `						_save_shot("%s/clip_%s_%s_%03d.png"`, `						_site_bare()\n						await _settle_frames(1)\n						_save_shot("%s/clip_%s_%s_%03d.png"`);
    return main + STAGE;
  });
  const done = await Promise.allSettled(names.map(film));
  for (const d of done) if (d.status === "rejected") { console.error(d.reason.message); process.exitCode = 1; }
} else {
  const ff = (...a) => promisify(execFile)("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", ...a]);
  const jobs = [];
  const order = Object.keys(SCENES);
  const inputs = order.flatMap((n) => ["-framerate", "30", "-start_number", String(SCENES[n].cut[0] + (n === "dive" ? 1 : 0)), "-i",
    n === "dive" ? path.join(RAW, `${CLIP}%03d.png`) : path.join(FILM, n, "%03d.jpg")]);
  const graph = (size) => order.map((n, i) => `[${i}:v]trim=end_frame=${SCENES[n].cut[1]},setpts=PTS-STARTPTS,scale=${size}:${size}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1[s${i}]`).join(";")
    + `;${order.map((_, i) => `[s${i}]`).join("")}concat=n=${order.length}:v=1:a=0[v]`;
  const tags = ["-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];
  for (const [size, vp9, x264] of [[720, 42, 28], [480, 43, 29]]) {
    const out = path.join(OUT, `hero-${VERSION}-${size}`);
    jobs.push(ff(...inputs, "-filter_complex", graph(size), "-map", "[v]", "-an", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", String(vp9), "-row-mt", "1", "-deadline", "good", "-cpu-used", "1", "-g", "90", ...tags, `${out}.webm`));
    jobs.push(ff(...inputs, "-filter_complex", graph(size), "-map", "[v]", "-an", "-c:v", "libx264", "-preset", "slow", "-crf", String(x264), "-profile:v", "high", "-movflags", "+faststart", ...tags, `${out}.mp4`));
  }
  // the poster is the loop's first frame, so nothing jumps when it starts
  jobs.push(ff("-i", path.join(FILM, order[0], `${String(SCENES[order[0]].cut[0]).padStart(3, "0")}.jpg`), "-vf", "scale=720:720:flags=lanczos", "-frames:v", "1", "-c:v", "libwebp", "-quality", "68", "-compression_level", "6", path.join(OUT, `hero-${VERSION}-poster.webp`)));
  await Promise.all(jobs);
}
