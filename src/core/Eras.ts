import type { GameState } from './GameState';
import { productionPerSec } from './Economy';

export interface EraDef {
  id: number;
  camera: number; // base camera distance
  heatCapacity: number; // heat units that equal 100% on the gauge
  color: string; // UI accent
}

export const ERAS: EraDef[] = [
  { id: 0, camera: 9, heatCapacity: 100, color: '#ffe066' },
  { id: 1, camera: 14, heatCapacity: 120, color: '#c58bff' },
  { id: 2, camera: 24, heatCapacity: 300, color: '#ffb23f' },
  { id: 3, camera: 44, heatCapacity: 1000, color: '#7fb4ff' },
  { id: 4, camera: 40, heatCapacity: 4000, color: '#ff7a59' },
  { id: 5, camera: 62, heatCapacity: 15000, color: '#6ef0ff' },
];

export const GOALS = {
  charge1: 1000,
  charge2: 50000,
  matter2: 100,
  heat2: 70,
  planets3: 5,
  prod4: 1_000_000,
  dm5: 10,
  charge6: 1e9,
};

/** Progress 0..1 toward entering era `idx` (idx >= 1). 1 means the conditions are met. */
export function eraProgress(s: GameState, idx: number): number {
  const c = (v: number) => Math.max(0, Math.min(1, v));
  switch (idx) {
    case 1:
      return c(s.runCharge / GOALS.charge1);
    case 2: {
      const p = Math.min(c(s.runCharge / GOALS.charge2), c(s.runMatter / GOALS.matter2));
      return s.heat < GOALS.heat2 ? p : Math.min(p, 0.99);
    }
    case 3:
      return c(((s.owned.rocky || 0) + (s.owned.gas || 0)) / GOALS.planets3);
    case 4:
      return c(productionPerSec(s) / GOALS.prod4);
    case 5:
      return c(s.lifetimeDM / GOALS.dm5);
    case 6:
      return c(s.runCharge / GOALS.charge6);
    default:
      return 0;
  }
}

export function updateEra(s: GameState): number | null {
  let advanced: number | null = null;
  while (s.era < 5 && eraProgress(s, s.era + 1) >= 1) {
    s.era += 1;
    advanced = s.era;
  }
  return advanced;
}

export function crunchReady(s: GameState): boolean {
  return s.era >= 5 && eraProgress(s, 6) >= 1;
}
