// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, domeY: 146, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const TURRET = {
  width: 96,
  height: 28,
  speed: 620,
  invulnerable: 1.4,
};

export const DOME = { lives: 3 };

export const BULLET = { width: 7, height: 24, speed: 840, fireInterval: 0.11 };

/**
 * Comets: big ones split into two small ones when shot. A comet that reaches the dome or the
 * turret costs a life. Gold comets appear every third wave and are worth far more.
 */
export const COMET = {
  big: { radius: 38, speed: 150, hp: 2, points: 100, split: 2 },
  small: { radius: 20, speed: 232, hp: 1, points: 60 },
  gold: { radius: 26, speed: 340, hp: 1, points: 500 },
};

/** A near miss (shooting a comet close to the turret) raises the combo multiplier. */
export const COMBO = { nearDistance: 150, window: 2.2, max: 5, tiers: [2, 3, 5] };

export const WAVE = { seconds: 16, max: 12, goldEvery: 3 };

export const SPAWN = { interval: 1.35, minInterval: 0.38, scale: 0.9, maxAlive: 28 };

export const PALETTE = {
  backdrop: '#05040f',
  field: '#0b0a1f',
  dome: '#1b1942',
  domeEdge: '#37e6ff',
  ground: '#141232',
  bullet: '#fff3b0',
  comet: '#ff7043',
  cometCore: '#ffd166',
  cometBig: '#e94560',
  gold: '#ffd21f',
  turret: '#37e6ff',
  turretCore: '#ffffff',
  text: '#f7f3ff',
  muted: '#9e98c7',
  panel: '#171433',
  danger: '#ff4d6d',
  grid: '#211e4a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'cometfall.best';
