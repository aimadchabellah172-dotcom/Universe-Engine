// Static data for the shop: generators, stabilizers, upgrades and dark-matter physics laws.

export interface GenDef {
  id: string;
  icon: string;
  cost: number; // charge
  matter: number; // matter cost
  prod: number; // charge / s per unit
  heat: number; // heat per unit
  mprod: number; // matter / s per unit
}

export interface StabDef {
  id: string;
  icon: string;
  cost: number;
  matter: number;
  cool: number; // heat removed per unit
  recover?: number; // extra stability recovery / s per unit
  safe?: number; // extra safe heat threshold (%) per unit
  risk?: number; // multiplier on random-explosion risk per unit
  conv?: number; // fraction of absorbed heat converted to charge
}

export interface UpgDef {
  id: string;
  icon: string;
  cost: number;
}

export interface PhysDef {
  id: string;
  icon: string;
  dm: number;
}

export const GENERATORS: GenDef[] = [
  { id: 'hydrogen', icon: '⚛️', cost: 15, matter: 0, prod: 1, heat: 0.2, mprod: 0 },
  { id: 'dust', icon: '☁️', cost: 100, matter: 0, prod: 8, heat: 1, mprod: 0 },
  { id: 'rocky', icon: '🪐', cost: 1100, matter: 10, prod: 45, heat: 4, mprod: 0.05 },
  { id: 'gas', icon: '🟠', cost: 12000, matter: 80, prod: 260, heat: 12, mprod: 0.3 },
  { id: 'dwarf', icon: '⭐', cost: 130000, matter: 500, prod: 1400, heat: 35, mprod: 1.5 },
  { id: 'neutron', icon: '💫', cost: 1.4e6, matter: 3500, prod: 7800, heat: 80, mprod: 8 },
];

export const STABILIZERS: StabDef[] = [
  { id: 'coolfield', icon: '❄️', cost: 80, matter: 0, cool: 2, recover: 0.15 },
  { id: 'gshield', icon: '🛡️', cost: 750, matter: 0, cool: 10, safe: 1.5 },
  { id: 'radiator', icon: '🌀', cost: 9500, matter: 50, cool: 35, risk: 0.9 },
  { id: 'minibh', icon: '🕳️', cost: 180000, matter: 1000, cool: 120, conv: 0.2 },
];

export const UPGRADES: UpgDef[] = [
  { id: 'twinspark', icon: '✨', cost: 50 },
  { id: 'plasma', icon: '🔆', cost: 500 },
  { id: 'harmonic', icon: '🎵', cost: 1000 },
  { id: 'softorbits', icon: '🌙', cost: 15000 },
  { id: 'horizon', icon: '🧿', cost: 50000 },
  { id: 'fusion', icon: '☀️', cost: 250000 },
];

export const PHYSICS: PhysDef[] = [
  { id: 'planck', icon: '📐', dm: 5 },
  { id: 'spacetime', icon: '🧊', dm: 10 },
  { id: 'sleep', icon: '😴', dm: 15 },
];

export const GENERATOR_MAP: Record<string, GenDef> = Object.fromEntries(GENERATORS.map((g) => [g.id, g]));
export const STAB_MAP: Record<string, StabDef> = Object.fromEntries(STABILIZERS.map((g) => [g.id, g]));
export const UPG_MAP: Record<string, UpgDef> = Object.fromEntries(UPGRADES.map((g) => [g.id, g]));
export const PHYS_MAP: Record<string, PhysDef> = Object.fromEntries(PHYSICS.map((g) => [g.id, g]));

// Every time you own this many of one generator its output doubles.
export const MILESTONES = [10, 25, 50, 100, 150, 200, 300];
