#!/usr/bin/env bash
# Fills the web folder that goes inside the phone app.
#
#   bash scripts/assemble-site.sh [outdir]        (outdir defaults to www)
#
# The app carries the first-person game only: index.html, game/, assets/, vendor/,
# icons/ and manifest.webmanifest. It never carries classic.html, the aerial
# scripts or the service worker (the page skips the service worker inside the app).
# The public site is assembled by .github/workflows/pages.yml, not by this script.
set -euo pipefail

cd "$(dirname "$0")/.."

OUT="${1:-www}"
if ! [[ "$OUT" =~ ^[A-Za-z0-9._-]+$ ]] || [[ "$OUT" == .* ]]; then
  echo "assemble-site: the output folder must be one plain folder name inside the repo, got '$OUT'" >&2
  exit 2
fi
case "$OUT" in
  android|ios|game|assets|vendor|icons|scripts|node_modules)
    echo "assemble-site: refusing to overwrite '$OUT'" >&2
    exit 2
    ;;
esac

fail() { echo "assemble-site: $*" >&2; exit 1; }

# 1. What the game cannot run without.
for f in index.html game/main.js assets/cast.json vendor/three/three.module.min.js; do
  [ -f "$f" ] || fail "missing $f"
done

# 2. Copy.
rm -rf "$OUT"
mkdir -p "$OUT"
cp index.html "$OUT/"
cp -R game assets vendor "$OUT/"
for f in manifest.webmanifest CREDITS.md; do
  if [ -f "$f" ]; then cp "$f" "$OUT/"; else echo "assemble-site: note: no $f yet, left out"; fi
done
if [ -d icons ]; then cp -R icons "$OUT/"; else echo "assemble-site: note: no icons/ yet, left out"; fi

# 3. Every game file must parse as an ES module (the repo has no "type": "module",
#    so each one is checked as a temporary .mjs copy).
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
for f in "$OUT"/game/*.js; do
  m="$TMP/$(basename "$f" .js).mjs"
  cp "$f" "$m"
  node --check "$m" || fail "$f does not parse"
done

# 4. Every rider and every move named in cast.json must be in the folder.
node -e '
const fs = require("fs"), out = process.argv[1];
const cast = JSON.parse(fs.readFileSync(out + "/assets/cast.json", "utf8"));
for (const n of cast.people || []) fs.accessSync(`${out}/assets/people/${n}.glb`);
for (const n of cast.clips || []) fs.accessSync(`${out}/assets/anim/${n}.glb`);
if (fs.existsSync(out + "/manifest.webmanifest")) JSON.parse(fs.readFileSync(out + "/manifest.webmanifest", "utf8"));
' "$OUT" || fail "cast.json names a file that is not in $OUT/assets, or the manifest is not valid JSON"

# 5. The page must point at files that are really there.
grep -q 'src="game/main.js"' "$OUT/index.html" || fail "index.html does not load game/main.js"
for f in three.module.min.js GLTFLoader.js BufferGeometryUtils.js SkeletonUtils.js; do
  [ -f "$OUT/vendor/three/$f" ] || fail "missing vendor/three/$f"
done

# 6. Nothing from the earlier aerial game, and no service worker.
for f in classic.html scene.js ride.js blocks.js route.js story.js city.js avatar.js wire.js sw.js pulse.json; do
  [ ! -e "$OUT/$f" ] || fail "$f must not be in the app"
done

FILES="$(find "$OUT" -type f | wc -l | tr -d ' ')"
SIZE="$(du -sk "$OUT" | cut -f1)"
echo "assemble-site: $OUT ready, $FILES files, ${SIZE} KB"
