import { GENERATOR_MAP, STAB_MAP, UPG_MAP, PHYS_MAP } from './ShopData';
import {
  itemCost,
  productionPerSec,
  matterPerSec,
  targetHeat,
  safeLimit,
  recoveryRate,
  riskMult,
  clickValue,
  mods,
  supernovaDM,
  crunchDM,
  runScore,
  startCharge,
} from './Economy';
import { updateEra, crunchReady } from './Eras';
import { tickAbilities } from './Abilities';
import { checkAchievements } from './Achievements';

export type Phase = 'menu' | 'playing' | 'paused' | 'exploding' | 'crunching' | 'gameover';

export interface ScoreEntry {
  score: number;
  dm: number;
  era: number;
  kind: 'supernova' | 'crunch';
  time: number;
  date: number;
}

export interface Summary extends ScoreEntry {
  runCharge: number;
  rank: number; // 1-based rank in the high-score table (0 = not placed)
}

const SAVE_KEY = 'universe-engine-save-v1';
const SCORE_KEY = 'universe-engine-scores-v1';
export const EXPLODE_TIME = 1.6;
export const CRUNCH_TIME = 2.4;

type Listener = (...args: any[]) => void;

export class GameState {
  phase: Phase = 'menu';
  listeners: Record<string, Listener[]> = {};

  // ---- persistent ----
  dm = 0;
  lifetimeDM = 0;
  physics: Record<string, boolean> = {};
  ach: Record<string, boolean> = {};
  stats = { clicks: 0, totalCharge: 0, supernovas: 0, crunches: 0, comets: 0, maxCombo: 0, playTime: 0 };
  highScores: ScoreEntry[] = [];

  // ---- run ----
  charge = 0;
  matter = 0;
  runCharge = 0;
  runMatter = 0;
  runTime = 0;
  heat = 0;
  stability = 100;
  owned: Record<string, number> = {};
  upgrades: Record<string, boolean> = {};
  era = 0;

  // ---- transient ----
  combo = 0;
  comboTimer = 0;
  cooldowns: Record<string, number> = {};
  surgeT = 0;
  boostT = 0;
  clickTimes: number[] = [];
  clock = 0;
  edgeArmed = false;
  edgeDone = false;
  prod = 0;
  mps = 0;
  phaseT = 0;
  summary: Summary | null = null;
  offlineGain = 0;
  hasSave = false;
  private achTimer = 0;
  private saveTimer = 0;

  constructor() {
    this.loadScores();
    this.load();
    this.resetRun(false);
    if (this.hasSave) this.loadRun();
    this.prod = productionPerSec(this);
  }

  // ---------- events ----------
  on(evt: string, fn: Listener): () => void {
    (this.listeners[evt] ||= []).push(fn);
    return () => {
      this.listeners[evt] = this.listeners[evt].filter((f) => f !== fn);
    };
  }
  emit(evt: string, ...args: unknown[]) {
    (this.listeners[evt] || []).forEach((f) => f(...args));
  }

  // ---------- resource helpers ----------
  addCharge(n: number) {
    this.charge += n;
    this.runCharge += n;
    this.stats.totalCharge += n;
  }
  addMatter(n: number) {
    this.matter += n;
    this.runMatter += n;
  }

  // ---------- actions ----------
  tapCore(): { value: number; combo: number } | null {
    if (this.phase !== 'playing') return null;
    if (this.comboTimer > 0) this.combo = Math.min(this.combo + 1, mods(this).comboMax);
    else this.combo = 1;
    this.comboTimer = 1.1;
    if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
    const value = clickValue(this, this.combo);
    this.addCharge(value);
    this.stats.clicks++;
    this.clickTimes.push(this.clock);
    return { value, combo: this.combo };
  }

  canAfford(cost: number, matter: number) {
    return this.charge >= cost && this.matter >= matter;
  }

  private pay(cost: number, matter: number) {
    this.charge -= cost;
    this.matter -= matter;
  }

  costOf(kind: 'gen' | 'stab', id: string): { charge: number; matter: number } {
    const d = kind === 'gen' ? GENERATOR_MAP[id] : STAB_MAP[id];
    const n = this.owned[id] || 0;
    return { charge: itemCost(d.cost, n), matter: d.matter ? itemCost(d.matter, n) : 0 };
  }

  buy(kind: 'gen' | 'stab' | 'upg' | 'phys', id: string): boolean {
    if (this.phase !== 'playing') return false;
    if (kind === 'gen' || kind === 'stab') {
      const c = this.costOf(kind, id);
      if (!this.canAfford(c.charge, c.matter)) return false;
      this.pay(c.charge, c.matter);
      this.owned[id] = (this.owned[id] || 0) + 1;
    } else if (kind === 'upg') {
      const d = UPG_MAP[id];
      if (this.upgrades[id] || this.charge < d.cost) return false;
      this.charge -= d.cost;
      this.upgrades[id] = true;
    } else {
      const d = PHYS_MAP[id];
      if (this.physics[id] || this.dm < d.dm) return false;
      this.dm -= d.dm;
      this.physics[id] = true;
    }
    this.prod = productionPerSec(this);
    this.emit('buy', kind, id);
    return true;
  }

  condense(fraction: number): number {
    if (this.phase !== 'playing') return 0;
    const spend = Math.floor(this.charge * fraction);
    const gain = Math.floor(spend / 100);
    if (gain < 1) return 0;
    this.charge -= gain * 100;
    this.addMatter(gain);
    return gain;
  }

  // ---------- simulation ----------
  update(dt: number) {
    if (this.phase === 'exploding' || this.phase === 'crunching') {
      this.phaseT += dt;
      if (this.phase === 'exploding' && this.phaseT >= EXPLODE_TIME) this.finishSupernova();
      else if (this.phase === 'crunching' && this.phaseT >= CRUNCH_TIME) this.finishCrunch();
      return;
    }
    if (this.phase !== 'playing') return;

    this.clock += dt;
    this.runTime += dt;
    this.stats.playTime += dt;
    tickAbilities(this, dt);

    // production
    this.prod = productionPerSec(this);
    this.mps = matterPerSec(this);
    this.addCharge(this.prod * dt);
    if (this.mps > 0) this.addMatter(this.mps * dt);

    // combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    while (this.clickTimes.length && this.clickTimes[0] < this.clock - 10) this.clickTimes.shift();

    // heat
    const target = targetHeat(this);
    this.heat += (target - this.heat) * (1 - Math.exp(-dt * 0.8));
    if (this.surgeT > 0) this.heat += 10 * dt;
    this.heat = Math.max(0, Math.min(100, this.heat));

    // stability
    const safe = safeLimit(this);
    if (this.heat > safe) {
      let drop = 0.15 + (this.heat - safe) * 0.12;
      if (this.stability < 20 && this.upgrades.horizon) drop *= 0.75;
      this.stability -= drop * dt;
    } else {
      this.stability = Math.min(100, this.stability + recoveryRate(this) * dt);
    }
    if (this.stability < 5) this.edgeArmed = true;
    if (this.edgeArmed && this.stability > 50) this.edgeDone = true;

    // random explosion risk when critically unstable
    if (this.stability < 10 && this.stability > 0 && Math.random() < 0.05 * riskMult(this) * dt) {
      this.stability = 0;
    }
    if (this.stability <= 0) {
      this.stability = 0;
      this.beginSupernova();
      return;
    }

    // eras
    const adv = updateEra(this);
    if (adv !== null) this.emit('era', adv);

    // achievements
    this.achTimer += dt;
    if (this.achTimer > 0.25) {
      this.achTimer = 0;
      for (const id of checkAchievements(this)) this.emit('ach', id);
    }

    // autosave
    this.saveTimer += dt;
    if (this.saveTimer > 10) {
      this.saveTimer = 0;
      this.save();
    }
  }

  // ---------- prestige ----------
  beginSupernova() {
    if (this.phase !== 'playing') return;
    this.phase = 'exploding';
    this.phaseT = 0;
    this.emit('explodeStart', 'supernova');
  }

  beginCrunch(): boolean {
    if (this.phase !== 'playing' || !crunchReady(this)) return false;
    this.phase = 'crunching';
    this.phaseT = 0;
    this.emit('explodeStart', 'crunch');
    return true;
  }

  private recordScore(entry: ScoreEntry): number {
    this.highScores.push(entry);
    this.highScores.sort((a, b) => b.score - a.score);
    const idx = this.highScores.indexOf(entry);
    this.highScores = this.highScores.slice(0, 10);
    try {
      localStorage.setItem(SCORE_KEY, JSON.stringify(this.highScores));
    } catch {
      /* ignore */
    }
    return idx >= 0 && idx < 10 ? idx + 1 : 0;
  }

  private finish(kind: 'supernova' | 'crunch') {
    const dmGain = kind === 'supernova' ? supernovaDM(this) : crunchDM(this);
    const entry: ScoreEntry = {
      score: runScore(this),
      dm: dmGain,
      era: this.era,
      kind,
      time: this.runTime,
      date: Date.now(),
    };
    const runCharge = this.runCharge;
    this.dm += dmGain;
    this.lifetimeDM += dmGain;
    if (kind === 'supernova') this.stats.supernovas++;
    else this.stats.crunches++;
    const rank = this.recordScore(entry);
    this.summary = { ...entry, runCharge, rank };
    this.resetRun(true);
    for (const id of checkAchievements(this)) this.emit('ach', id);
    this.phase = 'gameover';
    this.save();
    this.emit(kind === 'supernova' ? 'supernova' : 'crunch', this.summary);
  }

  private finishSupernova() {
    this.finish('supernova');
  }
  private finishCrunch() {
    this.finish('crunch');
  }

  /** Instant restart after game over. */
  restart() {
    if (this.phase !== 'gameover') return;
    this.phase = 'playing';
    this.summary = null;
    this.emit('restart');
  }

  resetRun(keepEdge: boolean) {
    this.runCharge = 0;
    this.runMatter = 0;
    this.runTime = 0;
    this.heat = 0;
    this.stability = 100;
    this.owned = {};
    this.upgrades = {};
    this.era = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.cooldowns = {};
    this.surgeT = 0;
    this.boostT = 0;
    this.clickTimes = [];
    this.edgeArmed = false;
    if (!keepEdge) this.edgeDone = !!this.ach.edge;
    else this.edgeDone = !!this.ach.edge;
    this.matter = 0;
    this.charge = startCharge(this);
    this.prod = 0;
  }

  // ---------- persistence ----------
  private runPayload() {
    return {
      charge: this.charge,
      matter: this.matter,
      runCharge: this.runCharge,
      runMatter: this.runMatter,
      runTime: this.runTime,
      heat: this.heat,
      stability: this.stability,
      owned: this.owned,
      upgrades: this.upgrades,
      era: this.era,
    };
  }

  save() {
    if (this.phase === 'menu') return;
    // don't persist mid-explosion
    if (this.phase === 'exploding' || this.phase === 'crunching') return;
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          v: 1,
          ts: Date.now(),
          dm: this.dm,
          lifetimeDM: this.lifetimeDM,
          physics: this.physics,
          ach: this.ach,
          stats: this.stats,
          run: this.runPayload(),
        }),
      );
      this.hasSave = true;
    } catch {
      /* ignore */
    }
  }

  private savedRun: any = null;

  private load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      this.dm = d.dm || 0;
      this.lifetimeDM = d.lifetimeDM || 0;
      this.physics = d.physics || {};
      this.ach = d.ach || {};
      this.stats = { ...this.stats, ...(d.stats || {}) };
      this.savedRun = d.run || null;
      this.hasSave = true;
      this.savedTs = d.ts || Date.now();
    } catch {
      /* corrupt save */
    }
  }
  private savedTs = 0;

  private loadScores() {
    try {
      const raw = localStorage.getItem(SCORE_KEY);
      if (raw) this.highScores = JSON.parse(raw);
    } catch {
      /* ignore */
    }
  }

  private loadRun() {
    const r = this.savedRun;
    if (!r) return;
    this.charge = r.charge ?? 0;
    this.matter = r.matter ?? 0;
    this.runCharge = r.runCharge ?? 0;
    this.runMatter = r.runMatter ?? 0;
    this.runTime = r.runTime ?? 0;
    this.heat = r.heat ?? 0;
    this.stability = Math.max(5, r.stability ?? 100);
    this.owned = r.owned || {};
    this.upgrades = r.upgrades || {};
    this.era = r.era || 0;
    this.edgeDone = !!this.ach.edge;
    // offline progress (needs the "Sleeping Production" physics law)
    if (this.physics.sleep && this.savedTs) {
      const secs = Math.min(8 * 3600, Math.max(0, (Date.now() - this.savedTs) / 1000));
      const gain = productionPerSec(this) * 0.5 * secs;
      if (gain > 1 && secs > 30) {
        this.addCharge(gain);
        this.offlineGain = gain;
      }
    }
  }

  wipe() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
    this.dm = 0;
    this.lifetimeDM = 0;
    this.physics = {};
    this.ach = {};
    this.stats = { clicks: 0, totalCharge: 0, supernovas: 0, crunches: 0, comets: 0, maxCombo: 0, playTime: 0 };
    this.hasSave = false;
    this.resetRun(false);
    this.phase = 'menu';
    this.summary = null;
  }

  get crunchReady() {
    return crunchReady(this);
  }
}
