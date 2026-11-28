#!/bin/sh
# Render the PNG app icons from the SVG sources (needs rsvg-convert, e.g.
# `sudo apt install librsvg2-bin`). The PNGs are committed, so this only has
# to run after the SVGs change.
set -eu
cd "$(dirname "$0")/../src/icons"
rsvg-convert -w 192 -h 192 icon.svg -o icon-192.png
rsvg-convert -w 512 -h 512 icon.svg -o icon-512.png
rsvg-convert -w 180 -h 180 maskable.svg -o apple-touch-icon.png
rsvg-convert -w 512 -h 512 maskable.svg -o maskable-512.png
echo "Icons written to src/icons/"
