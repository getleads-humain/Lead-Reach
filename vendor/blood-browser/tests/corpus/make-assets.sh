#!/usr/bin/env bash
# How tests/corpus/assets was made. The results are committed, because encoders differ between versions.
set -euo pipefail
cd "$(dirname "$0")/assets"
ff() { ffmpeg -loglevel error -y "$@"; }
ff -f lavfi -i "gradients=s=480x320:c0=0x204080:c1=0xf0a040:c2=0x60c090:nb_colors=3:seed=7:d=1:speed=0.00001" -vf "drawbox=60:160:120:160:0x334455:fill,drawbox=230:110:90:210:0x885533:fill,drawbox=360:200:80:120:0x557744:fill" -frames:v 1 p1.png
ff -f lavfi -i "mandelbrot=s=400x400:start_scale=1.2:rate=1" -frames:v 1 p2.png
ff -f lavfi -i "testsrc2=s=320x480:rate=1" -frames:v 1 p3.png
for i in 1 2 3; do ff -i p$i.png -q:v 5 photo$i.jpg; done
ff -i p1.png -quality 70 photo1.webp; ff -i p3.png -lossless 1 lossless.webp
ff -i p1.png -frames:v 1 -c:v libaom-av1 -still-picture 1 -crf 34 -cpu-used 6 photo1.avif
ff -f lavfi -i "testsrc=s=48x36:rate=1" -frames:v 1 tile.png
ff -f lavfi -i "color=0xcc3366:s=120x90,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*X/W'" -frames:v 1 alpha.png
ff -i alpha.png -quality 80 alpha.webp
ff -i p1.png -vf scale=160:-1 -pix_fmt gray gray.png; ff -i p3.png -vf "scale=120:-1,palettegen=max_colors=16" pal.png
ff -i p3.png -i pal.png -lavfi "scale=120:-1[x];[x][1:v]paletteuse" -pix_fmt pal8 palette.png
ff -i p1.png -vf scale=160:-1 -pix_fmt rgb48be rgb16.png
ff -i p1.png -vf scale=160:-1 -pix_fmt gray gray.jpg
ff -f lavfi -i "testsrc=s=80x60:rate=5:d=1" anim.gif; ff -i tile.png still.gif
ff -f lavfi -i "testsrc=s=80x60:rate=5:d=1" -plays 0 -f apng anim.png
ff -i p1.png -vf scale=80:-1 pic.bmp; ff -i tile.png -vf scale=32:32 icon.ico
ff -f lavfi -i "color=0x0066cc:s=10x10" -frames:v 1 bullet.png
rm -f p1.png p2.png p3.png pal.png
node ../make-assets.mjs
"${PYTHON:-python3}" ../make-assets.py   # needs pillow, fonttools, brotli
