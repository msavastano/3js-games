// Anime faces, painted on a small canvas atlas: 4 x 2 expressions, mapped onto the front of the head.
import * as THREE from 'three';

export const EXPR = { calm: 0, blink: 1, shout: 2, hurt: 3, smile: 4, focus: 5, wide: 6, out: 7 };
const S = 320;

/** o: iris, iris2, lash, brow, lip, sclera, blush, angry (0..1 brow slant), eye size, mark(g) for extras */
export function faceTexture(o = {}) {
  o = { iris: '#2fd8ff', iris2: '#0b4a86', lash: '#0a0d1c', brow: '#1b3f66', lip: '#7a2f3c', sclera: '#eaf6ff', blush: '#ff7a6a', angry: 0.35, size: 1, mark: null, ...o };
  const cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2;
  const g = cv.getContext('2d');
  for (let i = 0; i < 8; i++) { g.save(); g.translate((i % 4) * S, Math.floor(i / 4) * S); g.beginPath(); g.rect(0, 0, S, S); g.clip(); g.scale(S / 200, S / 200); face(g, i, o); g.restore(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.premultiplyAlpha = true;
  return t;
}

function face(g, e, o) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  const slant = { 0: o.angry, 1: o.angry * 0.6, 2: 1, 3: -0.7, 4: -0.25, 5: 0.9, 6: -0.6, 7: -0.5 }[e], raise = { 2: 2, 3: -2, 4: 5, 6: 9 }[e] ?? 0;
  for (const s of [-1, 1]) {
    g.save(); g.translate(100 + s * 41, 92); g.scale(s, 1); // +x is toward the outer corner
    eye(g, e, o);
    // brow: tapered stroke
    const y = -36 - raise; g.fillStyle = o.brow;
    g.beginPath(); g.moveTo(-23, y + slant * 9 + 3); g.quadraticCurveTo(-2, y - 7 + slant * 1, 27, y + 1 - slant * 6);
    g.quadraticCurveTo(0, y - 1 + slant * 3, -22, y + slant * 9 + 9); g.closePath(); g.fill();
    if (o.blush && e !== 7) { g.globalAlpha = 0.32; g.strokeStyle = o.blush; g.lineWidth = 2; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(4 + k * 7, 34); g.lineTo(0 + k * 7, 41); g.stroke(); } g.globalAlpha = 1; }
    g.restore();
  }
  // nose: a small shadow and light
  g.strokeStyle = o.lip; g.lineWidth = 2.6; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(103, 119); g.lineTo(97, 125); g.lineTo(102, 127); g.stroke(); g.globalAlpha = 1;
  // mouth
  g.strokeStyle = o.lip; g.fillStyle = '#3a0c18'; g.lineWidth = 3.6;
  const m = () => { g.beginPath(); };
  if (e === 2 || e === 6) { const h = e === 2 ? 24 : 12, w = e === 2 ? 19 : 9; m(); g.moveTo(100 - w, 146); g.quadraticCurveTo(100, 140, 100 + w, 146); g.quadraticCurveTo(100 + w * 0.7, 146 + h, 100, 147 + h); g.quadraticCurveTo(100 - w * 0.7, 146 + h, 100 - w, 146); g.fill(); g.stroke(); if (e === 2) { g.fillStyle = '#f4fbff'; g.fillRect(100 - w * 0.72, 146, w * 1.44, 4.5); g.fillStyle = '#ff6d7d'; g.beginPath(); g.ellipse(100, 165, 9, 4.5, 0, 0, 7); g.fill(); } }
  else if (e === 3) { m(); g.moveTo(82, 152); g.lineTo(90, 147); g.lineTo(100, 152); g.lineTo(110, 147); g.lineTo(118, 152); g.stroke(); }
  else if (e === 4) { m(); g.moveTo(80, 144); g.quadraticCurveTo(100, 166, 120, 144); g.quadraticCurveTo(100, 149, 80, 144); g.fill(); g.stroke(); g.fillStyle = '#f4fbff'; m(); g.moveTo(86, 147); g.quadraticCurveTo(100, 154, 114, 147); g.quadraticCurveTo(100, 150, 86, 147); g.fill(); }
  else if (e === 5) { m(); g.moveTo(86, 150); g.quadraticCurveTo(100, 145, 114, 150); g.stroke(); }
  else if (e === 7) { m(); g.ellipse(100, 151, 6, 5, 0, 0, 7); g.fill(); g.stroke(); }
  else { m(); g.moveTo(86, 149); g.quadraticCurveTo(102, 153, 117, 146); g.stroke(); }
  o.mark?.(g, e);
}

function eye(g, e, o) {
  const k = o.size; g.save(); g.scale(k, k);
  if (e === 1 || e === 4) { // closed: blink curves down, smile curves up
    const b = e === 1 ? 9 : -13; g.strokeStyle = o.lash; g.lineWidth = 6.5;
    g.beginPath(); g.moveTo(-22, 4); g.quadraticCurveTo(0, 4 + b * 1.6, 25, 0); g.stroke();
    g.lineWidth = 3.5; g.beginPath(); g.moveTo(22, 2); g.lineTo(31, -4); g.stroke(); g.restore(); return;
  }
  if (e === 3) { g.strokeStyle = o.lash; g.lineWidth = 6.5; g.beginPath(); g.moveTo(22, -12); g.lineTo(-14, 2); g.lineTo(22, 14); g.stroke(); g.restore(); return; }
  if (e === 7) { g.strokeStyle = o.lash; g.lineWidth = 5.5; g.beginPath(); g.moveTo(-14, -12); g.lineTo(14, 14); g.moveTo(14, -12); g.lineTo(-14, 14); g.stroke(); g.restore(); return; }
  const top = { 0: -23, 2: -22, 5: -17, 6: -29 }[e], bot = e === 6 ? 24 : 21;
  const shape = () => { g.beginPath(); g.moveTo(-21, 4); g.bezierCurveTo(-17, top - 3, 12, top - 7, 26, -7); g.bezierCurveTo(26, 9, 17, bot + 1, 2, bot); g.bezierCurveTo(-11, bot, -19, 14, -21, 4); g.closePath(); };
  shape(); g.fillStyle = o.sclera; g.fill(); g.save(); shape(); g.clip();
  g.fillStyle = 'rgba(70,95,150,.42)'; g.fillRect(-30, top - 10, 64, 15); // lid shadow
  const ry = e === 6 ? 17 : 21, rx = e === 6 ? 13 : 16.5, gr = g.createLinearGradient(0, -20, 0, 22);
  gr.addColorStop(0, o.iris2); gr.addColorStop(0.5, o.iris); gr.addColorStop(1, '#ffffff');
  g.fillStyle = o.iris2; g.beginPath(); g.ellipse(1, 0, rx + 1.8, ry + 1.8, 0, 0, 7); g.fill();
  g.fillStyle = gr; g.beginPath(); g.ellipse(1, 0, rx, ry, 0, 0, 7); g.fill();
  g.fillStyle = '#050816'; g.beginPath(); g.ellipse(1, -1, rx * 0.42, ry * 0.5, 0, 0, 7); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(-5, -9, 6, 7, 0.3, 0, 7); g.fill(); g.beginPath(); g.ellipse(8, 9, 3.2, 3.8, 0, 0, 7); g.fill();
  g.restore();
  // upper lash: thick, tapering, with a wing at the outer corner
  g.fillStyle = o.lash; g.beginPath(); g.moveTo(-24, 7); g.bezierCurveTo(-19, top - 8, 12, top - 14, 28, -9); g.lineTo(36, -13); g.lineTo(28, 1); g.bezierCurveTo(12, top + 0, -14, top + 3, -20, 7); g.closePath(); g.fill();
  g.strokeStyle = o.lash; g.lineWidth = 2.2; g.beginPath(); g.moveTo(22, 11); g.quadraticCurveTo(14, bot + 2, -2, bot + 1); g.stroke();
  g.restore();
}
