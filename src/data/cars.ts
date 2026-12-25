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
    subtitle: 'Riviera cobalt & cream GT drift coupe',
    price: 0,
    defaultUnlocked: true,
    bodyStyle: 'jdm',
    defaultColor: '#2463a8',
    accentColor: '#f5ecd9',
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
      smokeStyle: 'classic',
    },
  },
  {
    id: 'pocket-rocket',
    name: 'Pocket Rocket',
    subtitle: 'Turin Heist Hatch — agile Italian Job bullion getaway icon',
    price: 0,
    defaultUnlocked: true,
    bodyStyle: 'hatch',
    defaultColor: '#c84b31',
    accentColor: '#f5ecd9',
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
    subtitle: 'Featherlight pop-up cliffside drift legend',
    price: 900,
    defaultUnlocked: false,
    bodyStyle: 'retro',
    defaultColor: '#f5ecd9',
    accentColor: '#4a3525',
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
    subtitle: 'Heavy V8 grand tourer built to smash & slide',
    price: 1500,
    defaultUnlocked: false,
    bodyStyle: 'muscle',
    defaultColor: '#3caea3',
    accentColor: '#f5ecd9',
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
    id: 'mini-sovrano-sc',
    name: 'Mini Sovrano S/C',
    subtitle: 'Supercharged 60s Turin heist icon — razor nimble, screaming blower',
    price: 1600,
    defaultUnlocked: false,
    bodyStyle: 'mini_sc',
    defaultColor: '#1f6f54',
    accentColor: '#f5ecd9',
    stats: {
      speed: 70,
      drift: 94,
      handling: 96,
      armor: 58,
    },
    tuning: {
      maxSpeed: 48.5,
      accel: 46,
      turnRate: 3.25,
      driftGrip: 0.44,
      driftBoost: 1.24,
      nitroPower: 1.46,
      mass: 0.88,
      enginePitch: 1.32,
      supercharged: true,
      driftScoreMult: 1.2,
      smokeStyle: 'classic',
    },
  },
  {
    id: 'dune-bruiser',
    name: 'Dune Bruiser',
    subtitle: 'Lifted terracotta coastal truck built for jumps & rams',
    price: 2400,
    defaultUnlocked: false,
    bodyStyle: 'truck',
    defaultColor: '#c84b31',
    accentColor: '#f2c14e',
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
    subtitle: 'Twin-turbo bougainvillea corniche weapon',
    price: 3500,
    defaultUnlocked: false,
    bodyStyle: 'tuner',
    defaultColor: '#c94c7c',
    accentColor: '#f5ecd9',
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
      smokeStyle: 'sakura',
    },
  },
  {
    id: 'kuro-gt',
    name: 'Kuro GT-40',
    subtitle: 'Wide low-slung Grand Prix endurance coupe',
    price: 5000,
    defaultUnlocked: false,
    bodyStyle: 'gt',
    defaultColor: '#1d4f8a',
    accentColor: '#f2c14e',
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
    subtitle: 'Low-slung Italian supercar built for coastal speed',
    price: 6500,
    defaultUnlocked: false,
    bodyStyle: 'super',
    defaultColor: '#d4533b',
    accentColor: '#f5ecd9',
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
    subtitle: 'Midnight navy & sunlit gold Riviera boss hyper-drifter',
    price: 10000,
    defaultUnlocked: false,
    bodyStyle: 'boss',
    defaultColor: '#1d2d44',
    accentColor: '#f2c14e',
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
    subtitle: 'Espresso-carbon twin-fin Monaco hyper-drifter',
    price: 14000,
    defaultUnlocked: false,
    bodyStyle: 'hyper',
    defaultColor: '#3a2718',
    accentColor: '#f2c14e',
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
      smokeStyle: 'golden',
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
