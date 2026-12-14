(function (global) {
  'use strict';

  const DoceTurno = (global.DoceTurno = global.DoceTurno || {});

  class SoundManager {
    constructor() {
      this.enabled = true;
      this.ctx = null;
      this.settings = { effectsVolume: 100, ambienceVolume: 55 };
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    tone(freq, duration, type, volume, delay, spatial = null, channel = 'effects') {
      const slider = channel === 'ambience' ? this.settings.ambienceVolume : this.settings.effectsVolume;
      const level = (volume ?? 0.08) * slider / 100 * (spatial?.gain ?? 1);
      if (level <= 0) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + (delay || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(level, now);
      gain.gain.exponentialRampToValueAtTime(Math.min(0.001, level * 0.15), now + duration);
      osc.connect(gain);
      if (spatial && ctx.createStereoPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(spatial.pan, now);
        gain.connect(panner);
        panner.connect(ctx.destination);
      } else {
        gain.connect(ctx.destination);
      }
      osc.start(now);
      osc.stop(now + duration);
    }

    playClick() {
      this.tone(520, 0.06, 'triangle', 0.06);
    }

    playSuccess() {
      this.tone(587, 0.09, 'sine', 0.07, 0);
      this.tone(880, 0.14, 'sine', 0.07, 0.07);
    }

    playCash() {
      this.tone(987, 0.08, 'triangle', 0.08, 0);
      this.tone(1318, 0.16, 'triangle', 0.08, 0.07);
    }

    playQteBoost() {
      this.tone(660, 0.07, 'sine', 0.09, 0);
      this.tone(990, 0.09, 'sine', 0.09, 0.05);
      this.tone(1320, 0.12, 'sine', 0.08, 0.1);
    }

    playStationReady(spatial) {
      this.tone(784, 0.10, 'triangle', 0.065, 0.05, spatial);
      this.tone(1175, 0.20, 'sine', 0.07, 0.13, spatial);
    }

    playStationAmbience(type, spatial) {
      if (type === 'espresso') {
        this.tone(135, 0.30, 'triangle', 0.055, 0, spatial, 'ambience');
        this.tone(310, 0.11, 'triangle', 0.025, 0.10, spatial, 'ambience');
      } else if (type === 'mixer') {
        this.tone(164, 0.23, 'triangle', 0.05, 0, spatial, 'ambience');
      } else if (type === 'oven') {
        this.tone(88, 0.40, 'sine', 0.05, 0, spatial, 'ambience');
      }
    }

    playError() {
      this.tone(220, 0.14, 'sawtooth', 0.06, 0);
      this.tone(165, 0.18, 'sawtooth', 0.06, 0.1);
    }

    playComplaint() {
      this.tone(310, 0.12, 'sawtooth', 0.07, 0);
      this.tone(230, 0.16, 'sawtooth', 0.07, 0.11);
      this.tone(175, 0.22, 'sawtooth', 0.06, 0.22);
    }

    playBell() {
      this.tone(1046, 0.25, 'sine', 0.09, 0);
      this.tone(1568, 0.35, 'sine', 0.06, 0.05);
    }

    playLevelUp() {
      this.tone(523, 0.1, 'triangle', 0.08, 0);
      this.tone(659, 0.1, 'triangle', 0.08, 0.09);
      this.tone(784, 0.12, 'triangle', 0.08, 0.18);
      this.tone(1046, 0.22, 'triangle', 0.09, 0.28);
    }
  }

  DoceTurno.SoundManager = SoundManager;
})(window);
