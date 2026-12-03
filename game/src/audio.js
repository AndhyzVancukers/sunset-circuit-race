// Sunset Circuit — sound, all synthesised live with WebAudio: no audio files.
// Engine hum follows speed, tyres hiss in a drift, and short blips mark the
// countdown, checkpoints and the finish fanfare.

export function createSound() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
    } catch {
      return false;
    }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();

    // Looping filtered noise for tyre skids.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    band.Q.value = 0.8;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(skidGain);
    skidGain.connect(ctx.destination);
    noise.start();
    return true;
  }

  function blip(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() { if (ensure() && ctx.state === 'suspended') void ctx.resume(); },
    setMuted(m) {
      muted = m;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
    },
    isMuted() { return muted; },
    /** Engine pitch and volume follow the player's speed ratio 0..1. */
    engine(ratio, racing) {
      if (!ctx || muted) return;
      const target = racing ? 0.05 + ratio * 0.075 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      const freq = 62 + ratio * 175;
      engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, ctx.currentTime, 0.06);
    },
    skid(on) {
      if (!ctx || muted) return;
      skidGain.gain.setTargetAtTime(on ? 0.05 : 0, ctx.currentTime, 0.05);
    },
    count(final) { blip(final ? 880 : 440, final ? 0.5 : 0.16, 'square', 0.12); },
    checkpoint() { blip(660, 0.12, 'sine', 0.14); blip(990, 0.16, 'sine', 0.1, 0.09); },
    thud() { blip(90, 0.14, 'sine', 0.2); },
    fanfare() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => blip(f, 0.34, 'triangle', 0.16, i * 0.13));
      blip(1319, 0.6, 'triangle', 0.14, 0.56);
    },
  };
}
