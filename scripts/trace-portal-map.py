"""Ray-trace a Schwarzschild black hole with a thin disk, once (job 537).

Makes src/assets/portal-map.webp (and -2.webp), the shape of the black hole on the back of
a venue's or an act's card (CardBookingBack). Run: python3 scripts/trace-portal-map.py 2 src/assets/portal-map.webp 4
(about 6 minutes)

Output: five maps (portal-map.webp, -2.webp, -sky.webp, -back.webp and -tilt.webp) for the hole's
region of the card; what each pixel's light does, from 2 x 2 rays:
  escapes      space shows through
  falls in     the hole (with how much of the pixel it covers, for a soft edge)
  hits the gas the disk's radius and angle there, its Doppler/redshift factor
               g, and whether the hole is behind that gas
  gas behind   the gas seen through it (the far side wrapping under the hole)
  steepness    how steeply the light crosses the gas (edge-on gas glows brighter)
  the bent sky where on the card's own sky the light came from (stars and
               clouds bent round the hole)
(The layout of the channels is written where they're saved, at the end.)
Units: the horizon is r = 1 (so the photon sphere is 1.5, the innermost
stable orbit 3, and the shadow's radius 3*sqrt(3)/2). The light paths use
x'' = -1.5 h^2 x / r^5, which is exact for light in these units.
"""
import sys, numpy as np
from PIL import Image

# Card board: 384 x 240. Hole centre (111, 120), shadow radius RS board units.
BW, BH = 384.0, 240.0
CX, CY = BW * 0.28, BH * 0.5
RS = 26.0
# Region of the board the map covers.
X0, X1, Y0, Y1 = 0.0, 330.0, 20.0, 220.0
SC = float(sys.argv[1]) if len(sys.argv) > 1 else 2.0   # map pixels per board unit
OUT = sys.argv[2] if len(sys.argv) > 2 else "portal-map.webp"
W, H = int((X1 - X0) * SC), int((Y1 - Y0) * SC)
SS = int(sys.argv[3]) if len(sys.argv) > 3 else 2   # rays per pixel, each way (smooth edges)

D = 60.0                       # camera distance
EL = np.radians(2.2)           # camera height above the disk plane: nearly edge-on,
                               # like Interstellar's Gargantua (a thin straight band
                               # through the middle, the full ring round the hole)
ROLL = np.radians(-11.0)       # the whole picture tipped, rising to the right
RIN, ROUT = 2.5, 18.0          # the gas: from a little inside the innermost stable
                               # orbit out (as in Interstellar: a thin dark gap between
                               # the ring and the hole)
B_SHADOW = 1.5 * np.sqrt(3.0)  # apparent shadow radius (impact parameter)
S = RS / B_SHADOW              # board units per unit of impact parameter

cam = np.array([0.0, D * np.sin(EL), -D * np.cos(EL)])
f = -cam / np.linalg.norm(cam)
right = np.cross(np.array([0.0, 1.0, 0.0]), f); right /= np.linalg.norm(right)
up = np.cross(f, right)

ys, xs = np.mgrid[0:H * SS, 0:W * SS]
bx = X0 + (xs + 0.5) / (SC * SS) - CX
by = -(Y0 + (ys + 0.5) / (SC * SS) - CY)          # board y goes down; image up is +
ca, sa = np.cos(ROLL), np.sin(ROLL)
rx = bx * ca - by * sa
ry = bx * sa + by * ca
# impact-parameter offsets -> small angles at distance D
ax = (rx / S) / D
ay = (ry / S) / D
d = f[None, None, :] + ax[..., None] * right + ay[..., None] * up
d /= np.linalg.norm(d, axis=-1, keepdims=True)

N = W * H * SS * SS
pos = np.tile(cam, (N, 1)).astype(np.float64)
vel = d.reshape(N, 3).astype(np.float64)
h2 = np.sum(np.cross(pos, vel) ** 2, axis=1)

alive = np.ones(N, bool)
hit_r = np.zeros(N); hit_phi = np.zeros(N); hit_g = np.zeros(N)
hit = np.zeros(N, bool); fell = np.zeros(N, bool)
# the second time through the disk: the gas seen through the first (e.g. the
# far side wrapping under the hole, behind the near side's band)
hit2 = np.zeros(N, bool); hit2_r = np.zeros(N); hit2_phi = np.zeros(N); hit2_g = np.zeros(N)
# how steeply the light crosses the gas (|cos| to the disk's normal): seen
# edge-on, light passes through far more gas, so the band glows brighter
hit_c = np.zeros(N); hit2_c = np.zeros(N)
esc = np.zeros(N, bool); edir = np.zeros((N, 3))

def acc(p, h2v):
    r2 = np.sum(p * p, axis=1)
    return -1.5 * h2v[:, None] * p / (r2 ** 2.5)[:, None]

for step in range(4000):
    idx = np.nonzero(alive)[0]
    if idx.size == 0:
        break
    p = pos[idx]; v = vel[idx]; hv = h2[idx]
    r = np.linalg.norm(p, axis=1)
    dt = np.clip(0.04 * r, 0.02, 2.0)[:, None]
    # RK4
    k1v = acc(p, hv); k1x = v
    k2v = acc(p + 0.5 * dt * k1x, hv); k2x = v + 0.5 * dt * k1v
    k3v = acc(p + 0.5 * dt * k2x, hv); k3x = v + 0.5 * dt * k2v
    k4v = acc(p + dt * k3x, hv); k4x = v + dt * k3v
    np_ = p + dt / 6 * (k1x + 2 * k2x + 2 * k3x + k4x)
    nv = v + dt / 6 * (k1v + 2 * k2v + 2 * k3v + k4v)
    # crossing the disk plane?
    cross = (p[:, 1] * np_[:, 1] < 0)
    if cross.any():
        t = p[:, 1] / (p[:, 1] - np_[:, 1])
        q = p + (np_ - p) * t[:, None]
        qr = np.linalg.norm(q, axis=1)
        inside = cross & (qr >= RIN) & (qr <= ROUT)
        def gas(on):
            """Where these rays cross the gas: radius, angle, Doppler/redshift g, steepness."""
            qq = q[on]; rr = qr[on]
            # disk velocity (static-observer speed), turning so the left side comes at you
            beta = np.sqrt(0.5 / (rr - 1.0))
            vhat = np.stack([-qq[:, 2], np.zeros_like(rr), qq[:, 0]], axis=1) / rr[:, None]
            nrm = nv[on] / np.linalg.norm(nv[on], axis=1, keepdims=True)
            cos_t = np.sum(vhat * (-nrm), axis=1)
            gamma = 1.0 / np.sqrt(1 - beta ** 2)
            delta = 1.0 / (gamma * (1 - beta * cos_t))
            return rr, np.arctan2(qq[:, 2], qq[:, 0]), delta * np.sqrt(1 - 1.0 / rr), np.abs(nrm[:, 1])
        # the ray goes on through the gas, to see what's behind
        on2 = inside & hit[idx] & ~hit2[idx]
        on = inside & ~hit[idx]
        if on2.any():
            j = idx[on2]; hit2[j] = True
            hit2_r[j], hit2_phi[j], hit2_g[j], hit2_c[j] = gas(on2)
        if on.any():
            j = idx[on]; hit[j] = True
            hit_r[j], hit_phi[j], hit_g[j], hit_c[j] = gas(on)
    pos[idx] = np_; vel[idx] = nv
    nr = np.linalg.norm(np_, axis=1)
    inn = nr < 1.02
    fell[idx[inn]] = True; alive[idx[inn]] = False
    gone = (nr > D * 1.3) & (np.sum(np_ * nv, axis=1) > 0)
    esc[idx[gone]] = True; edir[idx[gone]] = nv[gone] / np.linalg.norm(nv[gone], axis=1, keepdims=True)
    alive[idx[gone]] = False
    if step % 200 == 0:
        print(step, alive.sum(), flush=True)

# The bent sky: the point of the card's own sky each escaping ray sees
# (where that direction would be on the card with no hole). Light bent more
# than ~80 degrees sees sky that isn't on the card: a scattered spot of it.
c = edir @ f
ok = c > 0.17
tx = np.where(ok, (edir @ right) / np.where(ok, c, 1), 0); ty = np.where(ok, (edir @ up) / np.where(ok, c, 1), 0)
srx = tx * D * S; sry = ty * D * S
sbx = srx * ca + sry * sa; sby = -srx * sa + sry * ca
src_x = sbx + CX; src_y = -sby + CY
rnd = np.random.default_rng(7)
src_x = np.where(ok, src_x, rnd.uniform(0, BW, N)); src_y = np.where(ok, src_y, rnd.uniform(0, BH, N))

# Pixels from SS x SS rays each. A pixel with disk in it keeps the disk
# (from its first disk ray); R's top bit says the hole is behind that gas.
# A pixel without disk keeps how much of it is the hole (B), for a soft edge.
def blocks(a):
    return a.reshape(H, SS, W, SS).transpose(0, 2, 1, 3).reshape(H, W, SS * SS)
bh, bf = blocks(hit), blocks(fell)
br, bp, bg = blocks(hit_r), blocks(hit_phi), blocks(hit_g)
anyhit = bh.any(axis=2)
first = np.argmax(bh, axis=2)
pick = lambda a: np.take_along_axis(a, first[..., None], axis=2)[..., 0]
hr, hp, hg = pick(br), pick(bp), pick(bg)
h2r, h2p, h2g, has2 = pick(blocks(hit2_r)), pick(blocks(hit2_phi)), pick(blocks(hit2_g)), pick(blocks(hit2))
hc, h2c = pick(blocks(hit_c)), pick(blocks(hit2_c))
behind = (bh & bf).sum(axis=2) * 2 >= np.maximum(1, bh.sum(axis=2))
cov = bf.mean(axis=2)
# the bent sky, averaged over the pixel's rays that got away (or behind its gas)
be = blocks(esc)
ne = np.maximum(1, be.sum(axis=2))
sx = (blocks(src_x) * be).sum(axis=2) / ne; sy = (blocks(src_y) * be).sum(axis=2) / ne
# Two maps, 16-bit radius and angle (8 bits make visible steps in the gas):
#   A: R,G = radius (16 bits, 1..65535; 0 = no disk), B = angle high byte, alpha 255 / 0
#   B: R = angle low byte, G = Doppler/redshift g, B = the hole: for a disk pixel
#      255 if the hole is behind the gas; otherwise how much of the pixel is hole
rq = np.where(anyhit, np.clip(1 + (hr - RIN) / (ROUT - RIN) * 65534, 1, 65535), 0).astype(np.uint32)
pq = np.where(anyhit, ((hp + np.pi) / (2 * np.pi) * 65535.999), 0).astype(np.uint32)
A = np.zeros((H, W, 4), np.uint8); Bm = np.zeros((H, W, 4), np.uint8)
A[..., 0] = rq >> 8; A[..., 1] = rq & 255; A[..., 2] = pq >> 8
A[..., 3] = np.where(anyhit | (cov > 0), 255, 0)
Bm[..., 0] = pq & 255
Bm[..., 1] = np.where(anyhit, np.clip((hg - 0.2) / 1.6 * 255, 0, 255), 0).astype(np.uint8)
Bm[..., 2] = np.where(anyhit, np.where(behind, 255, 0), np.round(cov * 255)).astype(np.uint8)
Bm[..., 3] = 255
# Lossless WebP keeps every value exactly, at about half the size of PNG.
Image.fromarray(A, "RGBA").save(OUT, lossless=True, quality=100, method=6, exact=True)
Image.fromarray(Bm, "RGBA").save(OUT.replace(".webp", "-2.webp"), lossless=True, quality=100, method=6, exact=True)
#   C (the bent sky, half size): x and y on the card, 12 bits each over -300..700 board
#      units: R = x >> 4, G = (x & 15) << 4 | y >> 8, B = y & 255
qx = np.clip((sx + 300) / 1000 * 4095, 0, 4095).astype(np.uint32)
qy = np.clip((sy + 300) / 1000 * 4095, 0, 4095).astype(np.uint32)
Cm = np.zeros((H, W, 4), np.uint8)
# the card only bends the sky near the hole (within 2.7 hole radii): blank the rest, it packs smaller
gy, gx = np.mgrid[0:H, 0:W]
near = np.hypot(X0 + (gx + 0.5) / SC - CX, Y0 + (gy + 0.5) / SC - CY) / RS < 2.7
qx = np.where(near, qx, 0); qy = np.where(near, qy, 0)
Cm[..., 0] = qx >> 4; Cm[..., 1] = ((qx & 15) << 4) | (qy >> 8); Cm[..., 2] = qy & 255; Cm[..., 3] = 255
# half size is plenty for the sky (it's soft), and much smaller
Cm = Cm[1::2, 1::2].copy()
Image.fromarray(Cm, "RGBA").save(OUT.replace(".webp", "-sky.webp"), lossless=True, quality=100, method=6, exact=True)
#   D (the gas behind the gas): R = radius (1..255; 0 = none), G = g, B = angle
#      (8 bits are enough for a layer seen through another)
Dm = np.zeros((H, W, 4), np.uint8)
two = anyhit & has2
Dm[..., 0] = np.where(two, np.clip(1 + (h2r - RIN) / (ROUT - RIN) * 254, 1, 255), 0).astype(np.uint8)
Dm[..., 1] = np.where(two, np.clip((h2g - 0.2) / 1.6 * 255, 0, 255), 0).astype(np.uint8)
Dm[..., 2] = np.where(two, ((h2p + np.pi) / (2 * np.pi) * 255.999), 0).astype(np.uint8)
Dm[..., 3] = 255
Image.fromarray(Dm, "RGBA").save(OUT.replace(".webp", "-back.webp"), lossless=True, quality=100, method=6, exact=True)
#   E (how steeply): R = |cos| through the first gas, G = through the gas behind (x 255)
Em = np.zeros((H, W, 4), np.uint8)
Em[..., 0] = np.where(anyhit, np.round(hc * 255), 0).astype(np.uint8)
Em[..., 1] = np.where(two, np.round(h2c * 255), 0).astype(np.uint8)
Em[..., 3] = 255
Image.fromarray(Em, "RGBA").save(OUT.replace(".webp", "-tilt.webp"), lossless=True, quality=100, method=6, exact=True)
print("g range", hit_g[hit].min(), hit_g[hit].max(), "size", W, H)
