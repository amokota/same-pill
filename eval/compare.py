"""Same pill or not, on real photos. The rule is fitted on half of the kinds of pill and tested on the other half, 60 times.
python eval/compare.py photos1.json [photos2.json ...]"""
import json, sys, collections, itertools, numpy as np; from sklearn.linear_model import LogisticRegression as LR; from sklearn.metrics import roc_auc_score as auc
NAMES = ["lightness", "colour", "size", "length to width", "two-coloured", "outline"]
def lab(a, b): return np.hypot(a[1] - b[1], a[2] - b[2])
def two(p): return np.sqrt(.4 * (p["look"]["ends"][0][0] - p["look"]["ends"][1][0]) ** 2 + lab(*p["look"]["ends"]) ** 2)
def diff(a, b):
    x, y = a["look"]["mid"], b["look"]["mid"]; return np.array([min(abs(x[0] - y[0]) / 5, 4), min(lab(x, y) / 5, 4), min(abs(np.log(a["area"] / b["area"])) / 2 / .06, 6), min(abs(np.log(a["box"]["long"] / a["box"]["wide"] * b["box"]["wide"] / b["box"]["long"])) / .1, 6), min(abs(two(a) - two(b)) / 5, 4), min(abs(a["solid"] - b["solid"]) / .03, 3)])
def load(files, least=1500):
    out = {}
    for f in files:
        for o in json.load(open(f)):
            L = [p for p in o["pills"] if p["area"] >= least and .8 < p["area"] / max(1, p["true"]) < 1.2]      # the outline is shown to the user, so wrong ones are not counted here
            for p in L: p["plain"] = o["plain"]
            if len(L) >= 2: out[o["photo"]] = L
    return out
def groups(F):
    G = []
    for i, L in F.items():
        c = collections.defaultdict(list); [c[p["kind"]].append(p) for p in L]
        for k, l in itertools.product(c, c):
            if k == l and len(c[k]) >= 3: G += [(c[k][n], [p for m, p in enumerate(c[k]) if m != n][:3], 0, k, l) for n in range(min(3, len(c[k])))]
            elif k != l and len(c[l]) >= 2: G.append((c[k][0], c[l][:3], 1, k, l))
    return G
def middle(z): return np.median([diff(z[0], b) for b in z[1]], 0)
if __name__ == "__main__":
    F = load(sys.argv[1:]); G = groups(F); P = [(diff(a, b), a["kind"] != b["kind"], a["kind"], b["kind"]) for L in F.values() for a, b in itertools.combinations(L, 2)]; X = np.array([p[0] for p in P]); y = np.array([p[1] for p in P]); K = np.array([p[2:] for p in P]); kinds = np.unique(K); print(len(F), "photos,", len(kinds), "kinds,", (~y).sum(), "same pairs,", y.sum(), "different pairs;", sum(1 - g[2] for g in G), "same groups,", sum(g[2] for g in G), "different groups")
    M = np.array([middle(g) for g in G]); q = np.array([g[2] for g in G]); gk = np.array([g[3:] for g in G])
    for use in ([0, 1, 2, 3], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5], [1, 2, 3]):
        r = []
        for s in range(200):
            half = np.random.default_rng(s).permutation(kinds)[: len(kinds) // 2]; A = np.isin(K, half).all(1); a = np.isin(gk, half).all(1); b = (~np.isin(gk, half)).all(1)
            if (~y[A]).sum() < 25 or y[A].sum() < 25 or (q[b] == 0).sum() < 15 or (q[b] == 1).sum() < 15: continue
            m = LR(class_weight="balanced").fit(X[A][:, use], y[A]); same = m.decision_function(X[A][:, use])[~y[A]]; t = np.quantile(same, .95); v = m.decision_function(M[b][:, use]); r.append([(v[q[b] == 1] > t).mean(), (v[q[b] == 0] > t).mean(), auc(q[b], v)])
        r = np.array(r); m = LR(class_weight="balanced").fit(X[:, use], y); t = np.quantile(m.decision_function(X[:, use])[~y], .95); print([NAMES[u] for u in use], len(r), "splits: different caught %.3f, false alarm %.3f, AUC %.3f; worst fifth %.2f / %.2f" % (*r.mean(0), np.percentile(r[:, 0], 20), np.percentile(r[:, 1], 80)), "weights", m.coef_[0].round(2), "limit", round(float(t - m.intercept_[0]), 2))
