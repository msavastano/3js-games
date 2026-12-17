// Coach: narrates a demo game. Watches the sim (state and events) while the AI plays the
// human builder, and explains each choice in short captions. Captions stay up for a minimum
// of real time so they can be read at any game speed; flare captions jump the queue.
import { CFG } from './config.js';
import { slotsFor, efficiency, heatEq, angDiff } from './sim.js';

const MIN_SHOW = 5.5; // seconds of real time a caption stays up
const effPct = (r) => `${Math.round(efficiency(heatEq(r)) * 100)}%`;
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const LESSONS = [
  'Pick one orbit in the hot zone, about 3.8 to 4.3, and fill it: a full orbit catches all of the starlight by itself.',
  'Stay out of the scorching zone (inside about 3.4): those orbits need fewer panels, but they lose efficiency and any flare burns them.',
  'Do not spread out early. Panels on an outer orbit sit in the inner orbit\'s shadow most of the time.',
  'Buy a shield plate before the first flare (about 0:30) and rest it on the red arc: the sunspots, where most flares start.',
  'When a red wedge appears, turn the shield onto it before the wave leaves the star. Add plates as the star gets stormier.',
  'If you do build a second orbit, space it about 1 unit out so panels knocked by flares cannot reach it.',
];

export function createCoach(sim, builder) {
  const said = new Set();
  const queue = [];
  let current = null;
  let shown = 0;
  let version = 0; // bumps whenever the caption changes, so the HUD knows to redraw
  let hitCaptions = 0;
  let firstShieldAt = -1;
  let lastMood = sim.star.mood;

  // maxAge: sim seconds after which a queued caption is stale and gets dropped
  function say(id, title, text, { now = false, repeat = false, maxAge = Infinity } = {}) {
    if (!repeat && said.has(id)) return;
    said.add(id);
    const cap = { id, title, text, now, at: sim.t, maxAge, requeued: false };
    if (now && current?.now && shown < 3) {
      // don't cut off flare news that only just went up: this one goes next, if still fresh
      cap.maxAge = 14;
      queue.unshift(cap);
    } else if (now) {
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].now) queue.splice(i, 1); // older flare news is stale
      // a strategy caption that was cut short goes back to the front of the line
      if (current && !current.now && !current.requeued && shown < MIN_SHOW * 0.6) {
        current.requeued = true;
        queue.unshift(current);
      }
      current = cap;
      shown = 0;
      version++;
    } else {
      queue.push(cap);
    }
  }

  function ownInWedge(f) {
    let n = 0;
    for (const p of sim.panels) if (p.owner === builder && Math.abs(angDiff(p.theta, f.center)) <= f.half) n++;
    return n;
  }

  function onEvent(e) {
    switch (e.type) {
      case 'place': {
        if (e.builder !== builder) break;
        const ring = e.panel.ring;
        if (!said.has('why-orbit')) {
          say('why-orbit', `Why an orbit at ${ring.r.toFixed(1)}?`,
            `It sits in the hot zone, just outside the scorching one: ${ring.slots} panels close it, and they run at ${effPct(ring.r)} efficiency. `
            + `Scorching orbit 3.2 would need only ${slotsFor(3.2)} panels, but at ${effPct(3.2)} and any flare burns them. `
            + `Cool orbit 6.2 is safe but needs ${slotsFor(6.2)}.`);
        } else if (sim.rings.filter((r) => r.panels.some((p) => p.owner === builder)).length > 1 && !said.has('second-orbit')) {
          say('second-orbit', 'A second orbit',
            `The first orbit is full, so the AI starts one at ${ring.r.toFixed(1)}, about 1 unit out. `
            + 'That gap is wider than a flare\'s knockback, so knocked panels cannot crash into it.');
        }
        break;
      }
      case 'shieldBuy': {
        if (e.builder !== builder) break;
        const n = builder.shield.plates;
        if (n === 1) {
          firstShieldAt = sim.t;
          say('shield-1', 'First shield plate',
            `Bought at ${mmss(sim.t)}, before the first flare (about ${mmss(CFG.flare.firstAt)}). One 30° plate is enough while the star is calm.`,
            { maxAge: 30 });
        } else {
          say(`shield-${n}`, `Shield plate ${n}`,
            `The star is ${sim.star.mood.toLowerCase()}, and its flares get wider. ${n} plates cover ${n * 30}°, enough to block most of a wedge. Each plate costs ${CFG.shield.upkeep} E/s to run.`,
            { maxAge: 40 });
        }
        break;
      }
      case 'flareWarn': {
        const f = e.flare;
        const n = ownInWedge(f);
        if (n === 0) break; // nothing of ours in its path: not worth a caption
        const fromSpots = Math.abs(angDiff(f.center, sim.star.angle)) < CFG.flare.regionSpread * 2;
        if (!builder.shield.plates) {
          say('flare-noshield', 'Flare incoming!', `${n} panels are in the red wedge, and there is no shield yet. Flares add heat and knock panels outward.`, { now: true });
        } else if (fromSpots) {
          say('flare-spots', 'Flare incoming!',
            `It starts in the sunspots, as most flares do, so the shield is already close. It turns onto the red wedge before the wave leaves the star, covering ${n} panels.`,
            { now: true });
        } else {
          say('flare-far', 'Flare from a new spot',
            `About 1 flare in 4 starts away from the sunspots. The shield swings across to the red wedge, where ${n} panels sit. Watch the warning time: the shield turns only so fast.`,
            { now: true });
        }
        break;
      }
      case 'flareEnd': {
        const f = e.flare;
        if (f.hits > 0 && hitCaptions < 1) {
          hitCaptions++;
          say(`flare-end-${f.id}`, 'Partly blocked',
            `${f.hits} panel${f.hits > 1 ? 's' : ''} took the hit: the wedge was wider than the shield arc. `
            + 'At this orbit a weak hit only adds heat, which bleeds off in a few seconds. A hit panel also gets knocked out and drifts back.',
            { now: true, repeat: true });
        } else if (f.blocked > 0 && !said.has('blocked')) {
          say('blocked', 'Blocked', `The shield caught the plasma for all ${f.blocked} panels in the wedge.`, { now: true });
        }
        break;
      }
      case 'burn':
        if (e.builder === builder) {
          say('burn', 'Lost a panel to heat',
            'A flare pushed it past its heat limit (hot orbits and back-to-back hits do that). The AI simply relaunches into the empty slot.', { now: true });
        }
        break;
      case 'end':
        if (e.result.winner === builder) {
          say('win', 'Sphere complete!', `90% sphere power held for ${CFG.goal.hold} seconds, at ${mmss(e.result.t)}.`, { now: true });
        }
        break;
      default: break;
    }
  }

  function checkState() {
    const t = sim.t;
    if (builder.panelCount >= 6) {
      say('same-orbit', 'Same orbit, every time',
        'Panels on one orbit move together, so they never collide, and none of them shades another.');
    }
    const ring = sim.rings.find((r) => r.panels.some((p) => p.owner === builder));
    if (ring && builder.panelCount >= 10 && ring.panels.length < ring.slots && builder.bank < sim.panelCost(builder, ring.r, ring)) {
      say('saving', 'Saving up',
        'An outer orbit would be cheaper per panel, but most of its panels would sit in this orbit\'s shadow. So the AI waits for the next slot here.');
    }
    if (firstShieldAt >= 0 && t - firstShieldAt > 6 && !sim.flares.length) {
      say('shield-rest', 'Where the shield waits',
        'Between flares the shield rests on the red arc at the star\'s edge. That is the sunspot region, which turns with the star; about 3 of 4 flares start there.');
    }
    if (sim.star.mood !== lastMood) {
      lastMood = sim.star.mood;
      if (lastMood === 'Stormy') say('stormy', 'Stormy star', 'Flares now come every few seconds and are wider and stronger. Keep the shield moving.');
    }
    if (builder.net > builder.demand * 0.6 && builder.panelCount > 12) {
      say('surplus', 'Economy', 'Output is well above demand, and every spare joule goes straight into the next panel. Each panel costs more than the last, and the last slots of an orbit cost extra.');
    }
    for (const m of [0.5, 0.75]) {
      if (builder.share >= m) say(`share-${m}`, `${Math.round(m * 100)}% sphere power`, m === 0.5
        ? 'Half the orbit is closed. Notice the orbit only gets busier, never wider.'
        : 'Three quarters done. The goal is 90% held for 4 seconds, so one burned panel can break the hold. The shield stays on duty to the end.');
    }
  }

  say('intro', 'The plan', 'Watch the AI pick one orbit and fill it completely. A full orbit catches all of the starlight, so it can win on its own.');

  return {
    get caption() { return current; },
    get version() { return version; },
    handleEvents(events) { for (const e of events) onEvent(e); },
    update(realDt) {
      checkState();
      shown += realDt;
      while (queue.length && sim.t - queue[0].at > queue[0].maxAge) queue.shift();
      if ((!current || shown >= MIN_SHOW) && queue.length) {
        current = queue.shift();
        shown = 0;
        version++;
      }
    },
  };
}
