#!/bin/zsh
# tools/look.sh out.jpg cols width t1,t2,...   shoot film times and tile them
cd "${0:a:h}/.."; node tools/shots.mjs $4 ${@:5}; f=(); for t in ${(s:,:)4}; do f+=(".shots/$(node -p "String(+'$t').padStart(5,'0')").jpg"); done; node tools/sheet.mjs $1 $2 $3 $f
