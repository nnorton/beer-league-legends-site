#!/usr/bin/env bash
# Builds every optimized media file the site serves from the large originals.
#
#   bash tools/make-media.sh            # everything
#   bash tools/make-media.sh hero       # one group: hero | trailer | trailer2 | stills | audio
#
# Inputs (never committed; see .gitignore):
#   assets/Beer League Legends Trailer v3.mp4   1080x1350 (4:5), 72 s, gameplay in the
#                                                top 1080x1080, caption band below
#   assets/Beer League Legends Trailer 2.mp4    1080x1920 (9:16), 2:08 (trailer 2, Dec 27 2026;
#                                                the owner's file was "Keep the Majors - Chicago Cut")
# Soundtrack clips and album covers are read (read-only!) from the game repo, as the
# owner directed for the soundtrack teaser. Nothing is ever written there.
#
# Outputs go to src/media/ and are committed.
set -euo pipefail
cd "$(dirname "$0")/.."

TRAILER="assets/Beer League Legends Trailer v3.mp4"
TRAILER2="assets/Beer League Legends Trailer 2.mp4"
GAME="${GAME_REPO:-$HOME/code/slowpitch-sim-readonly}"
MUSIC="$GAME/assets/audio/music"
OUT="src/media"
FF="ffmpeg -nostdin -hide_banner -loglevel error -y"  # -nostdin: the clip lists below are read from stdin
WHAT="${1:-all}"

mkdir -p "$OUT/video" "$OUT/gallery" "$OUT/audio" "$OUT/covers"

webp() { # webp <in> <out> <filter> [quality]
  $FF -i "$1" -vf "$3" -frames:v 1 -c:v libwebp -quality "${4:-80}" -compression_level 6 "$2"
}

if [[ $WHAT == all || $WHAT == hero ]]; then
  echo "== hero loop (muted, ~11 s montage of the square gameplay area)"
  # Segments sit inside the trailer's shots (cuts at 2.37, 16.33/19.1, 28.87/31.67,
  # 44.2/46.97, 47.77/49.17) so no frame of a neighbouring shot sneaks in.
  GRAPH="[0:v]split=5[a][b][c][d][e];
    [a]trim=0.45:2.30,setpts=PTS-STARTPTS[s1];
    [b]trim=16.42:18.98,setpts=PTS-STARTPTS[s2];
    [c]trim=28.95:31.60,setpts=PTS-STARTPTS[s3];
    [d]trim=44.28:46.90,setpts=PTS-STARTPTS[s4];
    [e]trim=47.85:49.10,setpts=PTS-STARTPTS[s5];
    [s1][s2][s3][s4][s5]concat=n=5:v=1:a=0,crop=1080:1080:0:0,fps=30,format=yuv420p"
  for size in 720 480; do
    $FF -i "$TRAILER" -filter_complex "$GRAPH,scale=$size:$size:flags=lanczos[v]" -map "[v]" -an \
      -c:v libvpx-vp9 -b:v 0 -crf $([[ $size == 720 ]] && echo 36 || echo 38) -row-mt 1 -deadline good -cpu-used 1 -g 90 \
      "$OUT/video/hero-$size.webm"
    $FF -i "$TRAILER" -filter_complex "$GRAPH,scale=$size:$size:flags=lanczos[v]" -map "[v]" -an \
      -c:v libx264 -preset slow -crf $([[ $size == 720 ]] && echo 27 || echo 28) -profile:v high -pix_fmt yuv420p -movflags +faststart \
      "$OUT/video/hero-$size.mp4"
  done
  # Poster = the loop's first frame (0.45 s, just past the trailer's fade from black).
  $FF -ss 0.45 -i "$TRAILER" -vf "crop=1080:1080:0:0,scale=720:720:flags=lanczos" -frames:v 1 -c:v libwebp -quality 72 -compression_level 6 "$OUT/video/hero-poster.webp"
  $FF -ss 0.45 -i "$TRAILER" -vf "crop=1080:1080:0:0,scale=720:720:flags=lanczos" -frames:v 1 -q:v 5 "$OUT/video/hero-poster.jpg"
fi

if [[ $WHAT == all || $WHAT == trailer ]]; then
  echo "== trailer (click to play, with sound; must stay under Pages' 25 MiB per-file limit)"
  $FF -i "$TRAILER" -c:v libx264 -preset slow -crf 24 -profile:v high -pix_fmt yuv420p -movflags +faststart \
    -c:a aac -b:a 128k "$OUT/video/trailer.mp4"
  # Poster: the logo crest over the field at 12.5 s, full 4:5 frame.
  $FF -ss 12.5 -i "$TRAILER" -vf "scale=720:900:flags=lanczos" -frames:v 1 -c:v libwebp -quality 78 "$OUT/video/trailer-poster.webp"
  $FF -ss 12.5 -i "$TRAILER" -vf "scale=720:900:flags=lanczos" -frames:v 1 -q:v 4 "$OUT/video/trailer-poster.jpg"
fi

if [[ $WHAT == all || $WHAT == trailer2 ]]; then
  echo "== trailer 2 (vertical 9:16, click to play, with sound; two-pass to ~22 MB, under the 25 MiB limit)"
  # Lots of motion and film grain: a CRF encode lands near 40 MB, so aim for a size instead.
  # 1250k video + 128k audio over 2:08 = about 22 MB.
  PASSDIR="$(mktemp -d)"
  PASSLOG="$PASSDIR/trailer2"
  $FF -i "$TRAILER2" -vf "scale=720:1280:flags=lanczos" -c:v libx264 -preset slow -b:v 1250k -maxrate 2500k -bufsize 5000k \
    -profile:v high -pix_fmt yuv420p -pass 1 -passlogfile "$PASSLOG" -an -f mp4 /dev/null
  $FF -i "$TRAILER2" -vf "scale=720:1280:flags=lanczos" -c:v libx264 -preset slow -b:v 1250k -maxrate 2500k -bufsize 5000k \
    -profile:v high -pix_fmt yuv420p -pass 2 -passlogfile "$PASSLOG" -movflags +faststart -c:a aac -b:a 128k "$OUT/video/trailer-2.mp4"
  rm -rf -- "$PASSDIR"
  # Poster: the end card at 2:05.5 (the crest, FEBRUARY 2027 and the tagline).
  $FF -ss 125.5 -i "$TRAILER2" -vf "scale=720:1280:flags=lanczos" -frames:v 1 -c:v libwebp -quality 78 "$OUT/video/trailer-2-poster.webp"
  $FF -ss 125.5 -i "$TRAILER2" -vf "scale=720:1280:flags=lanczos" -frames:v 1 -q:v 4 "$OUT/video/trailer-2-poster.jpg"
fi

if [[ $WHAT == all || $WHAT == stills ]]; then
  echo "== gallery stills (square gameplay crop, 1080 + 540)"
  while read -r t name; do
    [[ -z $t ]] && continue
    $FF -ss "$t" -i "$TRAILER" -vf "crop=1080:1080:0:0" -frames:v 1 -c:v libwebp -quality 82 -compression_level 6 "$OUT/gallery/$name-1080.webp"
    $FF -ss "$t" -i "$TRAILER" -vf "crop=1080:1080:0:0,scale=540:540:flags=lanczos" -frames:v 1 -c:v libwebp -quality 76 -compression_level 6 "$OUT/gallery/$name-540.webp"
  done <<'EOF'
0.8  under-the-lights
14.8 fences-optional
17.5 square-it-up
23.0 cheers
60.5 benches-clear
38.5 arc-check
35.5 hall-of-fame
48.5 champions
EOF
  # Full-quality JPG for composing the share image (tools/make-images.mjs)
  mkdir -p build-tmp
  $FF -ss 17.5 -i "$TRAILER" -vf "crop=1080:1080:0:0" -frames:v 1 -q:v 2 build-tmp/og-still.jpg
  $FF -ss 0.8 -i "$TRAILER" -vf "crop=1080:1080:0:0" -frames:v 1 -q:v 2 build-tmp/og-still-2.jpg
fi

if [[ $WHAT == all || $WHAT == audio ]]; then
  echo "== soundtrack teaser clips (30 s each, faded) and covers"
  # The game album's lyrics name neighborhoods and real bars in places (the title track's first
  # chorus and roll call, the lines before the "Sign Up at 1 A.M." chorus). The site never does,
  # so these windows steer around them: check the words before moving a start time.
  while read -r start src name title album; do
    [[ -z $start ]] && continue
    $FF -ss "$start" -t 30 -i "$MUSIC/$src" -af "afade=t=in:st=0:d=1.5,afade=t=out:st=27:d=3" \
      -c:a libmp3lame -b:a 128k -ar 44100 -map_metadata -1 \
      -metadata title="${title//_/ }" -metadata artist="The Duck Boys" -metadata album="${album//_/ }" \
      "$OUT/audio/$name.mp3"
  done <<'EOF'
95 homecomin9/02-swing-hard.ogg                 swing-hard            Swing_Hard             Homecomin9
90 patchwork-peacocks/04-lets-play-ball.ogg     lets-play-ball        Let's_Play_Ball        Patchwork_Peacocks
50 duck-boys-anthems/03-rise-under-neon-skies.ogg rise-under-neon-skies Rise_Under_Neon_Skies Duck_Boys_Anthems
72.8 beer-league-legends/02-beer-league-legends.ogg beer-league-legends Beer_League_Legends Beer_League_Legends_(Original_Game_Soundtrack)
65 beer-league-legends/03-sign-up-at-1-am.ogg   sign-up-at-1-am       Sign_Up_at_1_A.M.      Beer_League_Legends_(Original_Game_Soundtrack)
75.5 beer-league-legends/20-no-gloves.ogg       no-gloves             No_Gloves              Beer_League_Legends_(Original_Game_Soundtrack)
EOF
  for c in homecomin9 patchwork-peacocks duck-boys-anthems; do
    webp "$MUSIC/covers/$c.jpg" "$OUT/covers/$c.webp" "scale=256:256:flags=lanczos" 80
  done
  # the game's own album leads the section, so its cover is the full 512
  webp "$MUSIC/covers/beer-league-legends.jpg" "$OUT/covers/beer-league-legends.webp" "scale=512:512:flags=lanczos" 82
fi

echo "== sizes"
find "$OUT" -type f -exec ls -l {} + | awk '{printf "%9.1f KB  %s\n", $5/1024, $NF}' | sort -k3
