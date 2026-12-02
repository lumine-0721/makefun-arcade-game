// The game's rules and state, with no drawing and no browser in it: the turret, bullets, comets,
// sparks, spawning, collisions, score, combo, lives and wave. step() advances one fixed step and
// returns bit flags for the caller to react to. Nothing here allocates after createWorld returns.
import { BULLET, COMBO, COMET, DOME, FIELD, SPAWN, STEP, TURRET, WAVE } from './config.js';

export const KIND_BIG = 0;
export const KIND_SMALL = 1;
export const KIND_GOLD = 2;

export const EVENT_SHOOT = 1;
export const EVENT_HIT = 2;
export const EVENT_SPLIT = 4;
export const EVENT_GOLD = 8;
export const EVENT_HURT = 16;
export const EVENT_WAVE = 32;
export const EVENT_OVER = 64;

const KINDS = [KIND_BIG, KIND_SMALL, KIND_GOLD];

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** How many sparks a destroyed comet leaves: big ones burst, gold ones glitter. */
function sparkCount(kind) {
  return kind === KIND_GOLD ? 22 : kind === KIND_BIG ? 14 : 8;
}

export function createWorld(random, audio) {
  const turret = {
    x: (FIELD.width - TURRET.width) / 2,
    y: FIELD.groundY - TURRET.height,
    width: TURRET.width,
    height: TURRET.height,
    invulnerable: 0,
  };
  const bullets = [];
  const comets = [];
  const sparks = [];
  const state = {
    turret,
    bullets,
    comets,
    sparks,
    score: 0,
    lives: DOME.lives,
    wave: 1,
    elapsed: 0,
    combo: 1,
    comboTimer: 0,
    flash: 0,
    shake: 0,
    spawnTimer: 0,
    fireTimer: 0,
    kills: 0,
    over: false,
  };

  function reset() {
    turret.x = (FIELD.width - turret.width) / 2;
    turret.invulnerable = 0;
    bullets.length = 0;
    comets.length = 0;
    sparks.length = 0;
    state.score = 0;
    state.lives = DOME.lives;
    state.wave = 1;
    state.elapsed = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.flash = 0;
    state.shake = 0;
    state.spawnTimer = SPAWN.interval;
    state.fireTimer = 0;
    state.kills = 0;
    state.over = false;
  }

  function addComet(kind, x, y, speedScale, vx) {
    const spec = kind === KIND_GOLD ? COMET.gold : kind === KIND_SMALL ? COMET.small : COMET.big;
    const angle = Math.PI / 2 + (random() - 0.5) * 0.75;
    const speed = spec.speed * speedScale;
    comets.push({
      kind,
      x,
      y,
      vx: vx === undefined ? Math.cos(angle) * speed : vx,
      vy: vx === undefined ? Math.sin(angle) * speed : Math.abs(speed) * 0.85,
      radius: spec.radius,
      hp: spec.hp,
      points: spec.points,
      spin: (random() - 0.5) * 3,
      rotation: random() * Math.PI,
    });
  }

  function spawnComet() {
    if (comets.length >= SPAWN.maxAlive) return;
    const x = 60 + random() * (FIELD.width - 120);
    const y = FIELD.domeY + 18 + random() * 120;
    let roll = random();
    let kind = KIND_BIG;
    // Later waves favour small, fast comets; every third wave carries one gold comet.
    const smallChance = Math.min(0.5, 0.1 + state.wave * 0.04);
    if (roll < smallChance) kind = KIND_SMALL;
    roll = random();
    if (state.wave % WAVE.goldEvery === 0 && roll < 0.16) kind = KIND_GOLD;
    addComet(kind, x, y, 1 + (state.wave - 1) * WAVE.speedPerWave);
  }

  function burst(x, y, kind) {
    const count = sparkCount(kind);
    for (let index = 0; index < count; index += 1) {
      const angle = random() * Math.PI * 2;
      const speed = 60 + random() * 260;
      sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + random() * 0.45,
        maxLife: 0.9,
        color: kind === KIND_GOLD ? COMET.gold : COMET.cometCore,
        size: 2 + random() * 3,
      });
    }
  }

  function raiseCombo() {
    state.comboTimer = COMBO.window;
    const tier = Math.min(COMBO.tiers.length, 1 + Math.floor(state.kills / 4));
    state.combo = COMBO.tiers[tier - 1];
  }

  function damage() {
    if (turret.invulnerable > 0) return 0;
    state.lives -= 1;
    state.combo = 1;
    state.comboTimer = 0;
    state.shake = 0.5;
    turret.invulnerable = TURRET.invulnerable;
    if (state.lives <= 0) {
      state.over = true;
      return EVENT_HURT | EVENT_OVER;
    }
    return EVENT_HURT;
  }

  function destroyComet(index, events) {
    const comet = comets[index];
    const near = Math.abs(comet.x - (turret.x + turret.width / 2)) < COMBO.nearDistance &&
      comet.y > FIELD.groundY - 240;
    comets.splice(index, 1);
    burst(comet.x, comet.y, comet.kind);
    state.kills += 1;
    if (near) raiseCombo();
    if (comet.kind === KIND_GOLD) {
      state.score += comet.points * state.combo;
      events |= EVENT_GOLD;
    } else {
      state.score += comet.points * state.combo;
      events |= EVENT_HIT;
    }
    if (comet.kind === KIND_BIG) {
      // A split does not count as a kill of its own; two small comets continue the threat.
      state.kills -= 1;
      const speedScale = 1 + (state.wave - 1) * WAVE.speedPerWave;
      addComet(KIND_SMALL, comet.x - comet.radius, comet.y, speedScale, -110 * speedScale);
      addComet(KIND_SMALL, comet.x + comet.radius, comet.y, speedScale, 110 * speedScale);
      events |= EVENT_SPLIT;
    }
    return events;
  }

  /**
   * One fixed step. `direction` is -1, 0 or 1 and `firing` says whether the trigger is held.
   * With `harmless` set (the title screen's backdrop) nothing collides or scores.
   */
  function step(dt, direction, firing, harmless) {
    let events = 0;
    if (state.over && !harmless) return events;
    state.elapsed += dt;
    state.flash = Math.max(0, state.flash - dt * 5);
    state.shake = Math.max(0, state.shake - dt * 2);
    if (turret.invulnerable > 0) turret.invulnerable = Math.max(0, turret.invulnerable - dt);
    if (state.comboTimer > 0) {
      state.comboTimer = Math.max(0, state.comboTimer - dt);
      if (state.comboTimer === 0) state.combo = 1;
    }

    const nextWave = Math.min(WAVE.max, 1 + Math.floor(state.elapsed / WAVE.seconds));
    if (nextWave > state.wave) {
      state.wave = nextWave;
      events |= EVENT_WAVE;
    }

    turret.x = Math.min(FIELD.width - turret.width, Math.max(0, turret.x + direction * TURRET.speed * dt));

    if (!harmless && firing) {
      state.fireTimer -= dt;
      if (state.fireTimer <= 0) {
        state.fireTimer += BULLET.fireInterval;
        bullets.push({ x: turret.x + turret.width / 2 - BULLET.width / 2, y: turret.y - BULLET.height, width: BULLET.width, height: BULLET.height });
        events |= EVENT_SHOOT;
      }
    }

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnComet();
      state.spawnTimer += Math.max(SPAWN.minInterval, SPAWN.interval * SPAWN.scale ** (state.wave - 1));
    }

    // Bullets travel up and leave an instantaneous white flash on the muzzle.
    for (let index = bullets.length - 1; index >= 0; index -= 1) {
      const bullet = bullets[index];
      bullet.y -= BULLET.speed * dt;
      if (bullet.y < -bullet.height) bullets.splice(index, 1);
    }

    // Comets fall; a comet reaching the dome or the turret takes a life.
    for (let index = comets.length - 1; index >= 0; index -= 1) {
      const comet = comets[index];
      comet.x += comet.vx * dt;
      comet.y += comet.vy * dt;
      comet.rotation += comet.spin * dt;
      if (comet.x < comet.radius) { comet.x = comet.radius; comet.vx = Math.abs(comet.vx); }
      if (comet.x > FIELD.width - comet.radius) { comet.x = FIELD.width - comet.radius; comet.vx = -Math.abs(comet.vx); }
      const hitDome = comet.y + comet.radius >= FIELD.domeY;
      const hitTurret = !harmless && turret.invulnerable === 0 && overlaps(
        { x: comet.x - comet.radius, y: comet.y - comet.radius, width: comet.radius * 2, height: comet.radius * 2 },
        turret,
      );
      if (hitDome || hitTurret || comet.y > FIELD.height + comet.radius) {
        comets.splice(index, 1);
        burst(comet.x, comet.y, KIND_BIG);
        if (!harmless && (hitDome || hitTurret)) events |= damage();
        if (state.over) break;
      }
    }

    // Bullets cut comets. Each hit lowers health; a big comet splits when its health runs out.
    if (!harmless) {
      for (let index = comets.length - 1; index >= 0; index -= 1) {
        const comet = comets[index];
        let destroyed = false;
        for (let bulletIndex = bullets.length - 1; bulletIndex >= 0; bulletIndex -= 1) {
          if (overlaps(bullets[bulletIndex], {
            x: comet.x - comet.radius, y: comet.y - comet.radius,
            width: comet.radius * 2, height: comet.radius * 2,
          })) {
            bullets.splice(bulletIndex, 1);
            comet.hp -= 1;
            state.flash = 0.22;
            if (comet.hp <= 0) { destroyed = true; break; }
          }
        }
        if (destroyed) events = destroyComet(index, events);
        if (state.over) break;
      }
    }

    // Sparks drift and fade; their pool shrinks as they die.
    for (let index = sparks.length - 1; index >= 0; index -= 1) {
      const spark = sparks[index];
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vy += 340 * dt;
      spark.life -= dt;
      if (spark.life <= 0) sparks.splice(index, 1);
    }

    return events;
  }

  reset();
  return { state, reset, step };
}
