// Turns what the rules report into light, sound, shaking and words.
import { PICKUPS } from './eras.js';

const FXCOL = { thorns: '#7fe08a', steam: '#ffc08a', cog: '#ffae55', laser: '#ff5a8c', spore: '#ff8ac8', rocket: '#ff8a4a', void: '#a07aff', shock: '#ffd0a0' };

export class Feel {
  constructor(o) { Object.assign(this, o); } // { stage, view, fx, hud, audio, shell }
  run(g) { for (const e of g.events) this[e.type]?.(e, g); g.events.length = 0; }
  _shock(x, z, r, col, power = 1) { this.fx.marks.ring(x, z, r, col, 0.45); this.stage.ripple(x, z, power); this.fx.sparks.burst(x, 0.15, z, 20, [col, '#ffffff'], { speed: 6, up: 3 }); }

  // --- flow
  lock(e, g) { this.audio.setHeat(1); this.hud.go(false); if (e.n > 0 || g.next > 0) this.hud.banner(`Fight ${e.n + 1} of ${g.enc.length}`, 'Hold the line', '', 1.1); }
  wave() { this.hud.banner('', 'More incoming', '', 0.9); }
  clear(e) { this.audio.setHeat(0); this.audio.play('go'); this.hud.go(true); this.hud.banner('', 'Clear', e.boss ? 'The boss is ahead' : '', 1.2); this.view.face('smile', 1.4); }
  boss(e, g) { this.audio.setHeat(2); this.audio.play('boss'); this.hud.go(false); this.hud.banner('Boss', e.boss.d.name, e.boss.d.title, 2.6); this.stage.bump(0.5); this.shell.bossT = 2.2; }
  won(e, g) { this.audio.setHeat(0); this.audio.play('win'); this.shell.won(); }
  lost() { this.audio.setHeat(0); this.shell.lost(); }

  // --- hero
  attack(e) { this.view.atkN++; }
  swing(e, g) { const heavy = e.mv.heavy || e.mv.quake || g.weapon.cls === 'heavy'; this.audio.play('swing', { heavy }); if (e.kind === 'light' && g.hero.idx === 1) this.shell.did('light'); if (e.kind === 'heavy' || e.kind === 'ender') this.shell.did('heavy'); }
  jump() { this.audio.play('jump'); this.shell.did('jump'); }
  land(e) { this.audio.play('land'); this.stage.ripple(e.x, e.z, 0.35); }
  dash(e, g) { this.audio.play('dash'); this.stage.ripple(g.hero.x, g.hero.z, 0.3); this.shell.did('dash'); }
  dive() { this.audio.play('swing', { heavy: 1 }); }
  quake(e) { this.audio.play('quake'); this.stage.bump(0.5); this._shock(e.x, e.z, e.r, '#ffcf8a', 1.2); }
  wave2(e, g) { this.audio.play('tele'); this.fx.sparks.burst(e.x, 0.9, e.z, 12, g.weapon.color, { speed: 7, dx: g.hero.face }); }
  special(e, g) { this.audio.play('charge'); this.shell.did('special'); for (let i = 0; i < 30; i++) { const a = i / 30 * 6.28; this.fx.sparks.add(g.hero.x + Math.cos(a) * 2.4, 0.2 + Math.random() * 1.8, g.hero.z + Math.sin(a) * 1.8, -Math.cos(a) * 6, 0, -Math.sin(a) * 5, 0.42, i % 2 ? '#c08aff' : '#6fd8ff', 0); } }
  burst(e) { this.audio.play('burst'); this.stage.bump(0.9); this.hud.flash('#b07aff', 0.6); for (const [k, c] of [[1, '#a86aff'], [0.62, '#4fb8ff']]) this.fx.marks.ring(e.x, e.z, e.r * k * 1.1, c, 0.6 + k * 0.2, 0.62); this.stage.ripple(e.x, e.z, 1.8); this.fx.sparks.burst(e.x, 0.9, e.z, 90, ['#c08aff', '#6fd8ff', '#ffffff'], { speed: 13, up: 3, life: 0.7 }); }
  perfect(e) { this.audio.play('perfect'); this.hud.flash('#6fd8ff', 0.45); this.hud.num(e.x, 2.1, e.z, 'Perfect dodge', { size: 26, col: '#8ff0ff', life: 1.1, dx: 0 }); this.fx.marks.ring(e.x, e.z, 1.8, '#6fd8ff', 0.4); this.fx.sparks.burst(e.x, 1, e.z, 16, '#8ff0ff', { speed: 7, grav: 0 }); }
  hurt(e) {
    this.audio.play(e.blocked >= e.dmg ? 'guard' : 'hurt'); if (e.broke) { this.audio.play('shatter'); this.fx.sparks.burst(e.x, 1, e.z, 34, ['#46b8ff', '#c0ecff'], { speed: 8 }); this.hud.toast('Shield broken', '', '#46b8ff', 1500); }
    this.stage.bump(e.knock ? 0.6 : 0.36); this.view.hero.flash = 1; this.hud.flash(e.blocked >= e.dmg ? '#46b8ff' : '#ff2a4a', e.knock ? 0.75 : 0.5); this.hud.num(e.x, 1.9, e.z, '-' + e.dmg, { col: e.blocked >= e.dmg ? '#7fd0ff' : '#ff6a80', size: 24 }); this.fx.sparks.burst(e.x, 1.1, e.z, 12, ['#ff6a80', '#ffffff'], { speed: 6 });
  }
  dead(e) { this.audio.play('dead'); this.stage.bump(0.7); if (e.lives > 0) this.hud.banner('', 'Down', `${e.lives} ${e.lives === 1 ? 'life' : 'lives'} left`, 1.5); }
  revive(e) { this.audio.play('burst'); this._shock(e.x, e.z, 4.5, '#6fd8ff', 1.5); }
  thud(e) { this.audio.play('land'); this.stage.ripple(e.x, e.z, 0.4); this.fx.sparks.burst(e.x, 0.1, e.z, 5, '#9ab8ff', { speed: 3, up: 1.5 }); }
  swap(e, g) { this.audio.play('swap'); this.hud.toast(g.weapon.name, `power ${g.weapon.power}`, g.weapon.color, 1200); this.fx.sparks.burst(g.hero.x, 1.2, g.hero.z, 10, g.weapon.color, { speed: 4 }); }
  furyEnd() { this.audio.play('furyEnd'); this.hud.toast('Fury over', '', '#ff9a5a', 1300); }

  // --- enemies
  spawn(e) { if (!e.e.boss) this.fx.marks.ring(e.e.x, e.e.z, 0.9, '#ffffff', 0.5, 0.6); }
  windup(e) { if (e.e.boss || e.mv.knock || e.mv.shots) this.audio.play('warn', { boss: e.e.boss }); }
  eswing(e) { if (e.mv.dmg) this.audio.play('swing', { heavy: e.e.boss || e.mv.knock }); if (/slam|stomp/.test(e.mv.anim)) { this.stage.bump(0.4); this.audio.play('quake'); } }
  shoot(e) { this.audio.play('shoot', { kind: e.kind }); this.fx.sparks.burst(e.x, e.y, e.z, 6, '#ffd0a0', { speed: 4, dx: e.e.face, grav: 0 }); }
  tele(e) { this.audio.play('tele'); this.fx.marks.ring(e.x, e.z, 1.5, '#c08aff', 0.45); for (let i = 0; i < 26; i++) this.fx.sparks.add(e.x + (Math.random() - 0.5), Math.random() * 2.6, e.z, 0, 3 + Math.random() * 5, 0, 0.4, '#c08aff', 0); }
  zone(e) {
    const z = e.z, c = FXCOL[z.fx] ?? '#ffd0a0', S = this.fx.sparks; this.audio.play('zone', { boss: z.boss }); this.stage.bump(z.boss ? 0.34 : 0.2);
    if (z.type === 'circle') { this.fx.marks.ring(z.x, z.z, z.r * 1.2, c, 0.4); for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * z.r; S.add(z.x + Math.cos(a) * r, 0.05, z.z + Math.sin(a) * r, Math.cos(a) * 1.2, 6 + Math.random() * 7, Math.sin(a), 0.55, i % 3 ? c : '#ffffff', 0.9); } }
    else if (z.type === 'lane') { for (let i = 0; i < 60; i++) S.add(z.x0 + Math.random() * (z.x1 - z.x0), 0.1 + Math.random() * 0.4, z.z + (Math.random() - 0.5) * z.w * 1.6, (Math.random() - 0.5) * 12, 2 + Math.random() * 5, 0, 0.45, i % 3 ? c : '#ffffff', 0.7); } else { this.stage.ripple(z.x, z.z, 1.2); S.burst(z.x, 0.15, z.z, 26, [c, '#ffffff'], { speed: 7, up: 3 }); }
  }
  hit(e, g) {
    const U = this.view.unit(e.e), hv = e.heavy; if (U) U.flash = 1; this.audio.play('hit', e); if (hv) this.stage.bump(0.26); const col = g.hero.fury > 0 ? '#ff9a4a' : g.weapon.color;
    this.fx.sparks.burst(e.x - e.dir * 0.2, e.y, e.z + 0.2, hv ? 26 : 13, [col, '#ffffff', col], { speed: hv ? 9 : 6.5, dx: e.dir * 0.7 }); this.hud.num(e.x, e.y + 0.6, e.z, e.crit ? e.dmg + '!' : e.dmg, { size: e.crit ? 32 : hv ? 28 : 20, col: e.crit ? '#8ff0ff' : g.hero.fury > 0 ? '#ffb070' : hv ? '#ffe08a' : '#ffffff' });
    if (g.hero.special >= 100 && !this.full) this.audio.play('ready'); this.full = g.hero.special >= 100;
  }
  guardBreak(e) { this.audio.play('shatter'); this.stage.bump(0.4); this.hud.num(e.e.x, 2.1, e.e.z, 'Guard broken', { col: '#ffe08a', size: 24, life: 1.1, dx: 0 }); this.fx.sparks.burst(e.e.x, 1.1, e.e.z, 28, ['#ffe08a', '#ffffff'], { speed: 9 }); }
  block(e) { this.audio.play('guard'); this.hud.num(e.x, 1.9, e.z, 'Blocked: use heavy', { col: '#9ab8ff', size: 16, dx: 0 }); this.fx.sparks.burst(e.x, 1.1, e.z, 8, '#cfe0ff', { speed: 5 }); }
  chain(e) { this.audio.play('chain'); this.fx.bolt([e.a.x, e.a.y + 1, e.a.z], [e.b.x, e.b.y + 1, e.b.z]); }
  stagger(e) { this.audio.play('stagger'); this.stage.bump(0.6); this.hud.banner('', 'Staggered', 'Hit now', 1.3); this.fx.marks.ring(e.e.x, e.e.z, 3, '#ffe08a', 0.6); }
  phase(e, g) { this.audio.play('boss'); this.stage.bump(0.8); this.hud.flash(g.era.pal.c, 0.6); this.hud.banner('', 'Second wind', `${e.e.d.name} has new attacks`, 1.6); this._shock(e.e.x, e.e.z, 5, '#ff6a5a', 1.8); }
  kill(e) { const b = e.e.boss; this.audio.play('kill'); this.fx.sparks.burst(e.e.x, e.e.y + 0.9, e.e.z, b ? 120 : 26, ['#ffffff', '#ffcf6a', '#ff8a5a'], { speed: b ? 13 : 8, life: b ? 1 : 0.55 }); this.hud.num(e.e.x, e.e.y + 1.5, e.e.z, '+' + e.pts, { col: '#ffcf6a', size: 16, life: 1 }); if (b) { this.audio.play('burst'); this.stage.bump(1); this.hud.flash('#ffffff', 0.8); } }
  deflect(e) { this.audio.play('guard'); this.hud.num(e.x, e.y + 0.6, e.z, 'Returned', { col: '#8ff0ff', size: 22, dx: 0 }); this.fx.sparks.burst(e.x, e.y, e.z, 14, '#8ff0ff', { speed: 8 }); }
  shotHit(e) { this.fx.sparks.burst(e.s.x, e.s.y, e.s.z, 10, '#ffd0a0', { speed: 5 }); }

  // --- things
  break(e, g) { this.audio.play('break'); this.fx.smash(e.p, g.era); this.stage.bump(0.14); }
  drop(e) { if (e.p.kind === 'weapon') this.audio.play('perfect'); }
  pickup(e, g) { const p = e.p, w = p.kind === 'weapon', col = w ? g.era.weapons[p.weapon].color : PICKUPS[p.kind].color; this.audio.play(w ? 'weapon' : p.kind === 'fury' ? 'fury' : 'pickup'); this.hud.toast(e.name, e.note, col, w || p.kind === 'fury' ? 4200 : 2600); this.view.face('smile', 1); this.hud.flash(col, 0.35); this.fx.marks.ring(g.hero.x, g.hero.z, 1.8, col, 0.5); this.fx.sparks.burst(g.hero.x, 0.9, g.hero.z, 24, [col, '#ffffff'], { speed: 5, up: 3, grav: 0.4 }); }
}
