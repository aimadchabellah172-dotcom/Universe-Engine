import type { GameState } from './GameState';

export interface AbilityDef {
  id: string;
  icon: string;
  cooldown: number;
  duration: number;
  key: string;
}

export const ABILITIES: AbilityDef[] = [
  { id: 'vent', icon: '❄️', cooldown: 45, duration: 0, key: 'Q' },
  { id: 'surge', icon: '🔥', cooldown: 90, duration: 15, key: 'W' },
  { id: 'pull', icon: '🧲', cooldown: 120, duration: 0, key: 'E' },
];

export function abilityReady(s: GameState, id: string): boolean {
  return (s.cooldowns[id] || 0) <= 0;
}

/** Applies the immediate state effects of an ability. Returns false if on cooldown. */
export function activateAbility(s: GameState, id: string): boolean {
  const def = ABILITIES.find((a) => a.id === id);
  if (!def || !abilityReady(s, id) || s.phase !== 'playing') return false;
  s.cooldowns[id] = def.cooldown;
  if (id === 'vent') {
    s.heat *= 0.6;
    s.stability = Math.min(100, s.stability + 20);
  } else if (id === 'surge') {
    s.surgeT = def.duration;
  }
  return true;
}

export function tickAbilities(s: GameState, dt: number) {
  for (const a of ABILITIES) {
    if ((s.cooldowns[a.id] || 0) > 0) s.cooldowns[a.id] = Math.max(0, s.cooldowns[a.id] - dt);
  }
  if (s.surgeT > 0) s.surgeT = Math.max(0, s.surgeT - dt);
  if (s.boostT > 0) s.boostT = Math.max(0, s.boostT - dt);
}
