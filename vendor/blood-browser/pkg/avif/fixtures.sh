#!/usr/bin/env bash
# Optional differential inputs, generated locally. Run from checkout root.
set -eu
dest=${1:?give a new temporary output directory}
icc=${WIDE_ICC:-/usr/share/color/icc/colord/WideGamutRGB.icc}
test -r "$icc"
mkdir "$dest"
mkdir "$dest/raster" "$dest/av1"
a=tests/corpus/assets
cp "$a"/*.{bmp,gif,ico,jpg,png,webp} "$dest/raster/"
convert "$a/photo2.jpg" -crop 128x128+100+110 +repage -strip "PNG24:$dest/src.png"
convert "$dest/src.png" -colorspace CMYK "$dest/raster/cmyk.jpg"
for fmt in jpg png webp; do
    convert "$dest/src.png" -profile "$icc" "$dest/raster/wide.$fmt"
done
convert "$a/anim.gif" -coalesce -set delay 100 "$dest/raster/anim.webp"
convert "$a/alpha.png" -quality 60 "$dest/raster/lossy-alpha.webp"
convert "$a/alpha.png" -define icon:auto-resize=256,64,48,32,16 "$dest/raster/multi.ico"
convert "$dest/src.png" -resize 48x48 -define icon:auto-resize=48,32,16 "$dest/raster/multidib.ico"
for depth in 8 10 12; do
    for format in 400 420 422 444; do
        avifenc -d "$depth" -y "$format" -s 5 --tilecolslog2 1 --tilerowslog2 1 -q 58 \
            "$dest/src.png" "$dest/av1/d$depth-$format.avif" >/dev/null
    done
done
avifenc -s 5 -q 50 -a film-grain-test=3 "$dest/src.png" "$dest/av1/grain.avif" >/dev/null
avifenc -s 5 -q 50 -a enable-qm=1 "$dest/src.png" "$dest/av1/qm.avif" >/dev/null
ffmpeg -loglevel error -i "$dest/src.png" -pix_fmt yuv420p -f yuv4mpegpipe "$dest/input.y4m"
encode() {
    name=$1; shift
    aomenc --ivf --cpu-used=4 --passes=1 --end-usage=q --cq-level=35 --limit=1 "$@" \
        -o "$dest/av1/$name.ivf" "$dest/input.y4m"
}
encode segmentation --aq-mode=1 --deltaq-mode=0
encode superres --superres-mode=1 --superres-kf-denominator=12
encode screen --tune-content=screen
