// Finds the pills in a photo, measures colour, size and shape of each, and compares one old pill with the new ones. Input everywhere: {w, h, data: RGBA bytes}.

export function shrink(img, side = 900) {
  const k = Math.max(1, Math.max(img.w, img.h) / side); if (k === 1) return { ...img, k }; const w = Math.round(img.w / k), h = Math.round(img.h / k), out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) { const y0 = Math.floor(y * img.h / h), y1 = Math.max(y0 + 1, Math.floor((y + 1) * img.h / h)); for (let x = 0; x < w; x++) { const x0 = Math.floor(x * img.w / w), x1 = Math.max(x0 + 1, Math.floor((x + 1) * img.w / w)); let r = 0, g = 0, b = 0, n = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const p = (j * img.w + i) * 4; r += img.data[p]; g += img.data[p + 1]; b += img.data[p + 2]; n++; } const q = (y * w + x) * 4; out[q] = r / n; out[q + 1] = g / n; out[q + 2] = b / n; out[q + 3] = 255; } }
  return { w, h, data: out, k };
}
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }), F = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
/** Lab colours after a small median-like blur; three planes. */
function lab(img) {
  const { w, h, data } = img, n = w * h, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = LIN[data[i * 4]], g = LIN[data[i * 4 + 1]], b = LIN[data[i * 4 + 2]], x = F((.4124 * r + .3576 * g + .1805 * b) / .95047), y = F(.2126 * r + .7152 * g + .0722 * b), z = F((.0193 * r + .1192 * g + .9505 * b) / 1.08883); L[i] = 116 * y - 16; A[i] = 500 * (x - y); B[i] = 200 * (y - z); }
  return [L, A, B].map(P => blur(P, w, h));
}
function blur(P, w, h) { const T = new Float32Array(P.length), O = new Float32Array(P.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; T[i] = (P[x ? i - 1 : i] + 2 * P[i] + P[x < w - 1 ? i + 1 : i]) / 4; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; O[i] = (T[y ? i - w : i] + 2 * T[i] + T[y < h - 1 ? i + w : i]) / 4; } return O; }
const median = a => { const s = Float32Array.from(a).sort(); return s.length ? s[s.length >> 1] : 0; };
function solve(M, v) { const n = v.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]]; [v[i], v[p]] = [v[p], v[i]]; const d = M[i][i] || 1e-9; for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / d; for (let c = i; c < n; c++) M[r][c] -= f * M[i][c]; v[r] -= f * v[i]; } } return v.map((x, i) => x / (M[i][i] || 1e-9)); }

/** The surface under the tablet: a smooth change of colour, fitted to the edge of the photo and then to everything that agrees with it. */
function surface(P, w, h) {
  const at = (x, y) => { const u = x / w - .5, v = y / h - .5; return [1, u, v, u * u, u * v, v * v]; }, pts = []; const m = Math.max(4, Math.round(Math.min(w, h) * .06)), step = Math.max(1, Math.round(Math.sqrt(w * h / 9000)));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) pts.push([x, y, x < m || y < m || x >= w - m || y >= h - m]);
  const dist = (c, [x, y]) => { const f = at(x, y), i = y * w + x; let s = 0; for (let k = 0; k < 3; k++) { let e = P[k][i]; for (let j = 0; j < 6; j++) e -= c[k][j] * f[j]; s += e * e * (k ? 1.7 : .4); } return Math.sqrt(s); };
  let use = pts.filter(p => p[2]), c, noise = 1;
  for (let round = 0; round < 6; round++) {
    const M = Array.from({ length: 6 }, () => new Float64Array(6)), V = [0, 1, 2].map(() => new Float64Array(6)); for (const [x, y] of use) { const f = at(x, y), i = y * w + x; for (let a = 0; a < 6; a++) { for (let b = 0; b < 6; b++) M[a][b] += f[a] * f[b]; for (let k = 0; k < 3; k++) V[k][a] += f[a] * P[k][i]; } } for (let a = 0; a < 6; a++) M[a][a] += use.length * 1e-4;
    c = V.map(v => solve(M.map(r => [...r]), [...v])); const ds = use.map(p => dist(c, p)); noise = Math.max(.7, median(ds)); const pool = round < 2 ? pts.filter(p => p[2]) : pts; const next = pool.filter(p => dist(c, p) < noise * 3); if (next.length > 60) use = next;
  }
  const D = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) D[y * w + x] = dist(c, [x, y]); return { D, noise, light: (x, y) => { const f = at(x, y); return c[0].reduce((s, v, j) => s + v * f[j], 0); } };
}
function otsu(D, top) { const H = new Float64Array(256); for (const d of D) H[Math.min(255, Math.floor(d / top * 255))]++; let s = 0, n = 0, S = 0, N = D.length, best = 0, at = 0; for (let i = 0; i < 256; i++) S += i * H[i]; for (let i = 0; i < 256; i++) { n += H[i]; s += i * H[i]; if (!n || n === N) continue; const v = (s / n - (S - s) / (N - n)) ** 2 * n * (N - n); if (v > best) { best = v; at = i; } } return (at + 1) / 255 * top; }
function parts(M, w, h, x0 = 0, y0 = 0, x1 = w, y1 = h) {
  const seen = new Uint8Array(w * h), out = [], q = new Int32Array(w * h);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const s = y * w + x; if (!M[s] || seen[s]) continue; let a = 0, b = 0; q[b++] = s; seen[s] = 1; let l = x, r = x, t = y, u = y; while (a < b) { const i = q[a++], X = i % w, Y = (i - X) / w; if (X < l) l = X; if (X > r) r = X; if (Y < t) t = Y; if (Y > u) u = Y; if (X > x0 && M[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; q[b++] = i - 1; } if (X < x1 - 1 && M[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; q[b++] = i + 1; } if (Y > y0 && M[i - w] && !seen[i - w]) { seen[i - w] = 1; q[b++] = i - w; } if (Y < y1 - 1 && M[i + w] && !seen[i + w]) { seen[i + w] = 1; q[b++] = i + w; } } out.push({ px: q.slice(0, b), l, r, t, b: u }); }
  return out;
}
/** Outline as the outermost pixels per row, good for convex pieces; returns convex hull corners. */
function hull(p, w) {
  const L = new Map(), R = new Map(); for (const i of p.px) { const x = i % w, y = (i - x) / w; if (!(L.get(y) <= x)) L.set(y, x); if (!(R.get(y) >= x)) R.set(y, x); } const pts = []; for (const [y, x] of L) pts.push([x, y], [x, y + 1]); for (const [y, x] of R) pts.push([x + 1, y], [x + 1, y + 1]); pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = s => { const o = []; for (const c of s) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (c[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (c[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(c); } o.pop(); return o; }; return [...half(pts), ...half([...pts].reverse())];
}
const areaOf = q => Math.abs(q.reduce((s, [x, y], i) => { const [a, b] = q[(i + 1) % q.length]; return s + x * b - a * y; }, 0)) / 2;

/** Puts the edge of one piece half-way between its own colour and the surface right next to it, so blur and shadow count the same for every piece. */
function refine(p, all, P, w, h) {
  const g = Math.max(5, Math.round(Math.sqrt(p.px.length) * .22)), x0 = Math.max(0, p.l - g), x1 = Math.min(w, p.r + g + 1), y0 = Math.max(0, p.t - g), y1 = Math.min(h, p.b + g + 1), near = new Uint8Array(w * h), mine = new Uint8Array(w * h); for (const i of p.px) mine[i] = 1; for (const q of all) for (const i of q.px) near[i] = 1;
  const inside = [], ring = [], e = Math.max(2, Math.round(Math.sqrt(p.px.length) * .06)); for (const i of p.px) { const x = i % w, y = (i - x) / w; if (x - e >= 0 && x + e < w && y - e >= 0 && y + e < h && mine[i - e] && mine[i + e] && mine[i - e * w] && mine[i + e * w]) inside.push(i); }
  const s2 = Math.max(2, Math.round(g * .35)), clear = (x, y) => { for (const [a, b] of [[s2, 0], [-s2, 0], [0, s2], [0, -s2]]) { const X = x + a, Y = y + b; if (X >= 0 && X < w && Y >= 0 && Y < h && near[Y * w + X]) return false; } return true; }; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (!near[y * w + x] && clear(x, y)) ring.push(y * w + x);
  if (inside.length < 20 || ring.length < 20) return p; const c1 = P.map(C => median(inside.map(i => C[i]))), c0 = P.map(C => median(ring.map(i => C[i]))), W = [.6, 1.3, 1.3], d = c1.map((c, k) => (c - c0[k]) * W[k] ** 2), len = c1.reduce((s, c, k) => s + (c - c0[k]) * d[k], 0); if (len < 16) return { ...p, weak: true };
  // The colour of the piece is taken near each point, because a tablet can have two colours or strong light on one side.
  const bw = x1 - x0, bh = y1 - y0, near1 = local(inside, P, w, x0, y0, bw, bh, g), M = new Uint8Array(w * h);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * w + x, b = (y - y0) * bw + x - x0, n = near1[3][b]; if (!n) continue; let s = 0, l = 0; for (let k = 0; k < 3; k++) { const e = (near1[k][b] / n - c0[k]) * W[k] ** 2; s += (P[k][i] - c0[k]) * e; l += (near1[k][b] / n - c0[k]) * e; } if (l < Math.max(16, len * .08)) { s = 0; for (let k = 0; k < 3; k++) s += (P[k][i] - c0[k]) * d[k]; l = len; } if (s > l * .5) M[i] = 1; } for (const i of inside) M[i] = 1;
  let best = null, over = 0; for (const c of parts(M, w, h, x0, y0, x1, y1)) { let n = 0; for (const i of c.px) n += mine[i]; if (n > over) { over = n; best = c; } } if (!best || best.px.length < p.px.length * .5 || best.px.length > p.px.length * 1.6) return p;
  return { ...open(best, w, h), contrast: Math.sqrt(len), color: c1 };
}
/** Sums of the three colours, and the count, of the given pixels in a square of side 2g+1 around every point of the box. */
function local(px, P, w, x0, y0, bw, bh, g) {
  const R = [0, 1, 2, 3].map(() => new Float64Array((bw + 1) * (bh + 1))), S = bw + 1; for (const i of px) { const x = i % w, y = (i - x) / w, b = (y - y0 + 1) * S + x - x0 + 1; for (let k = 0; k < 3; k++) R[k][b] = P[k][i]; R[3][b] = 1; }
  return R.map(A => { for (let y = 1; y <= bh; y++) for (let x = 1; x <= bw; x++) A[y * S + x] += A[y * S + x - 1] + A[(y - 1) * S + x] - A[(y - 1) * S + x - 1]; const O = new Float64Array(bw * bh); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const a = Math.max(0, x - g), b = Math.min(bw, x + g + 1), c = Math.max(0, y - g), e = Math.min(bh, y + g + 1); O[y * bw + x] = A[e * S + b] - A[c * S + b] - A[e * S + a] + A[c * S + a]; } return O; });
}
/** Cuts off what hangs on by a thin neck: a reflection, a thread, a crumb. */
function open(p, w, h) {
  const R = Math.max(1, Math.round(Math.sqrt(p.px.length) * .09)), W = p.r - p.l + 1 + 2 * R, H = p.b - p.t + 1 + 2 * R, M = new Uint8Array(W * H); for (const i of p.px) { const x = i % w; M[((i - x) / w - p.t + R) * W + x - p.l + R] = 1; }
  const near = v => { const d = new Float32Array(W * H).fill(1e6); for (let i = 0; i < d.length; i++) if (M[i] === v) d[i] = 0; const go = (i, j, c) => { if (d[j] + c < d[i]) d[i] = d[j] + c; }; for (let y = 1; y < H; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; go(i, i - 1, 1); go(i, i - W, 1); go(i, i - W - 1, 1.414); go(i, i - W + 1, 1.414); } for (let y = H - 2; y >= 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; go(i, i + 1, 1); go(i, i + W, 1); go(i, i + W + 1, 1.414); go(i, i + W - 1, 1.414); } return d; };
  const deep = near(0), C = new Uint8Array(W * H); for (let i = 0; i < C.length; i++) C[i] = deep[i] > R ? 1 : 0; const cs = parts(C, W, H); if (!cs.length) return p; cs.sort((a, b) => b.px.length - a.px.length); const keep = new Uint8Array(W * H); for (const i of cs[0].px) keep[i] = 1; const old = M.slice(); M.set(keep); const back = near(1), px = []; let l = 1e9, rr = 0, t = 1e9, b = 0;
  for (let i = 0; i < old.length; i++) if (old[i] && back[i] <= R * 1.25) { const x = i % W + p.l - R, y = Math.floor(i / W) + p.t - R; px.push(y * w + x); l = Math.min(l, x); rr = Math.max(rr, x); t = Math.min(t, y); b = Math.max(b, y); } return { px: Int32Array.from(px), l, r: rr, t, b };
}
function fill(p, w) { // glare or a printed mark inside does not make the piece smaller
  const W = p.r - p.l + 3, H = p.b - p.t + 3, M = new Uint8Array(W * H); for (const i of p.px) { const x = i % w; M[(((i - x) / w) - p.t + 1) * W + x - p.l + 1] = 1; } const q = [0]; M[0] = 2; while (q.length) { const i = q.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !M[j]) { M[j] = 2; q.push(j); } } const px = []; for (let i = 0; i < W * H; i++) if (M[i] !== 2) { const x = i % W; px.push((((i - x) / W) + p.t - 1) * w + x + p.l - 1); } return { ...p, px: Int32Array.from(px) };
}

const PLAIN = .93;   // share of the background that must look like one even surface
/**
 * Photo -> { pieces: [{area, look, box, hull, x, y}], problem, plain }.
 * taps: optional [[x, y], ...] in photo pixels: use exactly the pieces under these points.
 */
export function measure(photo, { taps } = {}) {
  const img = shrink(photo), { w, h, k } = img, P = lab(img), { D, noise, light } = surface(P, w, h); let top = 0; for (const d of D) if (d > top) top = d; if (top < 6) return { pieces: [], problem: "contrast", plain: true };
  const lim = Math.max(otsu(D, Math.min(top, 90)), noise * 3.5, 5), M = new Uint8Array(w * h); for (let i = 0; i < M.length; i++) M[i] = D[i] > lim ? 1 : 0;
  let cs = parts(M, w, h).filter(p => p.px.length > w * h * .0015).map(p => fill(p, w)), found;
  const shape = p => { const q = hull(p, w), a = areaOf(q); return { ...p, hull: q, solid: p.px.length / a }; };
  if (taps?.length) {
    found = []; for (const [tx, ty] of taps) { const x = Math.min(w - 1, Math.max(0, Math.round(tx / k))), y = Math.min(h - 1, Math.max(0, Math.round(ty / k))), s = seeded(x, y, P, D, w, h, cs); if (s && !found.some(f => overlap(f, s) > .3)) found.push(s); } cs = [...cs.filter(c => !found.some(f => overlap(f, c) > .1)), ...found];
  } else {
    found = cs.filter(p => p.l > 1 && p.t > 1 && p.r < w - 2 && p.b < h - 2).map(shape).filter(p => p.solid > .8); const big = Math.max(0, ...found.map(p => p.px.length)); found = found.filter(p => p.px.length > big * .12);
  }
  const cut = p => p.l < 2 || p.t < 2 || p.r > w - 3 || p.b > h - 3; found = found.map(p => shape(fill(refine(p, cs, P, w, h), w))); if (!taps?.length) found = found.filter(p => !cut(p)); const pill = new Uint8Array(w * h); for (const p of [...found, ...cs]) if (found.includes(p) || found.some(f => overlap(f, p) > .3)) for (const i of p.px) pill[i] = 1; let rest = 0, flat = 0; for (let i = 0; i < pill.length; i++) if (!pill[i]) { rest++; if (D[i] < 10) flat++; } const plain = flat / Math.max(1, rest) > PLAIN, n = found.length, sum = found.reduce((s, p) => s + p.px.length, 0), pieces = found.map(p => { let x = 0, y = 0; for (const i of p.px) { x += i % w; y += (i / w) | 0; } return { area: p.px.length * k * k, solid: p.solid, contrast: p.contrast ?? 0, look: relight(look(p, P, w, h), plain, light(w / 2, h / 2), light(x / p.px.length, y / p.px.length)), box: rect(p.hull.map(([a, b]) => [a * k, b * k])), x: (x / p.px.length + .5) * k, y: (y / p.px.length + .5) * k, hull: p.hull.map(([a, b]) => [a * k, b * k]) }; }).sort((a, b) => a.x - b.x);
  let problem = null; if (n === 0) problem = cs.length ? "edge" : "contrast"; else if (n === 1) problem = !taps?.length && cs.some(p => cut(p) && p.px.length > found[0].px.length * .3) ? "edge" : "one"; else if (n > 9) problem = "many"; else if (sum < w * h * .012) problem = "small"; else if (pieces.some(p => p.contrast < 7)) problem = "contrast"; else if (pieces.some(p => p.solid < .88)) problem = "shape"; return { pieces, problem, plain, flat: flat / Math.max(1, rest) };
}
function overlap(a, b) { const s = new Set(a.px); let n = 0; for (const i of b.px) if (s.has(i)) n++; return n / Math.min(a.px.length, b.px.length); }
/** The pill under one point: tries looser and looser colour limits and keeps the outline with the sharpest edge all around. */
function seeded(x, y, P, D, w, h, cs) {
  const r = Math.max(2, Math.round(Math.min(w, h) * .006)), near = []; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) near.push(Y * w + X); }
  const c = P.map(C => median(near.map(i => C[i]))), E = new Float32Array(w * h), max = w * h * .25, min = w * h * .001, seen = new Uint8Array(w * h), q = new Int32Array(w * h); for (let i = 0; i < E.length; i++) E[i] = Math.sqrt(.4 * (P[0][i] - c[0]) ** 2 + 1.7 * ((P[1][i] - c[1]) ** 2 + (P[2][i] - c[2]) ** 2));
  const grow = ok => { seen.fill(0); let a = 0, b = 0, l = x, u = x, t = y, d = y; for (const i of near) if (ok(i)) { seen[i] = 1; q[b++] = i; } while (a < b) { if (b > max) return null; const i = q[a++], X = i % w, Y = (i - X) / w; if (X < l) l = X; if (X > u) u = X; if (Y < t) t = Y; if (Y > d) d = Y; for (const n of [X ? i - 1 : -1, X < w - 1 ? i + 1 : -1, i - w, i + w]) if (n >= 0 && n < E.length && !seen[n] && ok(n)) { seen[n] = 1; q[b++] = n; } } return b > min ? { px: q.slice(0, b), l, r: u, t, b: d } : null; };
  let best = null, top = 6, last = 0; const tryOne = p => { if (!p) return; p = fill(p, w); if (p.px.length > max) return; const o = open(p, w, h), v = hull(o, w); if (o.px.length / areaOf(v) < .86) return; const g = edge(v, P, w, h); if (g > top) { top = g; best = o; } };
  for (const k of [4, 6, 8, 11, 14, 18, 23, 29, 36, 45]) { const p = grow(i => E[i] < k); if (!p) { if (last) break; continue; } if (p.px.length === last) continue; last = p.px.length; tryOne(p); } tryOne(grow(i => E[i] < D[i])); const at = y * w + x; tryOne(cs.find(p => x >= p.l && x <= p.r && y >= p.t && y <= p.b && p.px.includes(at))); return best;
}
/** How much the colour jumps across an outline; a low quarter value, so that a leak on one side counts. */
function edge(q, P, w, h) {
  const v = [], n = q.length, g = Math.max(2, Math.sqrt(areaOf(q)) * .05); for (let i = 0; i < n; i++) { const [a, b] = q[i], [c, d] = q[(i + 1) % n], l = Math.hypot(c - a, d - b), nx = (d - b) / l, ny = (a - c) / l; for (let t = 1; t < l; t += 2) { const X = a + (c - a) * t / l, Y = b + (d - b) * t / l, at = s => { const x = Math.floor(X + nx * s), y = Math.floor(Y + ny * s); return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x; }, o = at(g), m = at(-g); v.push(o < 0 || m < 0 ? 0 : Math.sqrt(.4 * (P[0][o] - P[0][m]) ** 2 + 1.7 * ((P[1][o] - P[1][m]) ** 2 + (P[2][o] - P[2][m]) ** 2))); } }
  v.sort((a, b) => a - b); return v[v.length >> 2] ?? 0;
}

/** Smallest rectangle around a hull: length, width, middle and angle. */
export function rect(q) {
  let best = null; q.forEach(([x, y], i) => { const [a, b] = q[(i + 1) % q.length], l = Math.hypot(a - x, b - y); if (l < 1e-6) return; const c = (a - x) / l, s = (b - y) / l; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [m, n] of q) { const u = m * c + n * s, v = n * c - m * s; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; } const A = u1 - u0, B = v1 - v0; if (!best || A * B < best.A * best.B) best = { A, B, c, s, u: (u0 + u1) / 2, v: (v0 + v1) / 2 }; });
  const { A, B, c, s, u, v } = best; return { long: Math.max(A, B), wide: Math.min(A, B), x: u * c - v * s, y: u * s + v * c, turn: Math.atan2(s, c) + (A < B ? Math.PI / 2 : 0) };
}
/** Typical colour of the whole pill, and of its two ends, away from the rim. */
function look(p, P, w, h) {
  const e = Math.max(1, Math.round(Math.sqrt(p.px.length) * .1)), M = new Uint8Array(w * h); for (const i of p.px) M[i] = 1; const inner = p.px.filter(i => { const x = i % w, y = (i - x) / w; return x >= e && x < w - e && y >= e && y < h - e && M[i - e] && M[i + e] && M[i - e * w] && M[i + e * w]; }), use = inner.length > 60 ? inner : p.px, b = rect(p.hull), c = Math.cos(b.turn), s = Math.sin(b.turn), mid = P.map(C => median(Array.from(use, i => C[i]))), end = [[], []];
  for (const i of use) { const x = i % w - b.x, y = Math.floor(i / w) - b.y, u = (x * c + y * s) / b.long; if (Math.abs(u) > .1) end[u > 0 ? 1 : 0].push(i); } return { mid, ends: end.map(E => P.map(C => median(E.map(i => C[i])))) };
}
/** Takes out a lamp on one side: colours as they would be in the light at the middle of the photo, judged by the paper. */
function relight(l, plain, middle, here) { const f = plain && here > 8 && middle > 8 ? Math.min(1.35, Math.max(.75, (middle + 16) / (here + 16))) : 1, g = ([L, a, b]) => [(L + 16) * f - 16, a * f, b * f]; return { mid: g(l.mid), ends: l.ends.map(g) }; }
/** Differences between two pills: brightness, colour, size and length in proportion to width (both as a ratio), and how two-coloured they are. */
export function differ(a, b) {
  const m = a.look.mid, n = b.look.mid, two = p => { const [e, f] = p.look.ends; return Math.sqrt(.4 * (e[0] - f[0]) ** 2 + (e[1] - f[1]) ** 2 + (e[2] - f[2]) ** 2); };
  return { light: n[0] - m[0], color: Math.hypot(n[1] - m[1], n[2] - m[2]), size: Math.log(b.area / a.area) / 2, shape: Math.log(b.box.long / b.box.wide) - Math.log(a.box.long / a.box.wide), two: two(b) - two(a) };
}
const mid = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
export const LIMIT = { light: 7, color: 4, size: .06, shape: .12, two: 5 };
/** One old pill against the new ones: typical difference for each property, as a part of its limit; above 1 means different. */
export function compare(old, news, plain = true) {
  const lim = plain ? LIMIT : { ...LIMIT, size: .18, shape: .45 };                    // in a box or a hand the pills are often seen at an angle
  const D = news.map(n => differ(old, n)), by = Object.fromEntries(Object.keys(LIMIT).map(k => [k, mid(D.map(d => d[k]))])), part = Object.fromEntries(Object.keys(LIMIT).map(k => [k, Math.abs(by[k]) / lim[k]])), most = Object.keys(part).reduce((a, b) => part[b] > part[a] ? b : a);
  const spread = Math.max(0, ...news.flatMap((a, i) => news.slice(i + 1).map(b => { const d = differ(a, b); return Math.max(...Object.keys(LIMIT).map(k => Math.abs(d[k]) / lim[k])); }))); return { by, part, most, score: part[most], verdict: part[most] > 1 ? "different" : part[most] > .7 ? "unsure" : "same", mixed: spread > 1.6 };
}
