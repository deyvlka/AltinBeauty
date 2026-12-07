#!/usr/bin/env bash
set -euo pipefail
source="$1"
target="$2"
# Keep the existing approved AB monogram. Crop the original central square,
# without redrawing, sharpening, stretching, recoloring or enlarging it.
if command -v magick >/dev/null 2>&1; then
  im=(magick)
  identify=(magick identify)
elif command -v convert >/dev/null 2>&1; then
  im=(convert)
  identify=(identify)
else
  echo "ImageMagick unavailable" >&2
  exit 1
fi
test -s "$source"
read -r width height < <("${identify[@]}" -format '%w %h\n' "$source")
test "$width" = 1200
test "$height" = 630
"${im[@]}" "$source" -gravity center -crop 630x630+0+0 +repage -strip -define png:compression-level=9 "$target"
test "$("${identify[@]}" -format '%wx%h' "$target")" = 630x630
test "$(stat -c %s "$target")" -lt 600000
# Verify every decoded RGB pixel matches the exact crop of the original.
a=$("${im[@]}" "$source" -gravity center -crop 630x630+0+0 +repage -depth 8 RGB:- | sha256sum | cut -d' ' -f1)
b=$("${im[@]}" "$target" -depth 8 RGB:- | sha256sum | cut -d' ' -f1)
test "$a" = "$b"
echo "Original AB pixels preserved; square OG preview verified: $(stat -c %s "$target") bytes."
