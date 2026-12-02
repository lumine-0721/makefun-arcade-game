// Synthesised sound effects: short WebAudio oscillator/envelope blips, no files and no network.
// The context is created on the first user gesture and may be absent in headless screenshot runs.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (muted) return null;
    if (context === null) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      try {
        context = new AudioContextClass();
      } catch {
        muted = true;
        return null;
      }
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  /** One blip: a frequency slide with an exponential decay, coloured by `type`. */
  function blip(frequency, endFrequency, duration, type, volume) {
    const ctx = ensure();
    if (ctx === null) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  return {
    shoot() { blip(760, 300, 0.07, 'square', 0.035); },
    hit() { blip(180, 90, 0.16, 'sawtooth', 0.08); },
    split() { blip(520, 240, 0.2, 'triangle', 0.06); },
    hurt() { blip(140, 48, 0.42, 'sawtooth', 0.12); },
    gold() { blip(980, 1560, 0.24, 'sine', 0.09); },
    wave() { blip(420, 840, 0.3, 'sine', 0.07); },
    over() { blip(320, 60, 0.7, 'triangle', 0.1); },
  };
}
