// Fully procedural audio (Web Audio API): crystalline click pitch ladder, pops, chimes,
// danger hum, supernova charge + soft cartoon explosion and a layered ambient soundtrack.

const PENTA = [0, 2, 4, 7, 9];

interface Layer {
  gain: GainNode;
}

export class AudioManager {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private bgmBus!: GainNode;
  private bgmFilter!: BiquadFilterNode;
  private bellSend!: GainNode;
  private noise!: AudioBuffer;
  private layers: Layer[] = [];
  private era = 0;
  private dangerTimer: number | null = null;
  private bellTimer: number | null = null;

  sfxVol = 0.7;
  bgmVol = 0.5;
  sfxOn = true;
  bgmOn = true;

  /** Must be called from a user gesture the first time. */
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.build();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private build() {
    const ctx = this.ctx!;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.bgmBus = ctx.createGain();
    this.bgmBus.connect(this.master);

    // noise buffer
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // music chain: layers -> lowpass (slow LFO) -> bgm bus
    this.bgmFilter = ctx.createBiquadFilter();
    this.bgmFilter.type = 'lowpass';
    this.bgmFilter.frequency.value = 900;
    this.bgmFilter.Q.value = 0.6;
    this.bgmFilter.connect(this.bgmBus);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 450;
    lfo.connect(lfoGain);
    lfoGain.connect(this.bgmFilter.frequency);
    lfo.start();

    // echo for bell notes
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = 0.46;
    const fb = ctx.createGain();
    fb.gain.value = 0.42;
    delay.connect(fb);
    fb.connect(delay);
    this.bellSend = ctx.createGain();
    this.bellSend.gain.value = 0.7;
    this.bellSend.connect(delay);
    delay.connect(this.bgmBus);

    const defs: { f: number[]; type: OscillatorType; g: number; trem?: number }[] = [
      { f: [55, 110, 164.81], type: 'sine', g: 0.5 },
      { f: [261.63, 329.63], type: 'triangle', g: 0.13 },
      { f: [196, 246.94], type: 'sine', g: 0.22 },
      { f: [440, 659.25], type: 'triangle', g: 0.06, trem: 0.2 },
      { f: [41.2, 82.41], type: 'sine', g: 0.45 },
      { f: [987.77, 1318.5], type: 'sine', g: 0.035, trem: 0.35 },
    ];
    defs.forEach((def) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.bgmFilter);
      let out: AudioNode = g;
      if (def.trem) {
        const tg = ctx.createGain();
        tg.gain.value = 0.7;
        const l = ctx.createOscillator();
        l.frequency.value = def.trem;
        const lg = ctx.createGain();
        lg.gain.value = 0.3;
        l.connect(lg);
        lg.connect(tg.gain);
        l.start();
        tg.connect(g);
        out = tg;
      }
      def.f.forEach((freq) => {
        for (const det of [-6, 6]) {
          const o = ctx.createOscillator();
          o.type = def.type;
          o.frequency.value = freq;
          o.detune.value = det + (Math.random() - 0.5) * 4;
          const og = ctx.createGain();
          og.gain.value = def.g / def.f.length / 2;
          o.connect(og);
          og.connect(out);
          o.start();
        }
      });
      this.layers.push({ gain: g });
    });

    this.applyVolumes();
    this.setEra(this.era);
    this.bellTimer = window.setInterval(() => this.bell(), 2300);
  }

  // ---------- volume ----------
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.bgmBus.gain.setTargetAtTime(this.bgmOn ? this.bgmVol * 0.35 : 0, t, 0.1);
    this.sfxBus.gain.setTargetAtTime(this.sfxOn ? this.sfxVol : 0, t, 0.05);
  }

  setEra(era: number) {
    this.era = era;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.layers.forEach((l, i) => l.gain.gain.setTargetAtTime(i <= era ? 1 : 0, t, 2.5));
    this.bgmFilter.frequency.setTargetAtTime(700 + era * 260, t, 2);
  }

  private bell() {
    const ctx = this.ctx;
    if (!ctx || !this.bgmOn || document.hidden || Math.random() < 0.25) return;
    const oct = [0, 0, 12, 12, 12, 24][this.era] ?? 0;
    const semi = PENTA[Math.floor(Math.random() * 5)] + oct + (Math.random() < 0.3 ? -12 : 0);
    const f = 440 * Math.pow(2, semi / 12);
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    o.connect(g);
    g.connect(this.bellSend);
    g.connect(this.bgmBus);
    o.start(t);
    o.stop(t + 2);
  }

  // ---------- helpers ----------
  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'sine',
    vol = 0.3,
    slideTo?: number,
    delay = 0,
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noiseBurst(dur: number, vol: number, f0: number, f1: number, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(f0, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.1);
  }

  // ---------- SFX ----------
  click(combo: number) {
    const idx = Math.min(combo, 30);
    const semi = PENTA[idx % 5] + 12 * Math.floor(idx / 5);
    const f = 523.25 * Math.pow(2, semi / 12);
    this.tone(f, 0.22, 'sine', 0.32);
    this.tone(f * 2, 0.14, 'triangle', 0.12);
    this.tone(f * 3.01, 0.07, 'sine', 0.05);
  }
  pop() {
    this.tone(320, 0.11, 'sine', 0.4, 760);
    this.tone(640, 0.06, 'triangle', 0.12, 1200, 0.02);
  }
  chime(level = 0) {
    const base = 523.25 * Math.pow(2, level / 12);
    [0, 4, 7, 12].forEach((s, i) => this.tone(base * Math.pow(2, s / 12), 0.5, 'triangle', 0.22, undefined, i * 0.08));
  }
  fanfare() {
    [0, 4, 7, 12, 16, 19].forEach((s, i) =>
      this.tone(392 * Math.pow(2, s / 12), 0.7, 'triangle', 0.22, undefined, i * 0.09),
    );
    this.noiseBurst(0.9, 0.12, 6000, 400);
  }
  error() {
    this.tone(180, 0.14, 'square', 0.14, 110);
  }
  ability(kind: string) {
    if (kind === 'vent') {
      this.noiseBurst(0.7, 0.3, 5000, 500);
      this.tone(900, 0.5, 'sine', 0.15, 300);
    } else if (kind === 'surge') {
      this.tone(150, 0.8, 'sawtooth', 0.14, 900);
      this.tone(300, 0.8, 'triangle', 0.14, 1800);
    } else {
      this.tone(1200, 0.6, 'sine', 0.2, 200);
      this.tone(800, 0.6, 'triangle', 0.14, 120, 0.05);
    }
  }
  collect() {
    this.tone(880, 0.12, 'sine', 0.25, 1320);
    this.tone(1320, 0.14, 'triangle', 0.15, undefined, 0.07);
  }
  whoosh() {
    this.noiseBurst(1.2, 0.18, 400, 3000);
    this.tone(300, 1, 'sine', 0.08, 1200);
  }
  condense() {
    this.tone(200, 0.2, 'sine', 0.3, 500);
    this.tone(120, 0.3, 'triangle', 0.2, 60, 0.05);
  }
  charge(dur = 1.5) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(900, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(5000, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + dur * 0.95);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    o.connect(f);
    f.connect(g);
    g.connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.1);
  }
  explosion() {
    this.noiseBurst(2.4, 0.7, 4000, 60);
    this.tone(130, 1.4, 'sine', 0.7, 28);
    [0, 7, 12, 16].forEach((s, i) =>
      this.tone(440 * Math.pow(2, -s / 12), 1.6, 'triangle', 0.12, undefined, 0.15 + i * 0.12),
    );
  }
  crunch() {
    // reverse sweep then soft boom
    this.tone(900, 1.5, 'sawtooth', 0.12, 50);
    this.noiseBurst(1.5, 0.2, 5000, 100);
  }

  setDanger(on: boolean) {
    if (on && this.dangerTimer === null) {
      const hum = () => {
        this.tone(55, 0.42, 'square', 0.13);
        this.tone(58, 0.42, 'sawtooth', 0.1);
      };
      hum();
      this.dangerTimer = window.setInterval(hum, 800);
    } else if (!on && this.dangerTimer !== null) {
      clearInterval(this.dangerTimer);
      this.dangerTimer = null;
    }
  }

  dispose() {
    this.setDanger(false);
    if (this.bellTimer) clearInterval(this.bellTimer);
    void this.ctx?.close();
    this.ctx = null;
  }
}
