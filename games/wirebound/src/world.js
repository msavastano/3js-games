// Scenery for the three eras, generated from a seed: neon floor grid, background, mid-ground
// props and a few animated pieces (gears, airships, flying cars). Static pieces are merged into
// one StaticBatch (2 draw calls); animated ones are small rigs drawn into the thin DynBatch.
import * as THREE from 'three';
import { StaticBatch, ModelBuilder, S, tf, jitter, instantiate, resetPose } from './rig.js';
import { CFG } from './config.js';

const PI = Math.PI;

export const THEMES = {
  fantasy: { bg: '#05030f', fog: [28, 110], grid: '#6a3cff', grid2: '#2fd1ff', star: '#bfe6ff' },
  steampunk: { bg: '#0b0503', fog: [26, 100], grid: '#ff9f1c', grid2: '#ff5e3a', star: '#ffd9a8' },
  scifi: { bg: '#03020c', fog: [30, 130], grid: '#ff2bd6', grid2: '#8a5cff', star: '#d8c8ff' },
};

function mulberry(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build the level's scenery. Returns { dispose, ambient, theme }. */
export function buildWorld(scene, level) {
  const theme = THEMES[level.theme];
  const R = mulberry(level.length * 7919 + level.theme.length);
  const rr = (a, b) => a + R() * (b - a);
  const L = level.length;
  const sb = new StaticBatch();
  const sky = new StaticBatch();
  const ambient = [];

  floorGrid(sb, L, theme);
  if (level.theme === 'fantasy') fantasy(sb, sky, ambient, L, R, rr);
  else if (level.theme === 'steampunk') steampunk(sb, sky, ambient, L, R, rr);
  else scifi(sb, sky, ambient, L, R, rr);

  const main = sb.build(scene);
  const skyB = sky.build(scene);
  skyB.group.children.forEach((o) => { o.material.fog = false; });
  const stars = makeStars(scene, L, theme, R);

  scene.background = new THREE.Color(theme.bg);
  scene.fog = new THREE.Fog(theme.bg, theme.fog[0], theme.fog[1]);
  return {
    theme, ambient, stats: main.stats,
    dispose() { main.dispose(); skyB.dispose(); scene.remove(stars); stars.geometry.dispose(); stars.material.dispose(); },
  };
}

// ------------------------------------------------------------------ shared pieces
function floorGrid(sb, L, theme) {
  const x0 = -30, x1 = L + 30, zFar = -60, zNear = 12;
  // dark ground that hides the stars below the horizon
  sb.tris.push(x0, 0, zFar, x1, 0, zFar, x1, 0, zNear, x0, 0, zFar, x1, 0, zNear, x0, 0, zNear);
  const f = new THREE.Color(theme.bg);
  for (let i = 0; i < 6; i++) sb.tcol.push(f.r * 0.6, f.g * 0.6, f.b * 0.6);
  // lines running along the level (constant z): denser near the play band
  for (let z = zFar; z <= zNear; z += z > -10 ? 1.1 : 3) {
    const inBand = z >= CFG.band.zMin - 0.6 && z <= CFG.band.zMax + 0.6;
    sb.seg(x0, 0.01, z, x1, 0.01, z, theme.grid, inBand ? 0.55 : 0.32);
  }
  // lines across (constant x)
  for (let x = Math.floor(x0); x <= x1; x += 2) sb.seg(x, 0.01, zFar, x, 0.01, zNear, theme.grid2, 0.3);
  // play band edges
  sb.seg(x0, 0.02, CFG.band.zMin - 0.55, x1, 0.02, CFG.band.zMin - 0.55, theme.grid2, 0.9);
}

function makeStars(scene, L, theme, R) {
  const n = 900, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = -200 + R() * (L + 400);
    pos[i * 3 + 1] = 8 + R() * 140;
    pos[i * 3 + 2] = -220 - R() * 40;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: theme.star, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 });
  const pts = new THREE.Points(g, m);
  pts.renderOrder = 0;
  scene.add(pts);
  return pts;
}

/** Low-poly mountain range: a vertical sheet with a jagged top, shown as triangle facets. */
function mountains(sb, x0, x1, z, hMin, hMax, color, R, bright = 0.5) {
  const w = x1 - x0, nx = Math.max(8, Math.round(w / 9)), ny = 3;
  const g = new THREE.PlaneGeometry(w, 1, nx, ny);
  const pos = g.attributes.position;
  const peaks = [];
  for (let i = 0; i <= nx; i++) peaks.push(hMin + R() * (hMax - hMin));
  for (let i = 0; i < pos.count; i++) {
    const ix = Math.round(((pos.getX(i) + w / 2) / w) * nx);
    const v = pos.getY(i) + 0.5; // 0..1
    const h = peaks[ix] * v;
    pos.setXYZ(i, pos.getX(i) + (v > 0 && v < 1 ? (R() - 0.5) * 4 : 0), h, (R() - 0.5) * 6 * v);
  }
  g.translate(x0 + w / 2, 0, z);
  sb.add(g, color, { fill: 0.08, edge: 1, bright });
}

// ------------------------------------------------------------------ era 1: Bloomvale (fantasy)
function rose(sb, x, z, s, color, R) {
  const cup = S.sphere(1, 10, 7, 0, PI * 2, 0.45, PI - 0.45);
  sb.add(tf(cup, [x, s * 1.05, z], [0, R() * PI, 0], [s, s * 1.05, s]), color, { fill: 0.14 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + R();
    const petal = S.sphere(0.72, 7, 5, 0, PI * 0.9, 0.5, PI * 0.55);
    sb.add(tf(petal, [x + Math.cos(a) * s * 0.55, s * 0.75, z + Math.sin(a) * s * 0.55], [0, -a + PI / 2, 0.25], s), color, { fill: 0.16 });
  }
  sb.add(tf(S.cyl(0.06 * s, 0.09 * s, s * 0.9, 5), [x, s * 0.2, z]), '#39ff7a', { fill: 0 });
  sb.add(tf(S.sphere(0.5, 6, 3, 0, PI * 2, 0, PI / 2), [x + s * 0.8, 0.05, z + 0.3], [0, R() * PI, 0], [s * 1.4, 0.25, s * 0.6]), '#39ff7a', { fill: 0.1 });
}

function tree(sb, x, z, s, R) {
  sb.add(tf(S.cyl(0.18 * s, 0.3 * s, 3.2 * s, 6, 2), [x, 1.6 * s, z]), '#ff9a3c', { fill: 0.12 });
  for (const [bx, by] of [[-0.6, 0.6], [0.7, 0.9]]) sb.add(tf(S.cyl(0.05 * s, 0.1 * s, 1.2 * s, 5), [x + bx * s * 0.6, (2.4 + by * 0.5) * s, z], [0, 0, -bx * 0.9]), '#ff9a3c', { fill: 0 });
  for (let i = 0; i < 5; i++) {
    const g = jitter(S.ico(1, 1), 0.25, R);
    sb.add(tf(g, [x + (R() - 0.5) * 2.2 * s, (3.6 + R() * 1.4) * s, z + (R() - 0.5) * 1.2 * s], [R(), R(), R()], s * (0.9 + R() * 0.5)), '#39ff7a', { fill: 0.1, edge: 8 });
  }
}

function rock(sb, x, z, s, color, R, yScale = 1.3) {
  const g = jitter(S.ico(1, 1), 0.45, R);
  sb.add(tf(g, [x, s * 0.55 * yScale, z], [R(), R() * PI, R() * 0.3], [s * (1 + R() * 0.4), s * yScale, s * 0.9]), color, { fill: 0.12, edge: 6 });
}

function flower(sb, x, z, color, R) {
  const h = 0.25 + R() * 0.35;
  sb.seg(x, 0, z, x + (R() - 0.5) * 0.1, h, z, '#39ff7a', 0.8);
  const kind = R();
  if (kind < 0.5) sb.add(tf(S.cyl(0.11, 0.03, 0.12, 5, 1, true), [x, h + 0.05, z]), color, { fill: 0 });
  else sb.add(tf(S.cone(0.07, 0.18, 4), [x, h + 0.08, z]), color, { fill: 0 });
}

function castle(sb, cx, z) {
  const col = '#c46bff';
  sb.add(tf(S.box(26, 8, 2), [cx, 4, z]), col, { fill: 0.08, bright: 0.7 });
  for (const [dx, h] of [[-13, 15], [-5, 20], [5, 17], [13, 14], [0, 26]]) {
    sb.add(tf(S.cyl(2, 2.2, h, 8, 1), [cx + dx, h / 2, z]), col, { fill: 0.08, bright: 0.7 });
    sb.add(tf(S.cone(2.7, 5, 8), [cx + dx, h + 2.5, z]), '#ff4fd8', { fill: 0.08, bright: 0.7 });
    sb.rect(cx + dx - 0.4, h - 4, z + 2.1, 0.8, 1.6, '#ffe95a', 0.8);
  }
}

function fantasy(sb, sky, ambient, L, R, rr) {
  mountains(sb, -60, L + 60, -85, 7, 17, '#2fb8ff', R, 0.4);
  mountains(sb, -40, L + 40, -58, 3, 8, '#1f7aff', R, 0.35);
  castle(sb, L * 0.62, -46);
  for (let x = -10; x < L + 20; x += rr(10, 17)) rose(sb, x, rr(-19, -11), rr(1.3, 2.3), R() < 0.8 ? '#ff2a55' : '#ff4fd8', R);
  for (let x = 0; x < L + 20; x += rr(20, 32)) tree(sb, x, rr(-28, -20), rr(1.2, 1.7), R);
  for (let x = -5; x < L + 10; x += rr(24, 38)) rock(sb, x, rr(-16, -12), rr(1.0, 1.8), R() < 0.5 ? '#9b5cff' : '#ff9a4d', R);
  for (let x = 30; x < L; x += rr(50, 70)) rock(sb, x, rr(-30, -24), rr(3, 5), '#9b5cff', R, 1.6);
  // flowers along the far edge of the path, and lily caps in clusters
  const cols = ['#ffe14d', '#ff2a55', '#2fe0ff', '#ff9a4d'];
  for (let x = -10; x < L + 10; x += rr(0.35, 0.9)) flower(sb, x, rr(-6.4, -4.9), cols[Math.floor(R() * cols.length)], R);
  for (let x = 0; x < L; x += rr(5, 11)) flower(sb, x, rr(3.2, 4.4), cols[Math.floor(R() * cols.length)], R);
  for (let x = 3; x < L; x += rr(14, 22)) {
    for (let i = 0; i < 6; i++) sb.add(tf(S.cyl(0.35, 0.35, 0.04, 8), [x + rr(-1.5, 1.5), rr(0.25, 0.6), rr(-7.5, -6)]), '#2fe0ff', { fill: 0.1, bright: 0.8 });
  }
  // a few giant bulbs in the foreground, low enough to stay out of the fight
  for (let x = 15; x < L; x += rr(45, 70)) rose(sb, x, rr(7.5, 8.5), rr(0.5, 0.65), '#ff2a55', R);
  // moon
  sky.add(tf(S.sphere(9, 14, 10), [L * 0.4, 52, -170]), '#ffe9a8', { fill: 0.06, bright: 0.55 });
  sky.add(tf(S.torus(10.5, 0.08, 3, 40), [L * 0.4, 52, -170]), '#ffe9a8', { fill: 0, bright: 0.35 });
  // fireflies drifting over the flowers
  ambient.push(fireflies(L, R));
}

function fireflies(L, R) {
  const B = new ModelBuilder().bone('root');
  const pts = [];
  for (let i = 0; i < 70; i++) pts.push([R() * L, 0.6 + R() * 3, -4.5 - R() * 5, R() * 6]);
  const flat = [];
  for (const [x, y, z] of pts) flat.push(x, y, z, x, y + 0.08, z);
  B.segs('root', flat, '#e6ff9a');
  const tpl = B.build();
  const rig = instantiate(tpl);
  return { x: L / 2, wide: true, rig, update(t) { rig.root.position.set(Math.sin(t * 0.3) * 0.4, Math.sin(t * 0.7) * 0.25, 0); } };
}

// ------------------------------------------------------------------ era 2: Cogsmoke Yard (steampunk)
function gearTemplate(r, teeth, color) {
  const B = new ModelBuilder().bone('root');
  B.part('root', tf(S.cyl(r, r, 0.3, teeth * 2, 1, false), [0, 0, 0], [PI / 2, 0, 0]), color, { fill: 0.1 });
  B.part('root', tf(S.cyl(r * 0.25, r * 0.25, 0.4, 8), [0, 0, 0], [PI / 2, 0, 0]), color, { fill: 0.15 });
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * PI * 2;
    B.part('root', tf(S.box(r * 0.22, r * 0.2, 0.3), [Math.cos(a) * (r + r * 0.09), Math.sin(a) * (r + r * 0.09), 0], [0, 0, a]), color, { fill: 0 });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2;
    B.segs('root', [Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25, 0.16, Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85, 0.16], color);
  }
  return B.build();
}

function building(sb, x, z, w, h, d, col, win, R) {
  sb.add(tf(S.box(w, h, d), [x, h / 2, z]), col, { fill: 0.07, bright: 0.75 });
  // pitched roof
  sb.add(tf(S.cyl(0, w * 0.72, h * 0.18, 4, 1), [x, h + h * 0.09, z], [0, PI / 4, 0], [1, 1, d / w]), col, { fill: 0.07, bright: 0.75 });
  // windows: rows of lit rectangles on the front face
  const cols = Math.max(2, Math.floor(w / 1.8)), rows = Math.max(2, Math.floor(h / 2.6));
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if (R() < 0.25) continue;
    const wx = x - w / 2 + (i + 0.5) * (w / cols) - 0.35, wy = 1.6 + j * 2.6;
    if (wy + 1.2 > h) continue;
    sb.rect(wx, wy, z + d / 2 + 0.02, 0.7, 1.1, win, R() < 0.3 ? 1 : 0.55);
  }
}

function steampunk(sb, sky, ambient, L, R, rr) {
  mountains(sb, -60, L + 60, -90, 10, 18, '#8a3a1c', R, 0.4); // slag heaps
  for (let x = -20; x < L + 30; x += rr(8, 14)) building(sb, x, rr(-30, -20), rr(6, 11), rr(9, 20), 5, R() < 0.5 ? '#ff6a3d' : '#d9a33a', '#ffb000', R);
  for (let x = -10; x < L + 20; x += rr(16, 26)) {
    const h = rr(18, 28), z = rr(-38, -30);
    sb.add(tf(S.cyl(1.1, 1.5, h, 10, 3), [x, h / 2, z]), '#ff6a3d', { fill: 0.07, bright: 0.7 });
    sb.add(tf(S.torus(1.25, 0.12, 4, 14), [x, h - 0.8, z], [PI / 2, 0, 0]), '#ffd36e', { fill: 0, bright: 0.8 });
    ambient.push(smoke(x, h, z, R));
  }
  // clock tower
  const cx = L * 0.47;
  sb.add(tf(S.box(7, 34, 6), [cx, 17, -40]), '#d9a33a', { fill: 0.07, bright: 0.75 });
  sb.add(tf(S.cone(6, 9, 4), [cx, 38.5, -40], [0, PI / 4, 0]), '#ff6a3d', { fill: 0.07, bright: 0.75 });
  sb.add(tf(S.torus(2.6, 0.15, 4, 28), [cx, 28, -36.9]), '#ffe9a8', { fill: 0, bright: 1 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; sb.seg(cx + Math.cos(a) * 2.1, 28 + Math.sin(a) * 2.1, -36.8, cx + Math.cos(a) * 2.4, 28 + Math.sin(a) * 2.4, -36.8, '#ffe9a8'); }
  ambient.push(clockHands(cx, 28, -36.7));
  // gears on a factory wall behind the path
  sb.add(tf(S.box(L + 60, 6, 0.5), [L / 2, 3, -13]), '#5a2a14', { fill: 0.08, bright: 0.6 });
  for (let x = 6; x < L; x += rr(18, 28)) {
    const r1 = rr(1.6, 2.6), r2 = r1 * rr(0.5, 0.7);
    const g1 = gearTemplate(r1, Math.round(r1 * 6), '#ffd36e'), g2 = gearTemplate(r2, Math.round(r2 * 6), '#ff9f1c');
    const y = rr(3, 4.2);
    ambient.push(spinner(g1, x, y, -12.6, 0.5));
    ambient.push(spinner(g2, x + r1 + r2 * 1.05, y - r1 * 0.4, -12.5, -0.5 * (r1 / r2)));
  }
  // pipes along the far edge of the path
  for (const y of [0.7, 1.6]) sb.add(tf(S.cyl(0.18, 0.18, L + 60, 8, 1), [L / 2, y, -6.6], [0, 0, PI / 2]), '#19e3c2', { fill: 0.1, bright: 0.8 });
  for (let x = -10; x < L + 20; x += 4) sb.add(tf(S.torus(0.24, 0.05, 4, 10), [x, 0.7, -6.6], [0, PI / 2, 0]), '#19e3c2', { fill: 0, bright: 0.8 });
  for (let x = 8; x < L; x += rr(10, 18)) {
    sb.add(tf(S.cyl(0.15, 0.15, 6, 8, 1), [x, 3.6, -6.6]), '#19e3c2', { fill: 0.1, bright: 0.7 });
    sb.add(tf(S.torus(0.3, 0.06, 4, 10), [x, 4.0, -6.35]), '#ff5e3a', { fill: 0, bright: 0.9 });
  }
  // gas lamps
  for (let x = 4; x < L; x += rr(12, 17)) {
    sb.add(tf(S.cyl(0.06, 0.1, 3.4, 6), [x, 1.7, -5.3]), '#ffd36e', { fill: 0, bright: 0.8 });
    sb.add(tf(S.cyl(0.18, 0.28, 0.5, 6), [x, 3.6, -5.3]), '#ffb000', { fill: 0.4, bright: 1 });
    sb.add(tf(S.cone(0.32, 0.3, 6), [x, 4.0, -5.3]), '#ffd36e', { fill: 0.1, bright: 0.9 });
  }
  // rail track
  for (const z of [-8.1, -9.0]) sb.seg(-30, 0.05, z, L + 30, 0.05, z, '#ffd36e', 0.6);
  for (let x = -30; x < L + 30; x += 1.2) sb.seg(x, 0.04, -7.8, x, 0.04, -9.3, '#ff5e3a', 0.4);
  // front crates and a lamp, low in the foreground
  for (let x = 20; x < L; x += rr(36, 52)) sb.add(tf(S.box(1.4, 1.0, 1.4), [x, 0.5, rr(7.5, 9)], [0, R(), 0]), '#d9a066', { fill: 0.1 });
  // smoggy sun and the airship
  sky.add(tf(S.sphere(12, 14, 10), [L * 0.3, 40, -180]), '#ff6a3d', { fill: 0.05, bright: 0.45 });
  ambient.push(airship(L));
}

function spinner(tpl, x, y, z, speed) {
  const rig = instantiate(tpl);
  return { x, rig, update(t) { resetPose(rig); rig.root.position.set(x, y, z); rig.root.rotation.z = t * speed; } };
}

function clockHands(x, y, z) {
  const B = new ModelBuilder().bone('root').bone('h', 'root').bone('m', 'root');
  B.segs('h', [0, 0, 0, 0, 1.3, 0], '#ffffff');
  B.segs('m', [0, 0, 0, 0, 2.0, 0], '#ffffff');
  const rig = instantiate(B.build());
  return { x, rig, update(t) { resetPose(rig); rig.root.position.set(x, y, z); rig.b.m.rotation.z = -t * 0.5; rig.b.h.rotation.z = -t * 0.04; } };
}

function smoke(x, h, z, R) {
  const B = new ModelBuilder().bone('root');
  for (let i = 0; i < 4; i++) B.bone(`p${i}`, 'root');
  for (let i = 0; i < 4; i++) B.part(`p${i}`, tf(S.torus(1, 0.05, 3, 12), [0, 0, 0], [PI / 2, 0, 0]), '#a08070', { fill: 0 });
  const rig = instantiate(B.build());
  const off = R() * 10;
  return {
    x, rig,
    update(t) {
      resetPose(rig); rig.root.position.set(x, h, z);
      for (let i = 0; i < 4; i++) {
        const k = ((t * 0.25 + off + i / 4) % 1);
        const p = rig.b[`p${i}`];
        p.position.set(k * 2.5, k * 9, 0);
        p.scale.setScalar(0.9 + k * 2.6);
      }
    },
  };
}

function airship(L) {
  const B = new ModelBuilder().bone('root').bone('prop', 'root', -7.4, -0.2, 0);
  B.part('root', tf(S.sphere(1, 14, 8), [0, 0, 0], [0, 0, 0], [7, 2.4, 2.4]), '#ffd36e', { fill: 0.08 });
  B.part('root', tf(S.box(4, 1, 1.2), [0, -2.9, 0]), '#ff6a3d', { fill: 0.1 });
  for (const s of [-1, 1]) B.part('root', tf(S.box(1.6, 0.05, 1.4), [-6, 0, s * 1.6]), '#ffd36e', { fill: 0 });
  B.part('root', tf(S.box(1.6, 1.8, 0.05), [-6.2, 1.2, 0]), '#ffd36e', { fill: 0 });
  B.segs('root', [-2, -2.4, 0, -1, -1.6, 0, 2, -2.4, 0, 1, -1.6, 0], '#ffd36e');
  B.part('prop', tf(S.box(0.05, 2.2, 0.2), [0, 0, 0]), '#ffffff', { fill: 0 });
  const rig = instantiate(B.build());
  return { x: 0, wide: true, rig, update(t) { resetPose(rig); rig.root.position.set(((t * 1.6) % (L + 120)) - 60, 24, -48); rig.b.prop.rotation.x = t * 12; } };
}

// ------------------------------------------------------------------ era 3: Neon Spire (sci-fi)
function tower(sb, x, z, w, h, d, col, accent, R) {
  sb.add(tf(S.box(w, h, d), [x, h / 2, z]), col, { fill: 0.06, bright: 0.7 });
  for (let y = 3; y < h - 1; y += 2.2) {
    if (R() < 0.3) continue;
    const lit = R();
    sb.seg(x - w / 2 + 0.4, y, z + d / 2 + 0.02, x + w / 2 - 0.4, y, z + d / 2 + 0.02, lit < 0.15 ? accent : col, lit < 0.15 ? 0.9 : 0.4);
  }
  if (R() < 0.6) sb.add(tf(S.cyl(0.05, 0.12, h * 0.15, 4), [x + (R() - 0.5) * w * 0.5, h + h * 0.075, z]), accent, { fill: 0, bright: 0.8 });
  if (R() < 0.35) sb.add(tf(S.cone(w * 0.6, h * 0.12, 4), [x, h + h * 0.06, z], [0, PI / 4, 0]), col, { fill: 0.06, bright: 0.7 });
  if (R() < 0.3) { // holo billboard
    const bw = w * 0.8, bh = Math.min(4, h * 0.2), by = h * (0.4 + R() * 0.3);
    sb.quad(x - bw / 2, by, z + d / 2 + 0.05, bw, bh, accent, 0.06);
    sb.rect(x - bw / 2, by, z + d / 2 + 0.06, bw, bh, accent, 1);
    sb.add(tf(S.cyl(bh * 0.3, bh * 0.3, 0.02, 3), [x, by + bh / 2, z + d / 2 + 0.07], [PI / 2, 0, R()]), accent, { fill: 0, bright: 1 });
  }
}

function scifi(sb, sky, ambient, L, R, rr) {
  const cols = ['#8a5cff', '#ff2bd6', '#5b3cff'], acc = ['#ffe600', '#3dffb0', '#ff2bd6'];
  for (let x = -40; x < L + 50; x += rr(10, 18)) tower(sb, x, rr(-75, -55), rr(8, 14), rr(40, 80), 8, cols[Math.floor(R() * 3)], acc[Math.floor(R() * 3)], R);
  for (let x = -30; x < L + 40; x += rr(8, 13)) tower(sb, x, rr(-40, -24), rr(5, 9), rr(16, 40), 6, cols[Math.floor(R() * 3)], acc[Math.floor(R() * 3)], R);
  // skyway edge: rail with posts behind the path, and a low rail in front
  for (const y of [1.0, 1.5]) sb.seg(-30, y, -5.6, L + 30, y, -5.6, '#3dffb0', 0.8);
  for (let x = -30; x < L + 30; x += 2) sb.seg(x, 0, -5.6, x, 1.5, -5.6, '#3dffb0', 0.5);
  sb.seg(-30, 0.5, 6.5, L + 30, 0.5, 6.5, '#ff2bd6', 0.6);
  for (let x = -30; x < L + 30; x += 3) sb.seg(x, 0, 6.5, x, 0.5, 6.5, '#ff2bd6', 0.4);
  // street lamps
  for (let x = 6; x < L; x += rr(13, 18)) {
    sb.add(tf(S.cyl(0.06, 0.1, 5, 6), [x, 2.5, -6.2]), '#8a5cff', { fill: 0, bright: 0.8 });
    sb.add(tf(S.box(1.4, 0.08, 0.2), [x + 0.6, 5, -6.2]), '#ffe600', { fill: 0.5, bright: 1 });
  }
  // floating data pylons
  const pyl = new ModelBuilder().bone('root');
  pyl.part('root', tf(S.oct(0.6), [0, 0, 0], [0, 0, 0], [0.7, 1.4, 0.7]), '#3dffb0', { fill: 0.12 });
  pyl.part('root', tf(S.torus(0.9, 0.03, 3, 16), [0, 0, 0], [PI / 2, 0, 0]), '#ffe600', { fill: 0 });
  const pylT = pyl.build();
  for (let x = 10; x < L; x += rr(22, 32)) {
    const rig = instantiate(pylT), z = rr(-9, -7.5), y0 = rr(2.5, 3.5), ph = R() * 6;
    ambient.push({ x, rig, update(t) { resetPose(rig); rig.root.position.set(x, y0 + Math.sin(t * 1.3 + ph) * 0.3, z); rig.root.rotation.y = t * 0.8 + ph; } });
  }
  // traffic: flying cars on a few lanes
  const car = new ModelBuilder().bone('root');
  car.part('root', tf(S.box(2.2, 0.5, 1), [0, 0, 0]), '#ffe600', { fill: 0.1 });
  car.part('root', tf(S.box(1.1, 0.4, 0.9), [-0.1, 0.42, 0]), '#ffe600', { fill: 0.1 });
  car.segs('root', [1.1, 0, 0, 2.8, 0, 0, -1.1, 0, 0, -3.5, 0, 0], '#ff2bd6');
  const carT = car.build();
  for (let i = 0; i < 9; i++) {
    const rig = instantiate(carT), y = rr(9, 22), z = rr(-34, -18), sp = rr(6, 12) * (R() < 0.5 ? -1 : 1), off = R() * (L + 100);
    ambient.push({ x: 0, wide: true, rig, update(t) { resetPose(rig); const span = L + 100; rig.root.position.set(((off + t * sp) % span + span) % span - 50, y, z); rig.root.scale.x = sp < 0 ? -1 : 1; } });
  }
  // ringed planet
  sky.add(tf(S.sphere(20, 18, 12), [L * 0.55, 60, -200]), '#8a5cff', { fill: 0.06, bright: 0.5 });
  sky.add(tf(S.torus(32, 0.2, 3, 60), [L * 0.55, 60, -200], [1.25, 0, 0.25]), '#ff2bd6', { fill: 0, bright: 0.5 });
  sky.add(tf(S.torus(36, 0.12, 3, 60), [L * 0.55, 60, -200], [1.25, 0, 0.25]), '#ffe600', { fill: 0, bright: 0.35 });
}
