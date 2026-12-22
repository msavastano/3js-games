// Post-processing: bloom, then one custom pass for speed (radial smear, colour split, vignette).

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// One NaN or infinite pixel is enough for bloom to turn the whole screen black: every blur step that
// touches it becomes NaN too. Shaders make them at shape edges (pow of a value just below zero), so
// both passes read the scene through this. The bit test survives compilers that drop isnan().
const SAFE = `
    vec4 safe(sampler2D t, vec2 p){ vec4 c = texture2D(t, p); uvec4 e = floatBitsToUint(c) & uvec4(0x7f800000u);
      if (any(equal(e, uvec4(0x7f800000u)))) return vec4(0.0, 0.0, 0.0, 1.0); return vec4(clamp(c.rgb, 0.0, 60.0), c.a); }`;

const SpeedShader = {
  uniforms: { tDiffuse: { value: null }, uBlur: { value: 0 }, uSplit: { value: 0 }, uHurt: { value: 0 }, uVig: { value: 0.35 }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uTint: { value: new THREE.Color(1, 1, 1) }, uBars: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uBlur, uSplit, uHurt, uVig, uBars; uniform vec2 uC; uniform vec3 uTint; ${SAFE}
    void main(){
      vec2 d = vUv - uC; float r = length(d); float amt = uBlur * smoothstep(0.16, 0.75, r);
      vec3 c = vec3(0.0); float j = fract(sin(dot(vUv, vec2(12.9898,78.233)))*43758.5453);
      vec2 s = d * (uSplit + uHurt * 0.01) * r * 1.5; // the colour split rides along with every blur sample
      if (amt > 0.0008) { for (int i = 0; i < 7; i++) { vec2 p = vUv - d * amt * (float(i) + j) / 7.0; c += vec3(safe(tDiffuse, p - s).r, safe(tDiffuse, p).g, safe(tDiffuse, p + s).b); } c /= 7.0; }
      else c = vec3(safe(tDiffuse, vUv - s).r, safe(tDiffuse, vUv).g, safe(tDiffuse, vUv + s).b);
      c *= mix(vec3(1.0), uTint, 0.5); c *= 1.0 - uVig * smoothstep(0.35, 0.95, r);
      c = mix(c, vec3(0.9, 0.06, 0.03), uHurt * smoothstep(0.3, 0.85, r) * 0.55);
      if (abs(vUv.y - 0.5) > 0.5 - uBars) c = vec3(0.0);
      gl_FragColor = vec4(c, 1.0); }`,
};

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, this.rt);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(s.x / 2, s.y / 2), 0.45, 0.5, 1.0);
    const pick = this.bloom.materialHighPassFilter, raw = 'texture2D( tDiffuse, vUv )';
    if (!pick.fragmentShader.includes(raw)) console.error('Slingwake: bloom shader changed, bad pixels are no longer filtered');
    pick.fragmentShader = pick.fragmentShader.replace(raw, 'safe( tDiffuse, vUv )').replace('void main()', `${SAFE}\n void main()`);
    this.speed = new ShaderPass(SpeedShader);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.bloom); this.composer.addPass(this.speed); this.composer.addPass(new OutputPass());
    this.u = this.speed.uniforms;
  }
  setSamples(n) { for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) if (t.samples !== n) { t.samples = n; t.dispose(); } }
  resize(w, h, ratio) { this.composer.setPixelRatio(ratio); this.composer.setSize(w, h); this.bloom.setSize((w * ratio) / 2, (h * ratio) / 2); }
  render(dt) { this.composer.render(dt); }
}
