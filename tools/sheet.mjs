// node tools/sheet.mjs out.jpg cols width file...   contact sheet via ffmpeg
import { execFileSync } from 'node:child_process';
const [out, cols, w, ...f] = process.argv.slice(2), c = +cols; const n = f.length;
const h = Math.round(w * 956 / 1470 / 2) * 2; const lay = f.map((_, i) => `${(i % c) * w}_${Math.floor(i / c) * h}`).join('|');
const fc = f.map((_, i) => `[${i}]scale=${w}:${h}[s${i}]`).join(';') + (n > 1 ? ';' + f.map((_, i) => `[s${i}]`).join('') + `xstack=inputs=${n}:layout=${lay}:fill=black[o]` : ';[s0]null[o]');
execFileSync('ffmpeg', ['-v', 'error', '-y', ...f.flatMap(x => ['-i', x]), '-filter_complex', fc, '-map', '[o]', '-frames:v', '1', '-q:v', '3', out]);
