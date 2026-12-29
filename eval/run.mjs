// stdin: JSON list of {file, w, h, taps?} with raw RGBA files -> pills found
import { readFileSync } from "node:fs"; import { measure } from "../site/core.js"; console.log(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(p => { const r = measure({ w: p.w, h: p.h, data: new Uint8ClampedArray(readFileSync(p.file)) }, { taps: p.taps }); r.pieces.forEach(x => delete x.hull); return r; })));
