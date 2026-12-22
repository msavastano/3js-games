// The look of the game: one material for characters, weapons and scenery. Dark cel-shaded surface,
// thin contour lines, a bright outline of constant pixel width, and optional face art.
import * as THREE from 'three';

export const shared = {
  uRes: { value: new THREE.Vector2(1280, 720) },
  uPx: { value: 1 }, // device pixels per CSS pixel
  uTime: { value: 0 },
  uFog: { value: new THREE.Color('#05060f') },
  uFogRange: { value: new THREE.Vector2(20, 90) },
  uKey: { value: new THREE.Vector3(-0.35, 0.75, 0.55).normalize() },
  uRimCol: { value: new THREE.Color('#8fb4ff') },
};

const vert = /* glsl */`
attribute vec2 grid; attribute vec3 tint; attribute vec4 aux; attribute vec2 fuv;
uniform vec2 uRes; uniform float uPx, uOutline;
varying vec2 vGrid, vFuv; varying vec3 vTint, vN, vV; varying vec4 vAux; varying float vDepth, vY;
#include <common>
#include <skinning_pars_vertex>
void main() {
  vGrid = grid; vTint = tint; vAux = aux; vFuv = fuv;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  vY = wp.y;
  vec4 mv = viewMatrix * wp;
  vN = mat3(viewMatrix) * mat3(modelMatrix) * objectNormal; vN /= max(length(vN), 1e-5);
  vV = -mv.xyz; vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
  if (aux.w > 0.0) { // outline hull: push out by a fixed number of pixels, thinner far away
    vec2 d = (projectionMatrix * vec4(vN, 0.0)).xy * vec2(uRes.x / uRes.y, 1.0);
    float px = uOutline * aux.w * uPx * clamp(16.0 / vDepth, 0.35, 1.25);
    gl_Position.xy += normalize(d + 1e-6) * px * 2.0 / vec2(uRes.x, uRes.y) * gl_Position.w;
    gl_Position.z += 0.0004 * gl_Position.w;
  }
}`;

const frag = /* glsl */`
uniform vec3 uFog, uKey, uRimCol, uFlashCol, uTintCol; uniform vec2 uFogRange; uniform float uTime, uPx, uFlash, uTintAmt, uReveal, uFade, uBright, uFogAmt, uExpr;
uniform sampler2D uFace;
varying vec2 vGrid, vFuv; varying vec3 vTint, vN, vV; varying vec4 vAux; varying float vDepth, vY;
float lineAt(float g, float w) {
  float f = max(fwidth(g), 1e-5);
  float d = abs(fract(g - 0.5) - 0.5) / f;
  float dense = clamp(1.6 - f * 3.2, 0.0, 1.0);       // fade out when lines crowd together
  return (1.0 - smoothstep(w - 0.5, w + 0.5, d)) * dense;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c;
  if (vAux.w > 0.0) { c = vTint * 1.05 + 0.03; }
  else {
    vec3 N = vN / max(length(vN), 1e-5), Vd = normalize(vV);
    vec3 key = normalize(mat3(viewMatrix) * uKey);
    float l = dot(N, key) * 0.5 + 0.5;
    float band = 0.42 + 0.58 * smoothstep(0.44, 0.58, l);
    c = vTint * vAux.x * band;
    float ndv = clamp(dot(N, Vd), 0.0, 1.0);
    float rim = (1.0 - ndv); rim *= rim; rim *= rim;
    c += mix(vTint, uRimCol, 0.4) * rim * 0.30 * min(1.0, vAux.x * 8.0);
    float w = 0.55 * uPx;
    float ln = max(lineAt(vGrid.x, w), lineAt(vGrid.y, w));
    c += vTint * ln * vAux.y * (0.55 + 0.45 * band);
    if (vFuv.x >= 0.0 && vFuv.x <= 1.0 && vFuv.y >= 0.0 && vFuv.y <= 1.0) {
      vec2 cell = vec2(mod(uExpr, 4.0), floor(uExpr / 4.0));
      vec4 t = texture2D(uFace, (vFuv + vec2(cell.x, 1.0 - cell.y)) * vec2(0.25, 0.5));
      c = mix(c, t.rgb / max(t.a, 0.01), t.a);
    }
    c += vTint * vAux.z;
  }
  c = vAux.w > 0.0 ? mix(c, uTintCol, min(1.0, uTintAmt * 3.0)) : c + uTintCol * uTintAmt * (0.10 + 0.5 * dot(c, vec3(0.4))); // the outline takes the colour, the body keeps its own
  c = mix(c, c * 1.9 + uFlashCol * 0.16, uFlash) * uBright; // a hit lights the lines up, the shapes stay readable
  if (uReveal < 90.0) { // build up from the floor (spawn) or come apart (death)
    float e = uReveal - vY + (hash(floor(gl_FragCoord.xy / (3.0 * uPx))) - 0.5) * 0.5;
    if (e < 0.0) discard;
    c += vTint * 1.4 * (1.0 - smoothstep(0.0, 0.16, e));
  }
  if (uFade < 1.0 && hash(floor(gl_FragCoord.xy / uPx)) > uFade) discard;
  float fog = clamp((vDepth - uFogRange.x) / (uFogRange.y - uFogRange.x), 0.0, 1.0) * uFogAmt;
  c = mix(c, uFog, fog);
  if (!(c.r + c.g + c.b >= 0.0)) c = vec3(0.0); // never let a bad pixel reach the bloom
  gl_FragColor = vec4(clamp(c, 0.0, 6.0), 1.0);
  #include <colorspace_fragment>
}`;

const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;

export function wireMaterial(o = {}) {
  const m = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, side: THREE.FrontSide,
    uniforms: {
      uOutline: { value: o.outline ?? 1.5 }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(1, 1, 1) }, uTintCol: { value: new THREE.Color(1, 1, 1) },
      uTintAmt: { value: 0 }, uReveal: { value: 99 }, uFade: { value: 1 }, uBright: { value: o.bright ?? 1 }, uFogAmt: { value: o.fog ?? 1 }, uExpr: { value: 0 }, uFace: { value: o.face ?? blank },
    },
  });
  Object.assign(m.uniforms, shared);
  return m;
}
