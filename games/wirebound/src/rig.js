// Wireframe rendering core.
//
// Everything in the game is drawn as neon edges over a dark fill, like a glowing wire model.
// A "part" is a primitive (box, sphere, cone...) turned into two flat arrays: its edges (line
// segments) and its triangles (for the dark fill that hides the lines behind it).
//
// Moving things (characters, weapons, projectiles, effects) are "rigs": a few bones (plain
// Object3Ds) with parts attached. Each frame DynBatch transforms every visible rig's parts on the
// CPU and writes them into ONE line buffer and ONE fill buffer, so all characters together cost
// two draw calls. Static scenery goes into a StaticBatch once per level, also two draw calls.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/** sRGB hex/string → linear [r, g, b] (what the shaders want). */
export function rgb(color, mul = 1) {
  _c.set(color);
  return [_c.r * mul, _c.g * mul, _c.b * mul];
}

// ------------------------------------------------------------------ primitive shapes
export const S = {
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  sphere: (r, ws = 8, hs = 6, phiStart, phiLen, thStart, thLen) => new THREE.SphereGeometry(r, ws, hs, phiStart, phiLen, thStart, thLen),
  cyl: (rt, rb, h, rs = 8, hs = 1, open = false) => new THREE.CylinderGeometry(rt, rb, h, rs, hs, open),
  cone: (r, h, rs = 6) => new THREE.ConeGeometry(r, h, rs),
  ico: (r, d = 0) => new THREE.IcosahedronGeometry(r, d),
  oct: (r) => new THREE.OctahedronGeometry(r, 0),
  torus: (R, r, rs = 6, ts = 16, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, rs, ts, arc),
  lathe: (pts, segs = 10) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs),
  /** Flat outline extruded along z (blades, hearts, bolts). pts = [[x, y], ...] */
  extrude: (pts, depth = 0.05) => {
    const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
    g.translate(0, 0, -depth / 2);
    return g;
  },
  shape: (shape, depth = 0.05) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 });
    g.translate(0, 0, -depth / 2);
    return g;
  },
};

/** Move/rotate/scale a geometry in place. p = [x,y,z], r = [rx,ry,rz] radians, s = number|[x,y,z]. */
export function tf(geo, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  _e.set(r[0], r[1], r[2]);
  _q.setFromEuler(_e);
  if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
  _p.set(p[0], p[1], p[2]);
  geo.applyMatrix4(_m.compose(_p, _q, _s));
  return geo;
}

/** Randomly push vertices of a geometry (rocks, crystals). Keeps shared vertices together. */
export function jitter(geo, amount, rand = Math.random) {
  const pos = geo.attributes.position;
  const seen = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let d = seen.get(key);
    if (!d) { d = [(rand() - 0.5) * amount, (rand() - 0.5) * amount, (rand() - 0.5) * amount]; seen.set(key, d); }
    pos.setXYZ(i, pos.getX(i) + d[0], pos.getY(i) + d[1], pos.getZ(i) + d[2]);
  }
  pos.needsUpdate = true;
  return geo;
}

/** Edges + triangles of a geometry as flat Float32Arrays. Disposes the geometry. */
export function toPart(geo, edgeAngle = 12) {
  // mergeVertices-free edge pass: EdgesGeometry hashes positions itself, so seams are handled.
  const edges = new THREE.EdgesGeometry(geo, edgeAngle);
  const lines = new Float32Array(edges.attributes.position.array);
  const ng = geo.index ? geo.toNonIndexed() : geo;
  const tris = new Float32Array(ng.attributes.position.array);
  edges.dispose();
  if (ng !== geo) ng.dispose();
  geo.dispose();
  return { lines, tris };
}

// ------------------------------------------------------------------ models (templates) and rigs
/**
 * Builds a model template: bones (name, parent, rest position) and parts attached to bones.
 * Templates are built once per model type; rigs (instances) only copy the bones.
 */
export class ModelBuilder {
  constructor() {
    this.bones = [];
    this.index = new Map();
    this.parts = [];
    this.meta = {};
  }

  bone(name, parent = null, x = 0, y = 0, z = 0) {
    this.index.set(name, this.bones.length);
    this.bones.push({ name, parent: parent == null ? -1 : this.index.get(parent), pos: [x, y, z] });
    return this;
  }

  /**
   * Attach a shape to a bone. opts.fill = fill brightness relative to the line color (0 = no fill),
   * opts.edge = edge threshold angle in degrees (low shows more facets).
   */
  part(boneName, geo, color, { fill = 0.14, edge = 12, lines = true } = {}) {
    const bone = this.index.get(boneName);
    if (bone === undefined) throw new Error(`no bone ${boneName}`);
    const { lines: L, tris: T } = toPart(geo, edge);
    const c = rgb(color);
    const fc = rgb(color, fill);
    this.parts.push({ bone, lines: lines ? L : new Float32Array(0), tris: fill > 0 ? T : new Float32Array(0), color: c, fillColor: fc, group: 0 });
    return this;
  }

  /** Raw line segments (pairs of points) on a bone, e.g. bowstrings, clock hands, decals. */
  segs(boneName, flat, color) {
    this.parts.push({ bone: this.index.get(boneName), lines: new Float32Array(flat), tris: new Float32Array(0), color: rgb(color), fillColor: [0, 0, 0], group: 0 });
    return this;
  }

  build(meta = {}) {
    let nl = 0, nt = 0;
    for (const p of this.parts) { nl += p.lines.length / 6; nt += p.tris.length / 9; }
    return { bones: this.bones, index: this.index, parts: this.parts, segCount: nl, triCount: nt, meta: { ...this.meta, ...meta } };
  }
}

/** A posable instance of a template. rig.b.<boneName> is the bone Object3D. */
export function instantiate(tpl) {
  const bones = tpl.bones.map((b) => {
    const o = new THREE.Object3D();
    o.position.fromArray(b.pos);
    o.matrixAutoUpdate = true;
    return o;
  });
  tpl.bones.forEach((b, i) => { if (b.parent >= 0) bones[b.parent].add(bones[i]); });
  const b = {};
  tpl.bones.forEach((def, i) => { b[def.name] = bones[i]; });
  return { tpl, bones, b, root: bones[0], trail: null };
}

/** Put every bone back to its rest pose (call before posing each frame). */
export function resetPose(rig) {
  const defs = rig.tpl.bones;
  for (let i = 0; i < rig.bones.length; i++) {
    const o = rig.bones[i];
    o.position.fromArray(defs[i].pos);
    o.rotation.set(0, 0, 0);
    o.scale.set(1, 1, 1);
  }
}

// ------------------------------------------------------------------ dynamic batch (redrawn every frame)
/**
 * One line buffer + one fill buffer, refilled every frame.
 * fat = true uses LineSegments2 (screen-space thick lines), else 1 px GL lines.
 */
export class DynBatch {
  constructor(scene, { maxSegs = 40000, maxTris = 40000, fat = true, linewidth = 2 } = {}) {
    this.fat = fat;
    this.maxSegs = maxSegs;
    this.maxTris = maxTris;
    this.lp = new Float32Array(maxSegs * 6);
    this.lc = new Float32Array(maxSegs * 6);
    if (fat) {
      this.lineGeo = new LineSegmentsGeometry();
      this.lineGeo.setPositions(this.lp);
      this.lineGeo.setColors(this.lc);
      this.posBuf = this.lineGeo.attributes.instanceStart.data;
      this.colBuf = this.lineGeo.attributes.instanceColorStart.data;
      this.posBuf.setUsage(THREE.DynamicDrawUsage);
      this.colBuf.setUsage(THREE.DynamicDrawUsage);
      this.lineMat = new LineMaterial({ vertexColors: true, linewidth, worldUnits: false, fog: true });
      this.lines = new LineSegments2(this.lineGeo, this.lineMat);
    } else {
      this.lineGeo = new THREE.BufferGeometry();
      this.posBuf = new THREE.BufferAttribute(this.lp, 3).setUsage(THREE.DynamicDrawUsage);
      this.colBuf = new THREE.BufferAttribute(this.lc, 3).setUsage(THREE.DynamicDrawUsage);
      this.lineGeo.setAttribute('position', this.posBuf);
      this.lineGeo.setAttribute('color', this.colBuf);
      this.lineMat = new THREE.LineBasicMaterial({ vertexColors: true, fog: true });
      this.lines = new THREE.LineSegments(this.lineGeo, this.lineMat);
    }
    this.lines.frustumCulled = false;

    this.fp = new Float32Array(maxTris * 9);
    this.fc = new Float32Array(maxTris * 9);
    this.fillGeo = new THREE.BufferGeometry();
    this.fPos = new THREE.BufferAttribute(this.fp, 3).setUsage(THREE.DynamicDrawUsage);
    this.fCol = new THREE.BufferAttribute(this.fc, 3).setUsage(THREE.DynamicDrawUsage);
    this.fillGeo.setAttribute('position', this.fPos);
    this.fillGeo.setAttribute('color', this.fCol);
    this.fillMat = new THREE.MeshBasicMaterial({
      vertexColors: true, side: THREE.DoubleSide, fog: true,
      polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
    });
    this.fill = new THREE.Mesh(this.fillGeo, this.fillMat);
    this.fill.frustumCulled = false;
    // fills first, then lines on top of them
    this.fill.renderOrder = 1;
    this.lines.renderOrder = 2;
    scene.add(this.fill, this.lines);
    this.nSeg = 0;
    this.nTri = 0;
  }

  setResolution(w, h) { if (this.fat) this.lineMat.resolution.set(w, h); }

  begin() { this.nSeg = 0; this.nTri = 0; }

  seg(ax, ay, az, bx, by, bz, r, g, b, r2 = r, g2 = g, b2 = b) {
    if (this.nSeg >= this.maxSegs) return;
    const i = this.nSeg++ * 6, P = this.lp, C = this.lc;
    P[i] = ax; P[i + 1] = ay; P[i + 2] = az; P[i + 3] = bx; P[i + 4] = by; P[i + 5] = bz;
    C[i] = r; C[i + 1] = g; C[i + 2] = b; C[i + 3] = r2; C[i + 4] = g2; C[i + 5] = b2;
  }

  tri(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b) {
    if (this.nTri >= this.maxTris) return;
    const i = this.nTri++ * 9, P = this.fp, C = this.fc;
    P[i] = ax; P[i + 1] = ay; P[i + 2] = az; P[i + 3] = bx; P[i + 4] = by; P[i + 5] = bz;
    P[i + 6] = cx; P[i + 7] = cy; P[i + 8] = cz;
    C[i] = C[i + 3] = C[i + 6] = r; C[i + 1] = C[i + 4] = C[i + 7] = g; C[i + 2] = C[i + 5] = C[i + 8] = b;
  }

  /** Flat circle (ring of segments) in the xz plane (ground marks) or xy plane (vertical). */
  ring(x, y, z, radius, n, r, g, b, vertical = false, a0 = 0, a1 = Math.PI * 2) {
    const step = (a1 - a0) / n;
    for (let i = 0; i < n; i++) {
      const t0 = a0 + i * step, t1 = t0 + step;
      if (vertical) this.seg(x + Math.cos(t0) * radius, y + Math.sin(t0) * radius, z, x + Math.cos(t1) * radius, y + Math.sin(t1) * radius, z, r, g, b);
      else this.seg(x + Math.cos(t0) * radius, y, z + Math.sin(t0) * radius, x + Math.cos(t1) * radius, y, z + Math.sin(t1) * radius, r, g, b);
    }
  }

  /** Filled flat disc on the ground (blob shadows, warning areas). */
  disc(x, y, z, rx, rz, n, r, g, b) {
    const step = (Math.PI * 2) / n;
    for (let i = 0; i < n; i++) {
      const t0 = i * step, t1 = t0 + step;
      this.tri(x, y, z, x + Math.cos(t0) * rx, y, z + Math.sin(t0) * rz, x + Math.cos(t1) * rx, y, z + Math.sin(t1) * rz, r, g, b);
    }
  }

  /** Write a posed rig. flash 0..1 blends lines toward white; dim 0..1 scales brightness. */
  rig(rig, flash = 0, dim = 1, tint = null) {
    rig.root.updateMatrixWorld(true);
    const parts = rig.tpl.parts, bones = rig.bones;
    for (let pi = 0; pi < parts.length; pi++) {
      const part = parts[pi];
      const e = bones[part.bone].matrixWorld.elements;
      let cr = part.color[0], cg = part.color[1], cb = part.color[2];
      if (tint) { cr = tint[0]; cg = tint[1]; cb = tint[2]; }
      cr = (cr + (1 - cr) * flash) * dim; cg = (cg + (1 - cg) * flash) * dim; cb = (cb + (1 - cb) * flash) * dim;
      const L = part.lines;
      if (L.length) {
        const n = L.length / 6;
        if (this.nSeg + n > this.maxSegs) return;
        const P = this.lp, C = this.lc;
        let o = this.nSeg * 6;
        for (let i = 0; i < L.length; i += 3, o += 3) {
          const x = L[i], y = L[i + 1], z = L[i + 2];
          P[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
          P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          C[o] = cr; C[o + 1] = cg; C[o + 2] = cb;
        }
        this.nSeg += n;
      }
      const T = part.tris;
      if (T.length) {
        const n = T.length / 9;
        if (this.nTri + n > this.maxTris) continue;
        const fr = part.fillColor[0] * dim, fg = part.fillColor[1] * dim, fb = part.fillColor[2] * dim;
        const P = this.fp, C = this.fc;
        let o = this.nTri * 9;
        for (let i = 0; i < T.length; i += 3, o += 3) {
          const x = T[i], y = T[i + 1], z = T[i + 2];
          P[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
          P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          C[o] = fr; C[o + 1] = fg; C[o + 2] = fb;
        }
        this.nTri += n;
      }
    }
  }

  end() {
    const ns = this.nSeg, nt = this.nTri;
    if (this.fat) {
      this.lineGeo.instanceCount = ns;
      this.posBuf.clearUpdateRanges(); this.posBuf.addUpdateRange(0, ns * 6); this.posBuf.needsUpdate = true;
      this.colBuf.clearUpdateRanges(); this.colBuf.addUpdateRange(0, ns * 6); this.colBuf.needsUpdate = true;
    } else {
      this.lineGeo.setDrawRange(0, ns * 2);
      this.posBuf.clearUpdateRanges(); this.posBuf.addUpdateRange(0, ns * 6); this.posBuf.needsUpdate = true;
      this.colBuf.clearUpdateRanges(); this.colBuf.addUpdateRange(0, ns * 6); this.colBuf.needsUpdate = true;
    }
    this.fillGeo.setDrawRange(0, nt * 3);
    this.fPos.clearUpdateRanges(); this.fPos.addUpdateRange(0, nt * 9); this.fPos.needsUpdate = true;
    this.fCol.clearUpdateRanges(); this.fCol.addUpdateRange(0, nt * 9); this.fCol.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ static batch (built once per level)
/** Collects scenery parts in world space, then becomes one LineSegments + one Mesh. */
export class StaticBatch {
  constructor() {
    this.lines = [];  // numbers: xyz xyz ...
    this.lcol = [];
    this.tris = [];
    this.tcol = [];
  }

  /** Add a geometry (already placed in world space with tf()). Disposes it. */
  add(geo, color, { fill = 0.1, edge = 12, bright = 1 } = {}) {
    const { lines, tris } = toPart(geo, edge);
    const c = rgb(color, bright);
    for (let i = 0; i < lines.length; i += 3) { this.lines.push(lines[i], lines[i + 1], lines[i + 2]); this.lcol.push(c[0], c[1], c[2]); }
    if (fill > 0) {
      const f = rgb(color, fill);
      for (let i = 0; i < tris.length; i += 3) { this.tris.push(tris[i], tris[i + 1], tris[i + 2]); this.tcol.push(f[0], f[1], f[2]); }
    }
  }

  seg(ax, ay, az, bx, by, bz, color, bright = 1) {
    const c = rgb(color, bright);
    this.lines.push(ax, ay, az, bx, by, bz);
    this.lcol.push(c[0], c[1], c[2], c[0], c[1], c[2]);
  }

  /** Rectangle outline in a vertical plane facing +z (windows, signs). */
  rect(x, y, z, w, h, color, bright = 1) {
    this.seg(x, y, z, x + w, y, z, color, bright);
    this.seg(x + w, y, z, x + w, y + h, z, color, bright);
    this.seg(x + w, y + h, z, x, y + h, z, color, bright);
    this.seg(x, y + h, z, x, y, z, color, bright);
  }

  /** Dark filled quad in a vertical plane facing +z (occluders behind windows, signs). */
  quad(x, y, z, w, h, color, fill = 0.08) {
    const f = rgb(color, fill);
    this.tris.push(x, y, z, x + w, y, z, x + w, y + h, z, x, y, z, x + w, y + h, z, x, y + h, z);
    for (let i = 0; i < 6; i++) this.tcol.push(f[0], f[1], f[2]);
  }

  build(scene) {
    const group = new THREE.Group();
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(this.lines, 3));
    lg.setAttribute('color', new THREE.Float32BufferAttribute(this.lcol, 3));
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, fog: true }));
    lines.renderOrder = 2;
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(this.tris, 3));
    fg.setAttribute('color', new THREE.Float32BufferAttribute(this.tcol, 3));
    const fill = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({
      vertexColors: true, side: THREE.DoubleSide, fog: true,
      polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
    }));
    fill.renderOrder = 1;
    for (const o of [lines, fill]) { o.matrixAutoUpdate = false; o.updateMatrix(); }
    group.add(fill, lines);
    scene.add(group);
    const stats = { segs: this.lines.length / 6, tris: this.tris.length / 9 };
    this.lines = this.lcol = this.tris = this.tcol = null;
    return {
      group, stats,
      dispose() {
        scene.remove(group);
        lg.dispose(); fg.dispose(); lines.material.dispose(); fill.material.dispose();
      },
    };
  }
}
