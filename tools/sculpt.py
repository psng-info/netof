"""Turn the PSNG logo into 3D meshes.

The white neuron is inflated by solving a Poisson equation inside its
silhouette, so each branch gets a round cross-section and the core swells.
The long branches are taken apart here: their tapering tips come off and what
is left of them is exported as `arms`, so the world can let them grow on with
the same width and direction. Short branches stay exactly as in the logo.
Ring radius = 1 unit. Output: src/generated/{neuron.bin,neuron.json,ink.png}
"""
import json, pathlib
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
from scipy.sparse.csgraph import dijkstra

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'src/generated'; OUT.mkdir(parents=True, exist_ok=True)
CX, CY, R = 1151, 1048, 728
EXT = 1.06

a = np.asarray(Image.open(ROOT / 'assets/psng-logo-source.png').convert('RGBA')).astype(float)
pad = 200
a = np.pad(a, ((pad, pad), (pad, pad), (0, 0)))
cx, cy = CX + pad, CY + pad
h = int(EXT * R)
a = a[cy - h:cy + h, cx - h:cx + h]
rgb, al = a[..., :3], a[..., 3] / 255
lo, hi = rgb.min(-1), rgb.max(-1)

# ink = dark lettering and the two ring arcs
ink = np.clip((120 - hi) / 90, 0, 1) * al
Image.fromarray((ink * 255).astype('uint8')).resize((1024, 1024), Image.LANCZOS).save(OUT / 'ink.png', optimize=True)

# solid neuron = white area, with the PSNG letters filled back in
white = (lo > 215) & (al > .7)
yy, xx = np.mgrid[:2 * h, :2 * h]
core = (np.abs(xx - h) < 190) & (np.abs(yy - h) < 80)
m = white | (core & (ink > .15))
m = nd.binary_closing(m, iterations=3)
m = nd.binary_fill_holes(m) if False else m
L, n = nd.label(m); m = L == (1 + np.argmax(nd.sum(m, L, range(1, n + 1))))
small = nd.label(~m)[0]; sz = np.bincount(small.ravel()); m |= (sz[small] < 400) & ~m

# The long branches: place of the tip in the logo (ring radius = 1) and how much of it to take off at least
LONG = [(.07, .84, .03), (-.14, .83, .03), (.38, .78, .05), (-.52, .71, .08), (-.71, .57, .03), (.61, .46, .05), (.75, .36, .03), (.72, .22, .03), (.71, -.03, .03),
        (.66, -.41, .03), (.46, -.61, .03), (.27, -.73, .03), (-.06, -.95, .13), (-.44, -.77, .04), (-.50, -.58, .03), (-.73, -.28, .03), (-.79, -.03, .03), (-.77, .11, .03)]

def disassemble(m):
    """follow every long branch from its tip to the core; returns the mask without those tips, and the arms"""
    U = h / EXT; dt = nd.distance_transform_edt(m); P = np.argwhere(m)
    idx = -np.ones(m.shape, int); idx[m] = np.arange(len(P)); w = dt[m] ** -1.6
    I, J, W = [], [], []                          # cheap along the middle of a branch
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        A, B = idx[:m.shape[0] - dy, max(0, -dx):m.shape[1] - max(0, dx)], idx[dy:, max(0, dx):m.shape[1] - max(0, -dx)]
        ok = (A >= 0) & (B >= 0); i, j = A[ok], B[ok]; I.append(i); J.append(j); W.append((w[i] + w[j]) / 2 * np.hypot(dx, dy))
    graph = coo_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), shape=(len(P),) * 2).tocsr()
    centre = idx[h, h + 30]; pred = dijkstra(graph, directed=False, indices=centre, return_predecessors=True)[1]
    out, arms = m.copy(), []
    for tx, ty, least in LONG:
        k = np.argmin((P[:, 1] - h - tx * U) ** 2 + (h - P[:, 0] - ty * U) ** 2)
        near = np.argwhere((P[:, 1] - h - tx * U) ** 2 + (h - P[:, 0] - ty * U) ** 2 < (.035 * U) ** 2)[:, 0]
        k = near[np.argmax(np.hypot(P[near, 1] - h, P[near, 0] - h))] if len(near) else k
        path = []
        while k != centre: path.append(P[k]); k = pred[k]
        path = np.array(path, float); path = nd.gaussian_filter1d(path, 6, axis=0, mode='nearest')
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))] / U
        r = nd.map_coordinates(dt, path.T, order=1) / U
        at = lambda q: np.array([np.interp(q, L, path[:, 0]), np.interp(q, L, path[:, 1])])
        cut = next(q for q in np.arange(least, .3, .002) if np.interp(q, L, r) > .0092)   # where the branch still has body
        rad = np.interp(cut, L, r); start = cut + 2.4 * rad
        d = at(start) - at(start + .03); d /= np.hypot(*d); e = at(cut) - at(cut + .03); e /= np.hypot(*e)
        c = at(cut); beyond = ((yy - c[0]) * e[0] + (xx - c[1]) * e[1] > 0) & ((yy - c[0]) ** 2 + (xx - c[1]) ** 2 < (cut * U * 1.3) ** 2) & m
        lab, _ = nd.label(beyond); tip = lab[tuple(np.round(at(min(cut * .5, .02))).astype(int))]
        if tip: out[lab == tip] = False
        s_ = at(start); arms.append([float(round(v, 4)) for v in ((s_[1] - h) / U, (h - s_[0]) / U, d[1], -d[0], np.interp(start, L, r))])
        print('arm', arms[-1], 'cut %.3f' % cut, 'tip' if tip else 'NO TIP')
    return out, arms

m, arms = disassemble(m)
sd = nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)

def mesh(G, grow):
    """marching-squares fill on a G x G grid, mirrored front/back"""
    zoom = G / (2 * h)
    f = nd.gaussian_filter(sd, .35 / zoom) / h * EXT + grow
    t = (np.arange(G + 1)) / G * (2 * h - 1)
    f = nd.map_coordinates(f, np.meshgrid(t, t, indexing='ij'), order=1)
    f[np.abs(f) < 1e-5] = 1e-5
    cell = 2 * EXT / G
    inside = f > 0
    lab, k = nd.label(inside)  # thin tips may break off on coarse grids: drop the crumbs
    if k > 1:
        print('crumbs', [int(v) for v in nd.sum(inside, lab, range(1, k + 1))])
        crumb = inside & (lab != 1 + np.argmax(nd.sum(inside, lab, range(1, k + 1)))); f[crumb] = -1e-3; inside &= ~crumb
    idx = -np.ones(f.shape, int); ii = np.argwhere(inside); idx[inside] = np.arange(len(ii))
    # Poisson with the boundary at its real sub-cell position
    rows, cols, vals = [], [], []; rhs = np.full(len(ii), -2.0)
    for q, (y, x) in enumerate(ii):
        diag = 0
        for ax in ((0, 1), (1, 0)):
            d = []
            for s in (1, -1):
                yy_, xx_ = y + s * ax[0], x + s * ax[1]
                nb = inside[yy_, xx_]
                d.append((1. if nb else max(.12, f[y, x] / (f[y, x] - f[yy_, xx_])), idx[yy_, xx_] if nb else -1))
            (d1, i1), (d2, i2) = d
            for dd, i_, o in ((d1, i1, d2), (d2, i2, d1)):
                c = 2 / (dd * (dd + o)) / cell ** 2
                diag -= c
                if i_ >= 0: rows.append(q); cols.append(i_); vals.append(c)
        rows.append(q); cols.append(q); vals.append(diag)
    u = spsolve(coo_matrix((vals, (rows, cols))).tocsr(), rhs)
    U = np.zeros(f.shape); U[inside] = np.sqrt(np.maximum(u, 0))
    # soft-limit the core so it reads as a smooth pebble
    U = .26 * np.tanh(U / .26)

    pos = lambda y, x: (-EXT + x * cell, EXT - y * cell)
    V, vid, T = [], {}, []
    def gv(y, x):
        k = (y, x)
        if k not in vid: vid[k] = len(V); V.append((*pos(y, x), U[y, x]))
        return vid[k]
    def ev(a_, b_):
        k = (min(a_, b_), max(a_, b_))
        if k not in vid:
            (p, q) = k; t_ = f[p] / (f[p] - f[q])
            vid[k] = len(V); V.append((*pos(p[0] + t_ * (q[0] - p[0]), p[1] + t_ * (q[1] - p[1])), 0.))
        return vid[k]
    for y in range(G):
        for x in range(G):
            c = [(y, x), (y + 1, x), (y + 1, x + 1), (y, x + 1)]  # ccw in y-up space
            s = [inside[p] for p in c]
            if not any(s): continue
            if s[0] == s[2] and s[1] == s[3] and s[0] != s[1]:  # saddle: two corners
                for i in range(4):
                    if s[i]: T.append((gv(*c[i]), ev(c[i], c[(i + 1) % 4]), ev(c[i - 1], c[i])))
                continue
            poly = []
            for i in range(4):
                j = (i + 1) % 4
                if s[i]: poly.append(gv(*c[i]))
                if s[i] != s[j]: poly.append(ev(c[i], c[j]))
            for i in range(1, len(poly) - 1): T.append((poly[0], poly[i], poly[i + 1]))
    V, T = np.array(V), np.array(T)
    rim = V[:, 2] == 0
    back = np.where(rim, np.arange(len(V)), len(V) + np.cumsum(~rim) - 1)
    B = V[~rim] * (1, 1, -1)
    P = np.vstack([V, B]); F = np.vstack([T, back[T][:, ::-1]])
    N = np.zeros_like(P); e = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for i in range(3): np.add.at(N, F[:, i], e)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    assert len(P) < 65536
    return P, N, F

blob, meta = b'', []
for G, grow in ((230, .0016), (150, .005), (76, .008), (36, .020)):
    P, N, F = mesh(G, grow)
    p = np.round(P / EXT * 32767).astype('<i2'); nn = np.round(N * 127).astype('i1')
    nn = np.hstack([nn, np.zeros((len(nn), 1), 'i1')]); p = np.hstack([p, np.zeros((len(p), 1), '<i2')])
    meta.append(dict(grow=grow, verts=len(P), tris=len(F), offset=len(blob)))
    chunk = p.tobytes() + nn.tobytes() + F.astype('<u2').tobytes()
    blob += chunk + b'\0' * (-len(chunk) % 4)
    print(G, len(P), len(F), 'depth', P[:, 2].max(), 'finite', np.isfinite(N).all())
(OUT / 'neuron.bin').write_bytes(blob); (OUT / 'neuron.json').write_text(json.dumps(dict(ext=EXT, lods=meta, arms=arms)))
print('bytes', len(blob), (OUT / 'ink.png').stat().st_size)
