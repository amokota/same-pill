"""One old pill and three new ones on plain paper, built from pictures of real pills; the new ones are changed by a known amount.
python eval/paper.py MEDISEG/32pills dev|test seed count [out.jpg]"""
import sys, pathlib, json, subprocess, collections, numpy as np, cv2; sys.path.insert(0, str(pathlib.Path(__file__).parent)); from photos import run
CHANGES = [("nothing", 0)] * 4 + [("size", .05), ("size", .08), ("size", .12), ("size", .2), ("length", .1), ("length", .15), ("length", .25), ("colour", 4), ("colour", 6), ("colour", 10), ("brightness", 10), ("brightness", 15)]
def pills(B, part, per=12):
    j = json.load(open(B + "/annotations.json")); im = {i["id"]: i["file_name"] for i in j["images"]}; by = collections.defaultdict(list); rng = np.random.default_rng(5); out = []
    for a in j["annotations"]:
        if min(a["bbox"][2:]) >= 60 and a["segmentation"] and a["category_id"]: by[a["category_id"]].append(a)
    for c in sorted(by)[0 if part == "dev" else 1::2]:
        n = 0
        for i in rng.permutation(len(by[c])):
            a = by[c][i]; x, y, w, h = map(int, a["bbox"])
            if min(x, y) < 3 or x + w > 636 or y + h > 636: continue
            I = cv2.imread(B + "/images/" + im[a["image_id"]]); m = np.zeros(I.shape[:2], np.uint8); cv2.fillPoly(m, [np.array(s, np.float32).reshape(-1, 2).round().astype(np.int32) for s in a["segmentation"]], 255); m = cv2.erode(m, np.ones((3, 3), np.uint8)); p, q = I[y:y + h + 1, x:x + w + 1], m[y:y + h + 1, x:x + w + 1]; hu = cv2.convexHull(cv2.findNonZero(q))
            if (q > 0).sum() < 1500 or (q > 0).sum() / cv2.contourArea(hu) < .94: continue
            out.append((c, p, q, cv2.minAreaRect(hu))); n += 1
            if n >= per: break
    return out
def recolour(p, kind, v, rng):
    L = cv2.cvtColor(p.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    if kind == "colour": t = rng.uniform(0, 2 * np.pi); L[..., 1] += v * np.cos(t); L[..., 2] += v * np.sin(t)
    if kind == "brightness": L[..., 0] += v if np.median(L[..., 0]) < 55 else -v
    return np.clip(cv2.cvtColor(L, cv2.COLOR_LAB2BGR) * 255, 0, 255)
def scene(pl, rng, change):
    c, p, q, (mid, (a1, a2), ang) = pl[rng.integers(len(pl))]; kind, v = change; W, H = 1000, 750; turn = ang if a1 >= a2 else ang + 90; k0 = rng.uniform(110, 190) / max(a1, a2); papers = np.array([(212, 213, 216), (58, 58, 60), (40, 60, 110), (120, 170, 195), (95, 125, 95), (150, 110, 70)], float); col = np.median(p[q > 0], 0); far = np.linalg.norm(papers - col, axis=1) > 70; bg = papers[rng.choice(np.nonzero(far)[0])] + rng.normal(0, 8, 3)
    im = np.full((H, W, 3), bg, np.float32) + (cv2.GaussianBlur(rng.normal(0, 1, (H, W, 1)), (0, 0), 2.5)[..., None] * rng.uniform(5, 40)); sx, sy = rng.normal(0, 7, 2); sg = rng.choice([-1, 1]); C = [(190, 375), (510, 210), (790, 340), (560, 550)]
    for n, (cx, cy) in enumerate(C):
        new = n > 0; pic = recolour(p, kind, v, np.random.default_rng(7 + int(1e6 * k0))) if new and kind in ("colour", "brightness") else p.astype(np.float32); pic = np.clip(pic * rng.normal(1, .02), 0, 255); k = k0 * rng.normal(1, .008) * (np.exp(sg * v) if new and kind == "size" else 1); st = np.exp(sg * v / 2) if new and kind == "length" else 1
        t = np.radians(-turn); R0 = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]); b = rng.uniform(0, 2 * np.pi); R1 = np.array([[np.cos(b), -np.sin(b)], [np.sin(b), np.cos(b)]]); A = R1 @ np.diag([k * st, k / st]) @ R0; M = np.c_[A, np.array([cx, cy]) + rng.normal(0, 25, 2) - A @ np.array(mid)]
        a = np.clip(cv2.warpAffine(q.astype(np.float32), M, (W, H), flags=cv2.INTER_LINEAR) / 255, 0, 1)[..., None]; z = cv2.warpAffine(pic.astype(np.float32), M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); s = cv2.GaussianBlur(cv2.warpAffine(a[..., 0], np.float32([[1, 0, sx], [0, 1, sy]]), (W, H)), (0, 0), rng.uniform(2, 7))[..., None]; im = im * (1 - rng.uniform(.1, .4) * s); im = im * (1 - a) + z * a
    g = np.linspace(1 - rng.uniform(0, .25), 1, W)[None, :, None]; im = im * (g if rng.random() < .5 else g[:, ::-1]); im = im * (1 + rng.normal(0, .04, 3)); a = np.radians(rng.uniform(0, 12)); az = rng.uniform(0, 2 * np.pi); D = 3200.; n = np.array([np.sin(a) * np.cos(az), np.sin(a) * np.sin(az)]); K = np.float32([[0, 0], [W, 0], [W, H], [0, H]]); m = K - [W / 2, H / 2]; zz = D / (D + (m @ n)); u = np.array([np.cos(az), np.sin(az)]); m2 = m + np.outer(m @ u * (np.cos(a) - 1), u)
    im = cv2.warpPerspective(im.astype(np.float32), cv2.getPerspectiveTransform(K, np.float32(m2 * zz[:, None] + [W / 2, H / 2])), (W, H), borderMode=cv2.BORDER_REPLICATE); im = np.clip(cv2.GaussianBlur(im, (0, 0), rng.uniform(.6, 2)) + rng.normal(0, 4, im.shape), 0, 255).astype(np.uint8); return cv2.imdecode(cv2.imencode(".jpg", im, [1, int(rng.integers(60, 93))])[1], 1)
def judge(R):
    code = f'import {{ compare }} from "{(pathlib.Path(__file__).parents[1] / "site/core.js").as_uri()}"; import {{ readFileSync }} from "node:fs"; console.log(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(p => compare(p.pills[0], p.pills.slice(1), p.plain))))'
    return json.loads(subprocess.run(["node", "--input-type=module", "-e", code], input=json.dumps(R), capture_output=True, text=True, check=True).stdout)
if __name__ == "__main__":
    pl = pills(sys.argv[1], sys.argv[2]); rng = np.random.default_rng(int(sys.argv[3])); n = int(sys.argv[4]); Q = [CHANGES[i % len(CHANGES)] for i in range(n)]; X = [scene(pl, rng, c) for c in Q]; R = run([(x, None) for x in X]); ok = [i for i, r in enumerate(R) if not r["problem"] and len(r["pieces"]) == 4]; J = dict(zip(ok, judge([dict(pills=R[i]["pieces"], plain=R[i]["plain"]) for i in ok])))
    print(len({p[0] for p in pl}), "kinds,", n, "photos, answered", len(ok), dict(collections.Counter(r["problem"] or len(r["pieces"]) for i, r in enumerate(R) if i not in J)))
    for c in dict.fromkeys(CHANGES): v = [J[i]["verdict"] for i in J if Q[i] == c]; print(f"{c[0]:11}{c[1]:<5} {len(v):4} photos: different {np.mean([x == 'different' for x in v]):.0%}, unsure {np.mean([x == 'unsure' for x in v]):.0%}, same {np.mean([x == 'same' for x in v]):.0%}")
    print("seen as plain paper", np.mean([r["plain"] for r in R]).round(3), "flat share, lowest 5%:", np.percentile([r.get("flat", 1) for r in R], 5).round(3))
    z = [J[i]["by"] for i in J if Q[i][0] == "nothing"]; print("unchanged, 95/98%:", {k: np.percentile([abs(b[k]) for b in z], [95, 98]).round(3).tolist() for k in z[0]}, "mixed", np.mean([J[i]["mixed"] for i in J if Q[i][0] == "nothing"]).round(3))
    if len(sys.argv) > 5 and sys.argv[5].endswith(".jpg"): cv2.imwrite(sys.argv[5], np.vstack([np.hstack([cv2.resize(X[i + k], (300, 225)) for k in range(5)]) for i in (0, 5, 10)]))
