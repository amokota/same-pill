"""Runs the browser engine on every MEDISEG photo with two or more pills. python eval/photos.py MEDISEG/32pills out.json"""
import json, re, sys, subprocess, tempfile, pathlib, collections, numpy as np, cv2; from concurrent.futures import ThreadPoolExecutor
H = pathlib.Path(__file__).parent
def run(items, jobs=4):
    with tempfile.TemporaryDirectory() as d:
        q = []
        for i, (im, taps) in enumerate(items): f = f"{d}/{i}.raw"; cv2.cvtColor(im, cv2.COLOR_BGR2RGBA).tofile(f); q.append(dict(file=f, w=im.shape[1], h=im.shape[0], taps=taps))
        n = max(1, len(q) // jobs + 1)
        with ThreadPoolExecutor(jobs) as ex: return [r for b in ex.map(lambda b: json.loads(subprocess.run(["node", str(H / "run.mjs")], input=json.dumps(b), capture_output=True, text=True, check=True).stdout), [q[i:i + n] for i in range(0, len(q), n)]) for r in b]
if __name__ == "__main__":
    B = pathlib.Path(sys.argv[1]); j = json.load(open(B / "annotations.json")); im = {i["id"]: i for i in j["images"]}; g = collections.defaultdict(list); [g[a["image_id"]].append(a) for a in j["annotations"] if a["segmentation"]]; seen = set(); S = []
    for i, L in g.items():                                          # the set holds several altered copies of a photo: take one
        b = re.sub(r"_(jpg|jpeg|png)\.rf\..*", "", im[i]["file_name"], flags=re.I)
        if len(L) >= 2 and b not in seen: seen.add(b); S.append((i, [(a["category_id"], np.array(a["segmentation"][0], np.float32).reshape(-1, 2)) for a in L]))
    out = []
    if len(sys.argv) > 3: S = S[int(sys.argv[3].split("/")[0]) :: int(sys.argv[3].split("/")[1])]
    for k in range(0, len(S), 400):
        part = S[k:k + 400]; R = run([(cv2.imread(str(B / "images" / im[i]["file_name"])), [p.mean(0).tolist() for _, p in L]) for i, L in part])
        for (i, L), r in zip(part, R):
            ok = []
            for q in r["pieces"]:
                d = [np.hypot(q["x"] - p.mean(0)[0], q["y"] - p.mean(0)[1]) for _, p in L]; n = int(np.argmin(d)); q["kind"] = L[n][0]; q["true"] = float(cv2.contourArea(L[n][1])); ok.append(q)
            out.append(dict(photo=i, problem=r["problem"], plain=r["plain"], flat=r.get("flat"), pills=ok, shown=len(L)))
    json.dump(out, open(sys.argv[2], "w")); G = [q["area"] / max(1, q["true"]) for o in out for q in o["pills"]]; print(len(S), "photos,", sum(len(L) for _, L in S), "pills; found", len(G), "; area against the drawn outline, 5 to 95%:", np.percentile(G, [5, 50, 95]).round(2), collections.Counter(o["problem"] for o in out))
