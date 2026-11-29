// Tumbleworks — Physics Sandbox: tiny synthesised sounds.
// No audio files: every thunk, pop and boom is a WebAudio oscillator shaped
// in code, so the game still loads with zero network requests. Audio starts
// only after the player's first pointer gesture, as browsers require.

export class ImpactSounds {
  constructor() {
    this.audio = null;
    this.enabled = true;
    this.lastThudAt = 0;
    this.lastPopAt = 0;
  }

  // Create the AudioContext lazily on the first user gesture.
  unlock() {
    if (this.audio) {
      if (this.audio.state === 'suspended') this.audio.resume().catch(() => {});
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.audio = new AudioContext();
    } catch {
      this.audio = null;
    }
  }

  // A falling-pitch sine thump: the thud of a landing.
  thud(strength) {
    if (!this.audio || !this.enabled) return;
    const now = performance.now();
    if (now - this.lastThudAt < 90) return; // one thud at most per 90 ms
    this.lastThudAt = now;
    const t = this.audio.currentTime;
    const osc = this.audio.createOscillator();
    const gain = this.audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120 + strength * 60, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    gain.gain.setValueAtTime(Math.min(0.25, 0.05 + strength * 0.15), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain).connect(this.audio.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  // A bright blip when a joint snaps or a star is knocked off. Throttled
  // like the thud: one snap can break several joints at once, and without
  // the gate the stacked blips clip.
  pop() {
    if (!this.audio || !this.enabled) return;
    const now = performance.now();
    if (now - this.lastPopAt < 70) return;
    this.lastPopAt = now;
    const t = this.audio.currentTime;
    const osc = this.audio.createOscillator();
    const gain = this.audio.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.08);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain).connect(this.audio.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  // A low boom for the bomb: a falling sawtooth under a noise swell.
  boom() {
    if (!this.audio || !this.enabled) return;
    const t = this.audio.currentTime;
    const osc = this.audio.createOscillator();
    const gain = this.audio.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 0.4);
    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(gain).connect(this.audio.destination);
    osc.start(t);
    osc.stop(t + 0.46);
  }
}
