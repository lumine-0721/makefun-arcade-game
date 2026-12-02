// The screenshot scenes behind ?shot=start|play|end. Each scene fills the world's real state with
// a fixed, seeded arrangement, so the same seed always gives the same frame. Only the world's
// own structures are used (turret, comets, bullets, sparks and the HUD fields); no rules change.
import { COMET, FIELD, TURRET, WAVE } from './config.js';
import { KIND_BIG, KIND_GOLD, KIND_SMALL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** A tiny local random, isolated from the world's generator, so staging never shifts the game. */
function sceneRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build one comet with the exact fields the world gives every comet. */
function comet(kind, x, y, vx, vy, rotation, spin) {
  const spec = kind === KIND_GOLD ? COMET.gold : kind === KIND_SMALL ? COMET.small : COMET.big;
  return {
    kind, x, y, vx, vy,
    radius: spec.radius,
    hp: spec.hp,
    points: spec.points,
    rotation,
    spin,
  };
}

/** Build a burst of sparks, as the world's burst() does, but with a controlled lifetime. */
function burst(state, random, x, y, count, color, life) {
  for (let index = 0; index < count; index += 1) {
    const angle = random() * Math.PI * 2;
    const speed = 80 + random() * 280;
    state.sparks.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: life * (0.7 + random() * 0.3),
      maxLife: life,
      color,
      size: 2 + random() * 4,
    });
  }
}

/** Fill the state for the busy wave-3 play scene: 5+ comets, sparks, bullets, score and a chain. */
function stagePlay(state, seed) {
  const random = sceneRandom(seed);
  state.score = 1480;
  state.wave = 3;
  state.elapsed = WAVE.seconds * 2 + 7;
  state.lives = 2;
  state.combo = 3;
  state.comboTimer = 1.35;
  state.flash = 0.16;
  state.shake = 0.08;
  state.spawnTimer = 0.6;
  state.fireTimer = 0;
  state.kills = 11;
  state.over = false;

  // The turret is deliberately off-centre, as it is during real play.
  state.turret.x = 372;
  state.turret.y = FIELD.groundY - TURRET.height;
  state.turret.invulnerable = 0;

  // A mixed formation: two big, two small and one gold comet, all falling downfield.
  state.comets.push(
    comet(KIND_BIG, 236, 268, 48, 176, 0.3, 1.1),
    comet(KIND_SMALL, 512, 336, -62, 246, 1.2, -1.6),
    comet(KIND_GOLD, 842, 236, 26, 318, 0.7, 2.1),
    comet(KIND_BIG, 1014, 302, -34, 168, 0.1, -0.8),
    comet(KIND_SMALL, 700, 430, 58, 258, 2.0, 1.4),
    comet(KIND_SMALL, 1120, 182, -44, 224, 0.5, -1.2),
  );

  // Three bullets in flight, launched from the turret's real muzzle, plus two fading ones.
  const muzzle = state.turret.x + state.turret.width / 2;
  for (const y of [FIELD.groundY - 120, FIELD.groundY - 260, FIELD.groundY - 410]) {
    state.bullets.push({ x: muzzle - 3.5, y, width: 7, height: 24 });
  }

  // A fresh explosion beside a comet, with bright cores still expanding.
  burst(state, random, 632, 372, 18, '#ffe9a8', 0.85);
  burst(state, random, 632, 372, 6, '#ffd21f', 0.9);
}

/** Fill the state for the game-over scene: lives gone, a final score and a wave reached. */
function stageEnd(state, seed) {
  const random = sceneRandom(seed);
  state.score = 2360;
  state.wave = 5;
  state.elapsed = WAVE.seconds * 4 + 6;
  state.lives = 0;
  state.combo = 1;
  state.comboTimer = 0;
  state.flash = 0.3;
  state.shake = 0.35;
  state.spawnTimer = 0.8;
  state.fireTimer = 0;
  state.kills = 18;
  state.over = true;

  state.turret.x = 744;
  state.turret.y = FIELD.groundY - TURRET.height;
  state.turret.invulnerable = 0;

  // The last comets hang over the dome, with the fatal impact still bursting.
  state.comets.push(
    comet(KIND_BIG, 316, 300, 42, 152, 0.6, 0.9),
    comet(KIND_SMALL, 900, 348, -54, 236, 1.4, -1.3),
    comet(KIND_GOLD, 1090, 224, 20, 300, 0.2, 1.7),
  );
  burst(state, random, 624, 180, 24, '#ff7043', 0.9);
  burst(state, random, 624, 180, 8, '#ffe9a8', 0.9);
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  const param = Number.parseInt(new URLSearchParams(window.location.search).get('seed') ?? '', 10);
  const seed = Number.isInteger(param) ? param : 1;
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < 6 / (1 / 60); index += 1) world.step(1 / 60, 0, false, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    stagePlay(state, seed);
    return { screen: SCREEN_PLAY, best: state.score };
  }
  stageEnd(state, seed);
  return { screen: SCREEN_OVER, best: state.score };
}
