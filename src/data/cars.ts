import type { CarCustomization, CarSpec, CarUpgrades } from '../types';

export const DEFAULT_CAR_ID = 'kitsune-s15';

export const DEFAULT_CAR_UPGRADES: CarUpgrades = {
  engine: 0,
  driftKit: 0,
  nitro: 0,
  armor: 0,
};

export const CARS: CarSpec[] = [
  {
    id: 'kitsune-s15',
    name: 'Kitsune S15',
    subtitle: 'Balanced JDM street drift icon',
    price: 0,
    defaultUnlocked: true,
    bodyStyle: 'jdm',
    defaultColor: '#f5f7fa',
    accentColor: '#1b1e28',
    stats: {
      speed: 68,
      drift: 82,
      handling: 78,
      armor: 60,
    },
    tuning: {
      maxSpeed: 50,
      accel: 38,
      turnRate: 2.75,
      driftGrip: 0.48,
      driftBoost: 1.12,
      nitroPower: 1.42,
      mass: 1.0,
      enginePitch: 1.0,
      driftScoreMult: 1.0,
      smokeStyle: 'iridescent',
    },
  },
  {
    id: 'pocket-rocket',
    name: 'Pocket Rocket',
    subtitle: 'Featherweight corner-carving hot hatch',
    price: 0,
    defaultUnlocked: true,
    bodyStyle: 'hatch',
    defaultColor: '#ffd23f',
    accentColor: '#232733',
    stats: {
      speed: 62,
      drift: 74,
      handling: 92,
      armor: 52,
    },
    tuning: {
      maxSpeed: 47,
      accel: 42,
      turnRate: 3.15,
      driftGrip: 0.58,
      driftBoost: 1.15,
      nitroPower: 1.38,
      mass: 0.85,
      enginePitch: 1.24,
      driftScoreMult: 1.05,
      smokeStyle: 'classic',
    },
  },
  {
    id: 'panda-86',
    name: 'Panda 86',
    subtitle: 'Featherlight pop-up touge drift legend',
    price: 900,
    defaultUnlocked: false,
    bodyStyle: 'retro',
    defaultColor: '#f4f5f7',
    accentColor: '#1e222e',
    stats: {
      speed: 70,
      drift: 88,
      handling: 86,
      armor: 55,
    },
    tuning: {
      maxSpeed: 52,
      accel: 41,
      turnRate: 3.0,
      driftGrip: 0.46,
      driftBoost: 1.18,
      nitroPower: 1.42,
      mass: 0.9,
      enginePitch: 1.18,
      driftScoreMult: 1.15,
      smokeStyle: 'classic',
    },
  },
  {
    id: 'vice-muscle',
    name: 'Vice Interceptor',
    subtitle: 'Heavy V8 bruiser built to smash & slide',
    price: 1500,
    defaultUnlocked: false,
    bodyStyle: 'muscle',
    defaultColor: '#00d9ff',
    accentColor: '#1a202c',
    stats: {
      speed: 78,
      drift: 78,
      handling: 64,
      armor: 92,
    },
    tuning: {
      maxSpeed: 55,
      accel: 40,
      turnRate: 2.45,
      driftGrip: 0.42,
      driftBoost: 1.16,
      nitroPower: 1.48,
      mass: 1.45,
      enginePitch: 0.76,
      driftScoreMult: 1.15,
      smokeStyle: 'classic',
    },
  },
  {
    id: 'dune-bruiser',
    name: 'Dune Bruiser',
    subtitle: 'Lifted widebody street pickup built for jumps & rams',
    price: 2400,
    defaultUnlocked: false,
    bodyStyle: 'truck',
    defaultColor: '#ff6b35',
    accentColor: '#ffd23f',
    stats: {
      speed: 76,
      drift: 76,
      handling: 70,
      armor: 98,
    },
    tuning: {
      maxSpeed: 56,
      accel: 43,
      turnRate: 2.55,
      driftGrip: 0.44,
      driftBoost: 1.18,
      nitroPower: 1.5,
      mass: 1.65,
      enginePitch: 0.72,
      driftScoreMult: 1.2,
      smokeStyle: 'inferno',
    },
  },
  {
    id: 'sakura-gtr',
    name: 'Sakura GT-R',
    subtitle: 'Twin-turbo touge weapon with razor traction',
    price: 3500,
    defaultUnlocked: false,
    bodyStyle: 'tuner',
    defaultColor: '#e63946',
    accentColor: '#181b24',
    stats: {
      speed: 85,
      drift: 88,
      handling: 86,
      armor: 72,
    },
    tuning: {
      maxSpeed: 59,
      accel: 46,
      turnRate: 2.9,
      driftGrip: 0.5,
      driftBoost: 1.2,
      nitroPower: 1.52,
      mass: 1.12,
      enginePitch: 1.1,
      driftScoreMult: 1.25,
      smokeStyle: 'iridescent',
    },
  },
  {
    id: 'kuro-gt',
    name: 'Kuro GT-40',
    subtitle: 'Wide low-slung Le Mans street endurance racer',
    price: 5000,
    defaultUnlocked: false,
    bodyStyle: 'gt',
    defaultColor: '#2563eb',
    accentColor: '#00d9ff',
    stats: {
      speed: 91,
      drift: 86,
      handling: 90,
      armor: 74,
    },
    tuning: {
      maxSpeed: 62,
      accel: 49,
      turnRate: 2.98,
      driftGrip: 0.54,
      driftBoost: 1.22,
      nitroPower: 1.55,
      mass: 1.1,
      enginePitch: 1.16,
      driftScoreMult: 1.32,
      smokeStyle: 'cyber',
    },
  },
  {
    id: 'valkyrie-outrun',
    name: 'Valkyrie Wedge',
    subtitle: 'Low-slung retro supercar built for velocity',
    price: 6500,
    defaultUnlocked: false,
    bodyStyle: 'super',
    defaultColor: '#8338ec',
    accentColor: '#00d9ff',
    stats: {
      speed: 95,
      drift: 90,
      handling: 88,
      armor: 68,
    },
    tuning: {
      maxSpeed: 64,
      accel: 51,
      turnRate: 2.95,
      driftGrip: 0.52,
      driftBoost: 1.24,
      nitroPower: 1.58,
      mass: 1.05,
      enginePitch: 1.3,
      driftScoreMult: 1.4,
      smokeStyle: 'iridescent',
    },
  },
  {
    id: 'golden-apex',
    name: 'Syndicate Apex',
    subtitle: 'Obsidian & gold underground boss hyper-drifter',
    price: 10000,
    defaultUnlocked: false,
    bodyStyle: 'boss',
    defaultColor: '#232733',
    accentColor: '#ffd23f',
    stats: {
      speed: 98,
      drift: 98,
      handling: 94,
      armor: 88,
    },
    tuning: {
      maxSpeed: 68,
      accel: 55,
      turnRate: 3.1,
      driftGrip: 0.46,
      driftBoost: 1.3,
      nitroPower: 1.65,
      mass: 1.3,
      enginePitch: 0.92,
      driftScoreMult: 1.6,
      smokeStyle: 'golden',
    },
  },
  {
    id: 'phantom-v12',
    name: 'Phantom V12',
    subtitle: 'Stealth twin-fin hyper-drifter with plasma trail',
    price: 14000,
    defaultUnlocked: false,
    bodyStyle: 'hyper',
    defaultColor: '#1a1d2b',
    accentColor: '#ff2e97',
    stats: {
      speed: 100,
      drift: 100,
      handling: 98,
      armor: 90,
    },
    tuning: {
      maxSpeed: 72,
      accel: 58,
      turnRate: 3.2,
      driftGrip: 0.47,
      driftBoost: 1.34,
      nitroPower: 1.72,
      mass: 1.34,
      enginePitch: 1.28,
      driftScoreMult: 1.75,
      smokeStyle: 'cyber',
    },
  },
];

export function getCarById(id: string): CarSpec {
  return CARS.find((car) => car.id === id) ?? CARS[0];
}

export function getDefaultUnlockedCarIds(): string[] {
  return CARS.filter((car) => car.defaultUnlocked).map((car) => car.id);
}

export function getDefaultCarCustomization(spec: CarSpec): CarCustomization {
  return {
    spoiler: 'stock',
    underglow: 'none',
    smokeStyle: spec.tuning.smokeStyle,
  };
}

function clampLvl(v: number | undefined): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(3, Math.floor(v)));
}

export function getEffectiveMaxNitro(upgrades?: CarUpgrades): number {
  const nitroLvl = clampLvl(upgrades?.nitro);
  return 100 + nitroLvl * 15;
}

export function getEffectiveCarSpec(
  spec: CarSpec,
  upgrades?: CarUpgrades,
  custom?: CarCustomization
): CarSpec {
  const eng = clampLvl(upgrades?.engine);
  const drift = clampLvl(upgrades?.driftKit);
  const nitro = clampLvl(upgrades?.nitro);
  const armor = clampLvl(upgrades?.armor);

  const engMult = 1 + eng * 0.07;
  const driftMult = 1 + drift * 0.1;
  const nitroMult = 1 + nitro * 0.1;
  const armorMult = 1 + armor * 0.12;

  return {
    ...spec,
    stats: {
      speed: Math.min(100, Math.round(spec.stats.speed + eng * 4 + nitro * 2)),
      drift: Math.min(100, Math.round(spec.stats.drift + drift * 5)),
      handling: Math.min(100, Math.round(spec.stats.handling + drift * 3 + eng * 1)),
      armor: Math.min(100, Math.round(spec.stats.armor + armor * 7)),
    },
    tuning: {
      ...spec.tuning,
      maxSpeed: Number((spec.tuning.maxSpeed * engMult).toFixed(2)),
      accel: Number((spec.tuning.accel * engMult).toFixed(2)),
      turnRate: Number((spec.tuning.turnRate * (1 + drift * 0.03)).toFixed(3)),
      driftBoost: Number((spec.tuning.driftBoost * driftMult).toFixed(3)),
      driftScoreMult: Number((spec.tuning.driftScoreMult * driftMult).toFixed(3)),
      nitroPower: Number((spec.tuning.nitroPower * nitroMult).toFixed(3)),
      mass: Number((spec.tuning.mass * armorMult).toFixed(3)),
      smokeStyle: custom?.smokeStyle ?? spec.tuning.smokeStyle,
    },
  };
}
