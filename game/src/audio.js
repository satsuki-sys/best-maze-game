// WebAudio sound for Lanterndeep: every effect is synthesised live,
// so the game ships no audio files and loads nothing from the network.

export class LanternAudio {
  constructor() {
    this.context = null;
    this.muted = false;
    this.master = null;
  }

  wake() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (!Factory) return;
    this.context = new Factory();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(frequency, { type = 'sine', seconds = 0.16, volume = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.context || this.muted) return;
    const start = this.context.currentTime + delay;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  step() {
    this.tone(190 + Math.random() * 40, { type: 'triangle', seconds: 0.05, volume: 0.035 });
  }

  bump() {
    this.tone(96, { type: 'square', seconds: 0.09, volume: 0.06, slideTo: 64 });
  }

  gem() {
    this.tone(1180, { seconds: 0.14, volume: 0.12 });
    this.tone(1760, { seconds: 0.2, volume: 0.09, delay: 0.05 });
  }

  key() {
    [523, 659, 784, 1046].forEach((f, i) => {
      this.tone(f, { type: 'triangle', seconds: 0.28, volume: 0.16, delay: i * 0.09 });
    });
  }

  gateOpen() {
    [392, 523, 659, 784, 1046, 1318].forEach((f, i) => {
      this.tone(f, { type: 'triangle', seconds: 0.5, volume: 0.15, delay: i * 0.11 });
    });
  }

  locked() {
    this.tone(220, { type: 'square', seconds: 0.14, volume: 0.07 });
    this.tone(185, { type: 'square', seconds: 0.2, volume: 0.07, delay: 0.13 });
  }

  portal() {
    this.tone(320, { seconds: 0.42, volume: 0.14, slideTo: 1280 });
    this.tone(1280, { seconds: 0.3, volume: 0.08, slideTo: 480, delay: 0.18 });
  }

  wispHit() {
    this.tone(740, { type: 'sawtooth', seconds: 0.32, volume: 0.1, slideTo: 180 });
  }

  hint() {
    this.tone(880, { seconds: 0.18, volume: 0.1 });
    this.tone(1174, { seconds: 0.26, volume: 0.09, delay: 0.1 });
  }

  win() {
    [523, 659, 784, 1046, 784, 1046, 1318, 1568].forEach((f, i) => {
      this.tone(f, { type: 'triangle', seconds: 0.55, volume: 0.16, delay: i * 0.13 });
    });
  }

  click() {
    this.tone(660, { type: 'triangle', seconds: 0.07, volume: 0.08 });
  }
}
