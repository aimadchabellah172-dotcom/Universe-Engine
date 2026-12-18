import type { GameState } from './GameState';
import { GENERATORS, STABILIZERS, MILESTONES, GENERATOR_MAP } from './ShopData';
import { ERAS } from './Eras';

export const GROWTH = 1.15;

/** New price = base × 1.15 ^ owned */
export function itemCost(base: number, owned: number): number {
  return Math.ceil(base * Math.pow(GROWTH, owned));
}

export function milestoneMult(n: number): number {
  let m = 1;
  for (const t of MILESTONES) if (n >= t) m *= 2;
  return m;
}

export function nextMilestone(n: number): number | null {
  for (const t of MILESTONES) if (n < t) return t;
  return null;
}

export function mods(s: GameState) {
  return {
    click: s.ach.spark ? 1.1 : 1,
    prod: s.ach.power ? 1.05 : 1,
    heat: s.ach.edge ? 0.95 : 1,
    planets: s.ach.worlds ? 1.1 : 1,
    dmGain: s.ach.nova ? 1.2 : 1,
    comboMax: 30 + (s.ach.lightning ? 25 : 0),
    cometTime: 10 + (s.ach.comet ? 3 : 0),
    start: s.ach.cosmic ? 1.25 : 1,
  };
}

export function globalMult(s: GameState): number {
  const m = mods(s);
  let g = m.prod;
  if (s.physics.planck) g *= 1.5;
  g *= 1 + 0.05 * s.lifetimeDM;
  if (s.surgeT > 0) g *= 5;
  if (s.boostT > 0) g *= 3;
  return g;
}

export function genMult(s: GameState, id: string): number {
  const n = s.owned[id] || 0;
  let m = milestoneMult(n);
  const m2 = mods(s);
  if (id === 'hydrogen' && s.upgrades.harmonic) m *= 2;
  if (id === 'rocky') {
    if (s.upgrades.softorbits) m *= 2;
    m *= m2.planets;
  }
  if (id === 'gas') m *= m2.planets;
  if ((id === 'dwarf' || id === 'neutron') && s.upgrades.fusion) m *= 3;
  return m;
}

export function productionPerSec(s: GameState): number {
  const g = globalMult(s);
  let total = 0;
  for (const def of GENERATORS) {
    const n = s.owned[def.id] || 0;
    if (n > 0) total += n * def.prod * genMult(s, def.id);
  }
  // Micro black holes convert part of the heat they absorb into charge
  const bh = s.owned.minibh || 0;
  if (bh > 0) total += bh * 120 * 0.2;
  return total * g;
}

export function genRate(s: GameState, id: string): number {
  return (s.owned[id] || 0) * GENERATOR_MAP[id].prod * genMult(s, id) * globalMult(s);
}

export function matterPerSec(s: GameState): number {
  let t = 0;
  for (const def of GENERATORS) t += (s.owned[def.id] || 0) * def.mprod;
  return t * (s.physics.planck ? 1.5 : 1) * (1 + 0.05 * s.lifetimeDM);
}

export function heatMultFor(s: GameState, id: string): number {
  let m = mods(s).heat;
  if (s.physics.spacetime) m *= 0.8;
  if (id === 'rocky' && s.upgrades.softorbits) m *= 0.85;
  return m;
}

export function heatLoad(s: GameState): number {
  let t = 0;
  for (const def of GENERATORS) t += (s.owned[def.id] || 0) * def.heat * heatMultFor(s, def.id);
  return t;
}

export function cooling(s: GameState): number {
  let t = 0;
  for (const def of STABILIZERS) t += (s.owned[def.id] || 0) * def.cool;
  return t;
}

export const heatCapacity = (s: GameState) => ERAS[s.era].heatCapacity;

export function targetHeat(s: GameState): number {
  return (Math.max(0, heatLoad(s) - cooling(s)) / heatCapacity(s)) * 100;
}

export function safeLimit(s: GameState): number {
  return 75 + Math.min(15, (s.owned.gshield || 0) * 1.5);
}

export function recoveryRate(s: GameState): number {
  return 1.5 + Math.min(4.5, (s.owned.coolfield || 0) * 0.15);
}

export function riskMult(s: GameState): number {
  return Math.pow(0.9, s.owned.radiator || 0);
}

export function comboMult(combo: number): number {
  return 1 + combo * 0.02;
}

export function clickValue(s: GameState, combo = 0): number {
  let v = 1;
  if (s.upgrades.twinspark) v *= 2;
  if (s.upgrades.plasma) v *= 3;
  v *= mods(s).click;
  if (s.surgeT > 0) v *= 5;
  if (s.boostT > 0) v *= 3;
  if (s.upgrades.plasma) v += 0.01 * productionPerSec(s);
  return v * comboMult(combo);
}

export function dmPotential(runCharge: number): number {
  return Math.floor(Math.pow(Math.max(0, runCharge) / 1e4, 0.4));
}

export function supernovaDM(s: GameState): number {
  return Math.max(1, Math.floor(dmPotential(s.runCharge) * 0.5 * mods(s).dmGain));
}

export function crunchDM(s: GameState): number {
  return Math.max(3, Math.floor(dmPotential(s.runCharge) * 1.5));
}

export function runScore(s: GameState): number {
  return Math.floor(s.runCharge * (1 + 0.5 * s.era));
}

export function startCharge(s: GameState): number {
  return Math.floor((10 + (s.physics.planck ? 500 : 0)) * mods(s).start);
}

const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
export function fmt(n: number, dec = 0): string {
  if (!isFinite(n)) return '∞';
  if (n < 0) return '-' + fmt(-n, dec);
  if (n < 1000) return dec > 0 && n < 100 ? n.toFixed(dec).replace(/\.?0+$/, '') : Math.floor(n).toString();
  const i = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(n) / 3));
  const v = n / Math.pow(1000, i);
  return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + SUFFIX[i];
}

export function fmtTime(sec: number): string {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return (h > 0 ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
}
