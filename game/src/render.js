// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred. Every shape is drawn by hand on canvas: a star field,
// a cyan observatory dome, a rail-bound turret, origami comets and paper sparks.
import { COMBO, FIELD, FONT, PALETTE, TURRET, WAVE } from './config.js';
import { KIND_BIG, KIND_GOLD, KIND_SMALL } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const STARS = 90;
const PANEL = { width: 640, top: 150, line: 38, bottom: 92 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('');
  const bestLabel = cachedLabel('BEST ');
  const finalLabel = cachedLabel('');
  const waveLabel = cachedLabel('WAVE ');

  // The star positions are fixed: a deterministic backdrop costs nothing to redraw.
  const stars = [];
  let seed = 1234567;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  }
  for (let index = 0; index < STARS; index += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, size: 0.6 + random() * 1.8, alpha: 0.25 + random() * 0.6 });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}|${weight ?? '600'}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? '600'} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawBackdrop(state) {
    context.fillStyle = PALETTE.field;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (let index = 0; index < stars.length; index += 1) {
      const star = stars[index];
      context.globalAlpha = star.alpha;
      context.fillStyle = PALETTE.text;
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
    // A huge low-contrast sun disc and diagonal grid give the field a signature look.
    context.beginPath();
    context.arc(640, 400, 270, 0, Math.PI * 2);
    context.fillStyle = 'rgba(245,166,35,0.045)';
    context.fill();
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    for (let x = -FIELD.height; x < FIELD.width + FIELD.height; x += 80) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x + FIELD.height, FIELD.height);
      context.stroke();
    }
    // A faint shock ring brightens when the dome is hit.
    if (state.flash > 0) {
      context.globalAlpha = state.flash;
      context.strokeStyle = PALETTE.danger;
      context.lineWidth = 4;
      context.strokeRect(2, 2, FIELD.width - 4, FIELD.height - 4);
      context.globalAlpha = 1;
    }
  }

  function drawDome(state) {
    context.fillStyle = PALETTE.dome;
    context.beginPath();
    context.moveTo(0, FIELD.domeY);
    for (let x = 0; x <= FIELD.width; x += 16) {
      context.lineTo(x, FIELD.domeY - Math.sin((x / FIELD.width) * Math.PI) * 64);
    }
    context.lineTo(FIELD.width, FIELD.domeY + 92);
    context.lineTo(0, FIELD.domeY + 92);
    context.closePath();
    context.fill();
    context.strokeStyle = state.lives === 1 ? PALETTE.danger : PALETTE.domeEdge;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(0, FIELD.domeY);
    for (let x = 0; x <= FIELD.width; x += 16) {
      context.lineTo(x, FIELD.domeY - Math.sin((x / FIELD.width) * Math.PI) * 64);
    }
    context.stroke();
    for (let index = 1; index < 5; index += 1) {
      const x = (FIELD.width * index) / 5;
      context.globalAlpha = 0.35;
      context.beginPath();
      context.moveTo(x, FIELD.domeY - Math.sin((x / FIELD.width) * Math.PI) * 64);
      context.lineTo(x, FIELD.domeY + 92);
      context.stroke();
      context.globalAlpha = 1;
    }
  }

  function drawGround() {
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.grid;
    for (let x = 24; x < FIELD.width; x += 48) context.fillRect(x, FIELD.groundY + 16, 2, 22);
    context.fillStyle = PALETTE.domeEdge;
    context.fillRect(0, FIELD.groundY, FIELD.width, 3);
  }

  /** One polygonal comet: a faceted shell, a bright core and a tapered tail. */
  function drawComet(comet) {
    const gold = comet.kind === KIND_GOLD;
    const sides = comet.kind === KIND_BIG ? 6 : comet.kind === KIND_SMALL ? 4 : 5;
    context.save();
    context.translate(comet.x, comet.y);
    context.rotate(comet.rotation);
    const radius = comet.radius;
    // Tail points away from the fall direction.
    context.beginPath();
    context.moveTo(-radius * 0.5, -radius * 0.4);
    context.lineTo(-radius * 1.8, -radius * 2.2);
    context.lineTo(radius * 0.3, -radius * 0.9);
    context.closePath();
    context.fillStyle = gold ? 'rgba(255,210,31,0.35)' : 'rgba(233,69,96,0.35)';
    context.fill();
    context.beginPath();
    for (let index = 0; index < sides; index += 1) {
      const angle = (index / sides) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (index === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fillStyle = gold ? PALETTE.gold : comet.kind === KIND_BIG ? PALETTE.cometBig : PALETTE.comet;
    context.fill();
    context.strokeStyle = gold ? PALETTE.bullet : PALETTE.cometCore;
    context.lineWidth = 3;
    context.stroke();
    context.beginPath();
    context.arc(0, 0, radius * 0.32, 0, Math.PI * 2);
    context.fillStyle = gold ? PALETTE.bullet : PALETTE.cometCore;
    context.fill();
    context.restore();
  }

  function drawTurret(state) {
    const turret = state.turret;
    const centre = turret.x + turret.width / 2;
    context.fillStyle = PALETTE.domeEdge;
    context.globalAlpha = 0.28;
    context.fillRect(turret.x - 8, turret.y + 26, turret.width + 16, 8);
    context.globalAlpha = 1;
    if (turret.invulnerable > 0 && Math.floor(turret.invulnerable * 12) % 2 === 0) return;
    // Rail-mounted observatory cannon: a trapezoid base, twin prongs and a glowing lens.
    context.fillStyle = PALETTE.turret;
    context.beginPath();
    context.moveTo(turret.x, turret.y + turret.height);
    context.lineTo(turret.x + 14, turret.y + 8);
    context.lineTo(turret.x + turret.width - 14, turret.y + 8);
    context.lineTo(turret.x + turret.width, turret.y + turret.height);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.turretCore;
    context.fillRect(centre - 5, turret.y - 12, 10, 28);
    context.fillStyle = PALETTE.gold;
    context.beginPath();
    context.arc(centre, turret.y + 12, 8, 0, Math.PI * 2);
    context.fill();
  }

  function drawEntities(state) {
    for (let index = 0; index < state.bullets.length; index += 1) {
      const bullet = state.bullets[index];
      context.fillStyle = PALETTE.bullet;
      context.fillRect(bullet.x, bullet.y, bullet.width, bullet.height);
      context.globalAlpha = 0.35;
      context.fillRect(bullet.x - 3, bullet.y + 4, bullet.width + 6, bullet.height);
      context.globalAlpha = 1;
    }
    for (let index = 0; index < state.comets.length; index += 1) drawComet(state.comets[index]);
    for (let index = 0; index < state.sparks.length; index += 1) {
      const spark = state.sparks[index];
      context.globalAlpha = Math.max(0, spark.life / spark.maxLife);
      context.fillStyle = spark.color;
      context.fillRect(spark.x, spark.y, spark.size, spark.size);
    }
    context.globalAlpha = 1;
    drawTurret(state);
  }

  function drawHud(state, best) {
    context.textBaseline = 'top';
    // Score, large, at the top centre.
    text(scoreLabel(state.score), FIELD.width / 2, 18, 44, PALETTE.text, 'center', '800');
    text('SCORE', FIELD.width / 2, 12, 15, PALETTE.muted, 'center', '700');
    // Dome lives in the top-left corner.
    text('DOME', 26, 22, 18, PALETTE.muted, 'left', '700');
    for (let life = 0; life < 3; life += 1) {
      const x = 30 + life * 34;
      context.beginPath();
      context.arc(x + 11, 64, 11, Math.PI, 0);
      context.lineTo(x + 22, 74);
      context.lineTo(x, 74);
      context.closePath();
      context.fillStyle = life < state.lives ? PALETTE.domeEdge : PALETTE.dome;
      context.fill();
    }
    // Wave in the top-right corner.
    text(waveLabel(state.wave), FIELD.width - 26, 22, 26, PALETTE.gold, 'right', '800');
    text(bestLabel(best), FIELD.width - 26, 56, 16, PALETTE.muted, 'right', '600');
    if (state.combo > 1) {
      const pulse = 1 + Math.sin(state.comboTimer * 18) * 0.06;
      context.save();
      context.translate(FIELD.width / 2, 92);
      context.scale(pulse, pulse);
      text(`CHAIN ×${state.combo}`, 0, 0, 30, PALETTE.thread ?? PALETTE.gold, 'center', '800');
      context.restore();
    }
  }

  function drawPanel(title, lines, prompt, titleColor) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(8,8,17,0.88)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.domeEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 84, 54, titleColor ?? PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 24, index === 0 ? PALETTE.text : PALETTE.muted, 'center', '600');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 24, PALETTE.gold, 'center', '700');
  }

  const TITLE_LINES = ['Defend the dome. Shoot falling comets before they land.', 'Move: ← → or A D     Fire: hold Space or mouse', 'Big comets split. Close shots build a CHAIN ×5.'];

  /** Paint one frame: backdrop, field, entities, HUD and the screen's panel over it. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (state.shake > 0) {
      context.translate((Math.random() - 0.5) * state.shake * 14, (Math.random() - 0.5) * state.shake * 10);
    }
    drawBackdrop(state);
    drawDome(state);
    drawGround();
    drawEntities(state);
    if (screen === SCREEN_TITLE) {
      drawHud(state, best);
      drawPanel('COMETFALL', TITLE_LINES, 'Press Space or click to defend', PALETTE.gold);
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) drawPanel('PAUSED', ['The comets are waiting.'], 'Press P to resume', PALETTE.domeEdge);
    else if (screen === SCREEN_OVER) {
      drawPanel('DOME LOST', [`FINAL SCORE  ${finalLabel(state.score)}`, `WAVE REACHED  ${state.wave}   ·   BEST  ${bestLabel(best)}`], 'Press R or click to fly again', PALETTE.danger);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
