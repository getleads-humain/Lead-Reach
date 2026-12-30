#!/usr/bin/env bash
# Prepares a machine for the lab: the fonts every rendering shares, and nothing else. Safe to rerun.
# Chrome and blood-browser both find them because they're ordinary system fonts.
set -euo pipefail
DEST=/usr/local/share/fonts/bb-lab
if [ -e "$DEST/OK2" ]; then exit 0; fi
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cd "$work"
apt-get download -q fonts-noto-core=20201225-2 fonts-noto-cjk=1:20230817+repack1-3 fonts-noto-color-emoji >/dev/null
for d in *.deb; do dpkg -x "$d" x; done
sudo mkdir -p "$DEST"
f=x/usr/share/fonts/truetype/noto
for name in NotoSansArabic NotoNaskhArabic NotoSansHebrew NotoSansDevanagari NotoSansBengali NotoSansTamil NotoSansTelugu \
  NotoSansGujarati NotoSansGurmukhi NotoSansKannada NotoSansMalayalam NotoSansThai NotoSansLao NotoSansKhmer NotoSansMyanmar \
  NotoSansSinhala NotoSansTibetan NotoSerifTibetan NotoSansArmenian NotoSansGeorgian NotoSansEthiopic NotoSans NotoSerif \
  NotoSansSymbols NotoSansSymbols2 NotoSansMath NotoMusic; do
  for style in Regular Bold; do
    if [ -e "$f/$name-$style.ttf" ]; then sudo cp "$f/$name-$style.ttf" "$DEST/"; fi
  done
done
for s in Italic BoldItalic; do sudo cp "$f/NotoSans-$s.ttf" "$f/NotoSerif-$s.ttf" "$DEST/"; done
sudo cp $f/NotoColorEmoji.ttf "$DEST/"
sudo cp x/usr/share/fonts/opentype/noto/NotoSansCJK-{Regular,Bold}.ttc x/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc "$DEST/"
sudo chmod -R a+rX "$DEST"
fc-cache -f
sudo touch "$DEST/OK2"
echo "lab fonts: $(ls $DEST | wc -l) files in $DEST"
