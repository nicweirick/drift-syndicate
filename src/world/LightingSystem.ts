import * as THREE from 'three';
import { TimeOfDay } from '../types';

export interface LightingUpdateResult {
  darkness: number;
  phaseLabel: string;
}

interface LightingPreset {
  sky: THREE.Color;
  fog: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunOffset: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  darkness: number;
}

/**
 * Solar Riviera Daylight: warm golden-cream Mediterranean sunlight,
 * crisp azure sky, warm honey-sandstone ground bounce (no muddy gray shadows!).
 */
const DAY_PRESET: LightingPreset = {
  sky: new THREE.Color('#89cce0'),
  fog: new THREE.Color('#d7e8ea'),
  sunColor: new THREE.Color(0xfff3d6),
  sunIntensity: 1.56,
  sunOffset: new THREE.Vector3(-58, 92, 44),
  hemiSky: new THREE.Color(0xedf6fc),
  hemiGround: new THREE.Color(0xd9b88f),
  hemiIntensity: 1.02,
  darkness: 0,
};

/**
 * Tuscan Riviera Sunset: molten peach-gold low-angle sun, warm rosé-apricot horizon,
 * rich plum-terracotta shadow bounce & glowing amber café streetlamps.
 */
const SUNSET_PRESET: LightingPreset = {
  sky: new THREE.Color('#eb9a78'),
  fog: new THREE.Color('#e89e82'),
  sunColor: new THREE.Color(0xffaa5c),
  sunIntensity: 1.48,
  sunOffset: new THREE.Vector3(-98, 48, 60),
  hemiSky: new THREE.Color(0xffcba6),
  hemiGround: new THREE.Color(0x6e4c6d),
  hemiIntensity: 0.9,
  darkness: 0.55,
};

/**
 * Mediterranean Midnight: deep navy-indigo coastal sky, crisp silver-blue moonlight,
 * lifted harbor bounce so warm amber café pools, villa windows & lighthouse beam pop!
 */
const NIGHT_PRESET: LightingPreset = {
  sky: new THREE.Color('#142038'),
  fog: new THREE.Color('#1a2946'),
  sunColor: new THREE.Color(0x98bdf5),
  sunIntensity: 0.86,
  sunOffset: new THREE.Vector3(-48, 86, 48),
  hemiSky: new THREE.Color(0x4c6aa8),
  hemiGround: new THREE.Color(0x2d385c),
  hemiIntensity: 0.76,
  darkness: 1.0,
};

const AUTO_CYCLE_SECONDS = 150;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Smooth Day / Sunset / Night / Auto Solar Riviera lighting controller.
 * Zero per-frame heap allocations; keeps shadow camera cleanly centered on sunLight.target.
 */
export class LightingSystem {
  private mode: TimeOfDay = 'day';
  private autoClock = 0;
  private initialized = false;

  private readonly curSky = DAY_PRESET.sky.clone();
  private readonly curFog = DAY_PRESET.fog.clone();
  private readonly curSunColor = DAY_PRESET.sunColor.clone();
  private readonly curSunOffset = DAY_PRESET.sunOffset.clone();
  private readonly curHemiSky = DAY_PRESET.hemiSky.clone();
  private readonly curHemiGround = DAY_PRESET.hemiGround.clone();
  private curSunIntensity = DAY_PRESET.sunIntensity;
  private curHemiIntensity = DAY_PRESET.hemiIntensity;
  private curDarkness = 0;
  private curPhaseLabel = 'DAY';

  private readonly tgtSky = new THREE.Color();
  private readonly tgtFog = new THREE.Color();
  private readonly tgtSunColor = new THREE.Color();
  private readonly tgtSunOffset = new THREE.Vector3();
  private readonly tgtHemiSky = new THREE.Color();
  private readonly tgtHemiGround = new THREE.Color();
  private tgtSunIntensity = DAY_PRESET.sunIntensity;
  private tgtHemiIntensity = DAY_PRESET.hemiIntensity;
  private tgtDarkness = 0;

  public setTimeOfDay(mode: TimeOfDay): void {
    this.mode = mode;
  }

  public getTimeOfDay(): TimeOfDay {
    return this.mode;
  }

  public getDarkness(): number {
    return this.curDarkness;
  }

  public getPhaseLabel(): string {
    return this.curPhaseLabel;
  }

  public getSunOffset(): { x: number; y: number; z: number } {
    return {
      x: this.curSunOffset.x,
      y: this.curSunOffset.y,
      z: this.curSunOffset.z,
    };
  }

  private blendPresets(a: LightingPreset, b: LightingPreset, t: number): void {
    this.tgtSky.copy(a.sky).lerp(b.sky, t);
    this.tgtFog.copy(a.fog).lerp(b.fog, t);
    this.tgtSunColor.copy(a.sunColor).lerp(b.sunColor, t);
    this.tgtSunOffset.copy(a.sunOffset).lerp(b.sunOffset, t);
    this.tgtHemiSky.copy(a.hemiSky).lerp(b.hemiSky, t);
    this.tgtHemiGround.copy(a.hemiGround).lerp(b.hemiGround, t);
    this.tgtSunIntensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * t;
    this.tgtHemiIntensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * t;
    this.tgtDarkness = a.darkness + (b.darkness - a.darkness) * t;
  }

  private copyPreset(p: LightingPreset): void {
    this.tgtSky.copy(p.sky);
    this.tgtFog.copy(p.fog);
    this.tgtSunColor.copy(p.sunColor);
    this.tgtSunOffset.copy(p.sunOffset);
    this.tgtHemiSky.copy(p.hemiSky);
    this.tgtHemiGround.copy(p.hemiGround);
    this.tgtSunIntensity = p.sunIntensity;
    this.tgtHemiIntensity = p.hemiIntensity;
    this.tgtDarkness = p.darkness;
  }

  public updateLighting(
    dt: number,
    timeOfDay: TimeOfDay,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    scene: THREE.Scene,
  ): LightingUpdateResult {
    this.mode = timeOfDay;
    const safeDt = Math.min(Math.max(dt, 0), 0.1);

    if (timeOfDay === 'day') {
      this.copyPreset(DAY_PRESET);
      this.curPhaseLabel = 'DAY';
    } else if (timeOfDay === 'sunset') {
      this.copyPreset(SUNSET_PRESET);
      this.curPhaseLabel = 'SUNSET';
    } else if (timeOfDay === 'night') {
      this.copyPreset(NIGHT_PRESET);
      this.curPhaseLabel = 'NIGHT';
    } else {
      this.autoClock = (this.autoClock + safeDt) % AUTO_CYCLE_SECONDS;
      const p = this.autoClock / AUTO_CYCLE_SECONDS;
      if (p < 0.28) {
        this.copyPreset(DAY_PRESET);
        this.curPhaseLabel = 'DAY';
      } else if (p < 0.44) {
        const k = smoothstep(0.28, 0.44, p);
        this.blendPresets(DAY_PRESET, SUNSET_PRESET, k);
        this.curPhaseLabel = k > 0.45 ? 'SUNSET' : 'DAY';
      } else if (p < 0.58) {
        const k = smoothstep(0.44, 0.58, p);
        this.blendPresets(SUNSET_PRESET, NIGHT_PRESET, k);
        this.curPhaseLabel = k > 0.5 ? 'NIGHT' : 'SUNSET';
      } else if (p < 0.78) {
        this.copyPreset(NIGHT_PRESET);
        this.curPhaseLabel = 'NIGHT';
      } else if (p < 0.9) {
        const k = smoothstep(0.78, 0.9, p);
        this.blendPresets(NIGHT_PRESET, SUNSET_PRESET, k);
        this.curPhaseLabel = k > 0.5 ? 'SUNSET' : 'NIGHT';
      } else {
        const k = smoothstep(0.9, 1.0, p);
        this.blendPresets(SUNSET_PRESET, DAY_PRESET, k);
        this.curPhaseLabel = k > 0.5 ? 'DAY' : 'SUNSET';
      }
    }

    const alpha = !this.initialized ? 1 : 1 - Math.exp(-3.8 * safeDt);
    this.initialized = true;

    this.curSky.lerp(this.tgtSky, alpha);
    this.curFog.lerp(this.tgtFog, alpha);
    this.curSunColor.lerp(this.tgtSunColor, alpha);
    this.curSunOffset.lerp(this.tgtSunOffset, alpha);
    this.curHemiSky.lerp(this.tgtHemiSky, alpha);
    this.curHemiGround.lerp(this.tgtHemiGround, alpha);
    this.curSunIntensity += (this.tgtSunIntensity - this.curSunIntensity) * alpha;
    this.curHemiIntensity += (this.tgtHemiIntensity - this.curHemiIntensity) * alpha;
    this.curDarkness += (this.tgtDarkness - this.curDarkness) * alpha;

    sunLight.color.copy(this.curSunColor);
    sunLight.intensity = this.curSunIntensity;
    sunLight.position.set(
      sunLight.target.position.x + this.curSunOffset.x,
      this.curSunOffset.y,
      sunLight.target.position.z + this.curSunOffset.z,
    );

    hemiLight.color.copy(this.curHemiSky);
    hemiLight.groundColor.copy(this.curHemiGround);
    hemiLight.intensity = this.curHemiIntensity;

    if (scene.background instanceof THREE.Color) {
      scene.background.copy(this.curSky);
    } else {
      scene.background = this.curSky.clone();
    }

    if (scene.fog instanceof THREE.Fog || scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(this.curFog);
    }

    return {
      darkness: this.curDarkness,
      phaseLabel: this.curPhaseLabel,
    };
  }
}
