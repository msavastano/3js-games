// Sculpt: builds every shape in the game. Shapes are smooth parametric surfaces ("sheets"), so a
// body is a curved loft instead of a pile of boxes. Each vertex carries grid coordinates; the wire
// material draws a line wherever a coordinate crosses a whole number, which gives clean curved
// contour lines with no triangle diagonals. Every shape can also carry an outline hull.
import * as THREE from 'three';

const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();
const _t = new THREE.Vector3(), _f = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Sculpt {
  /** boneIndex: { name: index } for a skinned model, or null for scenery. */
  constructor(boneIndex = null, defaults = {}) {
    this.bones = boneIndex;
    this.pos = []; this.nor = []; this.grid = []; this.col = []; this.aux = []; this.fuv = []; this.si = []; this.sw = []; this.idx = [];
    this.m = new THREE.Matrix4(); this.flip = false; this.stack = [];
    this.def = { fill: 0.11, line: 0.50, glow: 0, outline: true, color: '#ffffff', ...defaults };
  }

  /** Run fn with a local transform: at([x,y,z], [rx,ry,rz], scale | [sx,sy,sz], fn). */
  at(p, r, s, fn) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r ?? [0, 0, 0]), 'YXZ')),
      typeof s === 'number' || !s ? new THREE.Vector3().setScalar(s || 1) : new THREE.Vector3(...s));
    return this.with(m, fn);
  }
  with(m, fn) {
    const prev = this.m, pf = this.flip;
    this.m = prev.clone().multiply(m); this.flip = this.m.determinant() < 0;
    fn(this);
    this.m = prev; this.flip = pf;
    return this;
  }
  /** Run fn twice, the second time mirrored left/right. fn receives the side: -1 right, 1 left. */
  mirror(fn) {
    fn(-1);
    this.with(new THREE.Matrix4().makeScale(-1, 1, 1), () => fn(1));
    return this;
  }

  _vert(p, n, gx, gy, c, fill, line, glow, hull, w, fx, fy) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.grid.push(gx, gy);
    this.col.push(c.r, c.g, c.b); this.aux.push(fill, line, glow, hull); this.fuv.push(fx, fy);
    if (this.bones) {
      let a = w; if (a.length > 4) a = [...a].sort((x, y) => y[1] - x[1]).slice(0, 4);
      let sum = 0; for (const q of a) sum += q[1];
      for (let i = 0; i < 4; i++) {
        const q = a[i];
        if (q && this.bones[q[0]] === undefined) throw new Error(`unknown bone ${q[0]}`);
        this.si.push(q ? this.bones[q[0]] : 0); this.sw.push(q ? q[1] / sum : 0);
      }
    }
    return this.pos.length / 3 - 1;
  }

  /**
   * A parametric surface. f(u, v, out) returns a point for u, v in 0..1.
   * o: nu, nv (tessellation), gu, gv (contour lines along each direction), closed (u wraps), color,
   * fill, line, glow (solid light), outline, double, w (bone name | chain | fn(p)), fuv(p) for faces.
   */
  sheet(f, o) {
    o = { ...this.def, nu: 8, nv: 8, gu: 0, gv: 0, w: null, ...o };
    const { nu, nv } = o, W = nu + 1, P = [], N = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const q = new THREE.Vector3(); f(i / nu, j / nv, q); P.push(q.applyMatrix4(this.m));
    }
    const sg = (this.flip ? -1 : 1) * (o.flip ? -1 : 1);
    const at = (i, j) => P[j * W + i];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const i0 = o.closed ? (i === 0 ? nu - 1 : i - 1) : Math.max(0, i - 1), i1 = o.closed ? (i === nu ? 1 : i + 1) : Math.min(nu, i + 1);
      _a.subVectors(at(i1, j), at(i0, j)); _b.subVectors(at(i, Math.min(nv, j + 1)), at(i, Math.max(0, j - 1)));
      const n = new THREE.Vector3().crossVectors(_b, _a).multiplyScalar(sg);
      if (n.lengthSq() < 1e-14) n.set(0, 0, 0); else n.normalize();
      N.push(n);
    }
    // poles: borrow the average normal of the neighbouring ring
    for (let j = 0; j <= nv; j++) {
      if (N[j * W].lengthSq() + N[j * W + (nu >> 1)].lengthSq() > 0.5) continue;
      const k = j < nv / 2 ? j + 1 : j - 1; _n.set(0, 0, 0);
      for (let i = 0; i < nu; i++) _n.add(N[k * W + i]);
      if (_n.lengthSq() < 1e-6) _n.set(0, j < nv / 2 ? -1 : 1, 0);
      _n.normalize(); for (let i = 0; i <= nu; i++) N[j * W + i].copy(_n);
    }
    const wf = this._weights(o.w);
    const emit = (hull, s) => {
      const base = this.pos.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const p = at(i, j), n = _t.copy(hull && o.hullN ? o.hullN(p) : N[j * W + i]).multiplyScalar(hull ? 1 : s);
        const u = i / nu, v = j / nv, c = _c.set(typeof o.color === 'function' ? o.color(u, v) : o.color);
        const fp = o.fuv && !hull ? o.fuv(p, u, v) : null;
        this._vert(p, n, o.gu ? u * o.gu : 0.5, o.gv ? v * o.gv : 0.5, c, o.fill, o.line, o.glow, hull ? (o.outline === true ? 1 : o.outline) : 0, wf ? wf(p, u, v) : null, fp ? fp[0] : -1, fp ? fp[1] : -1);
      }
      const rev = (sg < 0) !== (s < 0);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * W + i, b = a + W, c = a + 1, d = b + 1;
        if (rev) this.idx.push(a, c, b, c, d, b); else this.idx.push(a, b, c, c, b, d);
      }
    };
    emit(false, 1);
    if (o.double) emit(false, -1);
    if (o.outline) emit(true, -1);
    return this;
  }

  /** w: 'bone' | [['bone', weight]...] | {chain: [['bone', [x,y,z]]...], k} | fn(p). */
  _weights(w) {
    if (!this.bones) return null;
    if (!w) throw new Error('skinned shape without a bone');
    if (typeof w === 'string') { const r = [[w, 1]]; return () => r; }
    if (typeof w === 'function') return w;
    if (Array.isArray(w)) return () => w;
    const J = w.chain.map(([, p]) => new THREE.Vector3(...p).applyMatrix4(this.m)), k = w.k ?? 0.06;
    const D = J.map((p, i) => { const q = J[i + 1] ?? p.clone().add(p).sub(J[i - 1] ?? p); return q.clone().sub(p).normalize(); });
    for (let i = 1; i < D.length; i++) D[i] = D[i].clone().add(D[i - 1]).normalize();
    return (p) => {
      const out = [[w.chain[0][0], 1]];
      for (let i = 1; i < J.length; i++) {
        const t = smooth((_p.subVectors(p, J[i]).dot(D[i]) + k) / (2 * k));
        if (t <= 0) break;
        for (const q of out) q[1] *= 1 - t;
        out.push([w.chain[i][0], t]);
      }
      return out.filter((q) => q[1] > 0.004);
    };
  }

  /**
   * A smooth tube through control rings [x, y, z, sideRadius, frontRadius, backRadius?, squareness?].
   * front: which way the front radius points. sub: curve steps between rings. gv counts lines per span.
   */
  loft(rings, o = {}) {
    const R = rings.map((r) => [r[0], r[1], r[2], r[3], r[4] ?? r[3], r[5] ?? r[4] ?? r[3], r[6] ?? 2]);
    const L = R.length - 1, sub = o.sub ?? 3, fr = o.front ?? [0, 0, 1];
    const g = (k, t) => { const i = Math.min(L - 1, Math.floor(t * L)), x = t * L - i; const q = (n) => R[clamp(n, 0, L)][k]; return o.linear ? lerp(q(i), q(i + 1), x) : cr(q(i - 1), q(i), q(i + 1), q(i + 2), x); };
    const nv = o.nv ?? L * sub, frames = [];
    for (let j = 0; j <= nv; j++) {
      const t = j / nv, e = 1e-3, t0 = Math.max(0, t - e), t1 = Math.min(1, t + e);
      const T = new THREE.Vector3(g(0, t1) - g(0, t0), g(1, t1) - g(1, t0), g(2, t1) - g(2, t0)).normalize();
      const F = new THREE.Vector3(...fr); F.addScaledVector(T, -F.dot(T)).normalize();
      const Sd = new THREE.Vector3().crossVectors(T, F);
      frames.push({ c: new THREE.Vector3(g(0, t), g(1, t), g(2, t)), F, Sd, rs: Math.max(0, g(3, t)), rf: Math.max(0, g(4, t)), rb: Math.max(0, g(5, t)), e: 2 / Math.max(1, g(6, t)) });
    }
    const sgp = (x, e) => Math.sign(x) * Math.pow(Math.abs(x), e);
    return this.sheet((u, v, out) => {
      const q = frames[Math.round(v * nv)], a = u * TAU + (o.phase ?? 0), c = Math.cos(a), s = Math.sin(a);
      out.copy(q.c).addScaledVector(q.Sd, sgp(c, q.e) * q.rs).addScaledVector(q.F, sgp(s, q.e) * (s > 0 ? q.rf : q.rb));
      if (o.warp) o.warp(out, u, v);
    }, { nu: 12, gu: 4, ...o, nv, gv: (o.gv ?? 1) * L, closed: true });
  }

  /** Round tube through points with a radius (number or per-point array). Closes its ends. */
  tube(pts, r, o = {}) {
    const rad = (i) => (Array.isArray(r) ? r[i] : r), fl = o.flat ?? 1;
    const rings = pts.map((p, i) => [...p, rad(i), rad(i) * fl]);
    if (o.cap !== false) {
      const a = rings[0], z = rings[rings.length - 1];
      const ext = (q, w, k) => { const d = new THREE.Vector3(q[0] - w[0], q[1] - w[1], q[2] - w[2]).normalize().multiplyScalar(q[3] * k); return [q[0] + d.x, q[1] + d.y, q[2] + d.z, 0.0001, 0.0001]; };
      if (a[3] > 0.002) rings.unshift(ext(a, rings[1], 0.35));
      if (z[3] > 0.002) rings.push(ext(z, rings[rings.length - 2], 0.35));
    }
    return this.loft(rings, { nu: 8, gu: 0, gv: 0, ...o });
  }

  ball(c, r, o = {}) {
    const q = Array.isArray(r) ? r : [r, r, r];
    return this.sheet((u, v, out) => {
      const t = (v - 0.5) * Math.PI, a = u * TAU;
      out.set(c[0] + Math.cos(a) * Math.cos(t) * q[0], c[1] + Math.sin(t) * q[1], c[2] + Math.sin(a) * Math.cos(t) * q[2]);
    }, { nu: 14, nv: 9, gu: 6, gv: 4, ...o, closed: true });
  }

  /** Surface of revolution around y from [radius, y] points. hard: crisp corners at every point. */
  lathe(prof, o = {}) {
    const g = (i, u, out, c) => out.set((c?.[0] ?? 0) + Math.cos(u * TAU) * prof[i][0], (c?.[1] ?? 0) + prof[i][1], (c?.[2] ?? 0) + Math.sin(u * TAU) * prof[i][0]);
    const q = new THREE.Vector3(), q2 = new THREE.Vector3(), arc = o.arc ?? 1, u0 = o.u0 ?? 0;
    if (o.hard) {
      for (let i = 0; i < prof.length - 1; i++) this.sheet((u, v, out) => { g(i, u0 + u * arc, q, o.c); g(i + 1, u0 + u * arc, q2, o.c); out.lerpVectors(q, q2, v); }, { nu: 16, gu: 8, ...o, nv: 1, gv: 1, closed: arc === 1 });
      return this;
    }
    const L = prof.length - 1, sub = o.sub ?? 2;
    return this.sheet((u, v, out) => {
      const t = v * L, i = Math.min(L - 1, Math.floor(t)), x = t - i, P = (n) => prof[clamp(n, 0, L)];
      const r = Math.max(0, cr(P(i - 1)[0], P(i)[0], P(i + 1)[0], P(i + 2)[0], x)), y = cr(P(i - 1)[1], P(i)[1], P(i + 1)[1], P(i + 2)[1], x), a = (u0 + u * arc) * TAU;
      out.set((o.c?.[0] ?? 0) + Math.cos(a) * r, (o.c?.[1] ?? 0) + y, (o.c?.[2] ?? 0) + Math.sin(a) * r);
    }, { nu: 16, gu: 8, gv: L, ...o, nv: L * sub, closed: arc === 1 });
  }

  ring(c, R, r, o = {}) { // torus around y
    return this.sheet((u, v, out) => {
      const a = v * TAU * (o.arc ?? 1) + (o.a0 ?? 0), b = u * TAU;
      const k = R + Math.cos(b) * r; out.set(c[0] + Math.cos(a) * k, c[1] + Math.sin(b) * r * (o.tall ?? 1), c[2] + Math.sin(a) * k);
    }, { nu: 6, nv: 28, gu: 0, gv: 0, ...o, closed: true, flip: true });
  }

  /** Box with g = [x, y, z] line counts. taper scales the top face. */
  box(c, d, o = {}) {
    const [w, h, l] = d.map((x) => x / 2), g = o.g ?? [1, 1, 1], tp = o.taper ?? 1;
    const ctr = new THREE.Vector3(...c).applyMatrix4(this.m), hullN = (p) => _n.subVectors(p, ctr).normalize();
    const F = [[[1, 0, 0], [0, 0, 1], [0, 1, 0], g[2], g[1]], [[-1, 0, 0], [0, 0, -1], [0, 1, 0], g[2], g[1]], [[0, 0, 1], [-1, 0, 0], [0, 1, 0], g[0], g[1]], [[0, 0, -1], [1, 0, 0], [0, 1, 0], g[0], g[1]], [[0, 1, 0], [1, 0, 0], [0, 0, 1], g[0], g[2]], [[0, -1, 0], [-1, 0, 0], [0, 0, 1], g[0], g[2]]];
    for (const [n, a, b, ga, gb] of F) {
      if (o.skip?.includes(n[1] ? (n[1] > 0 ? 'top' : 'bottom') : '-')) continue;
      this.sheet((u, v, out) => {
        const x = n[0] + a[0] * (u * 2 - 1) + b[0] * (v * 2 - 1), y = n[1] + a[1] * (u * 2 - 1) + b[1] * (v * 2 - 1), z = n[2] + a[2] * (u * 2 - 1) + b[2] * (v * 2 - 1);
        const k = y > 0 ? tp : 1; out.set(c[0] + x * w * k, c[1] + y * h, c[2] + z * l * k);
      }, { ...o, nu: 1, nv: 1, gu: ga, gv: gb, hullN });
    }
    return this;
  }

  /** A flat polygon in the XY plane with thickness d along z and a bevelled rim: blades, plates, fins. */
  plate(pts, d, o = {}) {
    o = { ...this.def, bevel: 0.25, ...o };
    const n = pts.length; let area = 0;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area < 0 ? [...pts].reverse() : pts, nr = [];
    let span = 0; for (const p of P) for (const q of P) span = Math.max(span, Math.hypot(p[0] - q[0], p[1] - q[1]));
    for (let i = 0; i < n; i++) {
      const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n];
      let x1 = b[1] - a[1], y1 = a[0] - b[0], x2 = c[1] - b[1], y2 = b[0] - c[0]; const l1 = Math.hypot(x1, y1) || 1, l2 = Math.hypot(x2, y2) || 1;
      let x = x1 / l1 + x2 / l2, y = y1 / l1 + y2 / l2; const l = Math.hypot(x, y) || 1; nr.push([x / l, y / l]);
    }
    const inset = Math.min(o.inset ?? span * 0.05, span * 0.2), In = P.map((p, i) => [p[0] - nr[i][0] * inset, p[1] - nr[i][1] * inset]);
    const tris = THREE.ShapeUtils.triangulateShape(In.map((p) => new THREE.Vector2(...p)), []);
    const wf = this._weights(o.w), c = new THREE.Color(o.color), nm = new THREE.Matrix3().getNormalMatrix(this.m), rev = this.flip, z0 = (d / 2) * o.bevel, z1 = d / 2;
    const put = (x, y, z, nx, ny, nz, gy, hull) => { _a.set(x, y, z).applyMatrix4(this.m); _b.set(nx, ny, nz).applyMatrix3(nm).normalize(); return this._vert(_a, _b, 0.5, gy, c, o.fill, o.line, o.glow, hull, wf ? wf(_a) : null, -1, -1); };
    const tri = (a, b, e) => (rev ? this.idx.push(a, e, b) : this.idx.push(a, b, e));
    for (const s of [1, -1]) {
      const rim = P.map((p, i) => put(p[0], p[1], s * z0, nr[i][0] * 0.7, nr[i][1] * 0.7, s * 0.7, 0, 0)), inn = In.map((p, i) => put(p[0], p[1], s * z1, nr[i][0] * 0.4, nr[i][1] * 0.4, s, 1, 0)), cap = In.map((p) => put(p[0], p[1], s * z1, 0, 0, s, 0.5, 0));
      for (let i = 0; i < n; i++) { const k = (i + 1) % n; if (s > 0) { tri(rim[i], rim[k], inn[i]); tri(inn[i], rim[k], inn[k]); } else { tri(rim[i], inn[i], rim[k]); tri(inn[i], inn[k], rim[k]); } }
      for (const [a, b, e] of tris) (s > 0 ? tri(cap[a], cap[b], cap[e]) : tri(cap[a], cap[e], cap[b]));
    }
    if (o.outline) {
      const H = o.outline === true ? 1 : o.outline, up = P.map((p, i) => put(p[0], p[1], z1, nr[i][0], nr[i][1], 0.4, 0.5, H)), dn = P.map((p, i) => put(p[0], p[1], -z1, nr[i][0], nr[i][1], -0.4, 0.5, H));
      for (let i = 0; i < n; i++) { const k = (i + 1) % n; tri(up[i], up[k], dn[i]); tri(up[k], dn[k], dn[i]); }
      for (const [a, b, e] of tris) { tri(up[a], up[e], up[b]); tri(dn[a], dn[b], dn[e]); }
    }
    return this;
  }

  /** A thin glowing line through points. */
  wire(pts, r, o = {}) { return this.tube(pts, r, { nu: 4, sub: 2, outline: false, glow: 0.8, fill: 0, line: 0, cap: false, ...o }); }

  geometry() {
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    F('position', this.pos, 3); F('normal', this.nor, 3); F('grid', this.grid, 2); F('tint', this.col, 3); F('aux', this.aux, 4); F('fuv', this.fuv, 2);
    if (this.bones) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); F('skinWeight', this.sw, 4); }
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}
