import type { GameState } from './GameState';

export interface AchDef {
  id: string;
  icon: string;
  check: (s: GameState) => boolean;
}

export const ACHIEVEMENTS: AchDef[] = [
  { id: 'spark', icon: '👆', check: (s) => s.stats.clicks >= 100 },
  { id: 'power', icon: '🔋', check: (s) => s.stats.totalCharge >= 10000 },
  { id: 'edge', icon: '😰', check: (s) => s.edgeDone },
  { id: 'worlds', icon: '🌍', check: (s) => (s.owned.rocky || 0) + (s.owned.gas || 0) >= 5 },
  { id: 'nova', icon: '💥', check: (s) => s.stats.supernovas >= 1 && s.lifetimeDM > 0 },
  { id: 'lightning', icon: '⚡', check: (s) => s.clickTimes.length >= 50 },
  { id: 'comet', icon: '☄️', check: (s) => s.stats.comets >= 5 },
  { id: 'cosmic', icon: '🌌', check: (s) => s.stats.crunches >= 1 },
];

export function checkAchievements(s: GameState): string[] {
  const out: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!s.ach[a.id] && a.check(s)) {
      s.ach[a.id] = true;
      out.push(a.id);
    }
  }
  return out;
}
