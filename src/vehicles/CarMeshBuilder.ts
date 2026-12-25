import * as THREE from 'three';
import { UNDERGLOW_HEX } from '../types';
import type {
  CarBodyStyle,
  CarCustomization,
  CarSpec,
  SpoilerStyle,
  UnderglowColor,
  VehicleState,
} from '../types';

export interface PlayerCarHandle {
  group: THREE.Group;
  updateVisuals: (state: VehicleState, dt: number) => void;
  setColor: (hex: string) => void;
  setSpoiler: (style: SpoilerStyle) => void;
  setUnderglow: (color: UnderglowColor) => void;
  setNightMode: (darkness: number) => void;
  getRearWheelOffsets: () => { trackHalf: number; rearZ: number; wheelRadius: number };
  dispose: () => void;
}

export interface PoliceCarHandle {
  group: THREE.Group;
  updateVisuals: (dt: number, speed: number, steerAngle: number, sirenOn: boolean) => void;
  setNightMode: (darkness: number) => void;
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Shared Solar Riviera glow & fallback resources (singleton, never disposed per car)
// ---------------------------------------------------------------------------
let sharedToonGradient: THREE.DataTexture | null = null;
let sharedUnderglowTex: THREE.Texture | null = null;
let sharedHeadlightBeamTex: THREE.Texture | null = null;

/**
 * Retained for API compatibility; warm sunlit 4-band ramp.
 */
export function getVehicleToonGradient(): THREE.DataTexture {
  if (!sharedToonGradient) {
    const data = new Uint8Array([
      138, 126, 114, 255,
      188, 180, 168, 255,
      232, 226, 218, 255,
      255, 252, 246, 255,
    ]);
    const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    sharedToonGradient = tex;
  }
  return sharedToonGradient;
}

function createFallbackWhiteTex(): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

function getUnderglowTexture(): THREE.Texture {
  if (sharedUnderglowTex) return sharedUnderglowTex;
  if (typeof document === 'undefined') {
    sharedUnderglowTex = createFallbackWhiteTex();
    return sharedUnderglowTex;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.75, 'rgba(255,255,255,0.28)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  sharedUnderglowTex = tex;
  return tex;
}

function getHeadlightBeamTexture(): THREE.Texture {
  if (sharedHeadlightBeamTex) return sharedHeadlightBeamTex;
  if (typeof document === 'undefined') {
    sharedHeadlightBeamTex = createFallbackWhiteTex();
    return sharedHeadlightBeamTex;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    const grad = ctx.createLinearGradient(64, 128, 64, 0);
    grad.addColorStop(0.0, 'rgba(255, 245, 204, 0.92)');
    grad.addColorStop(0.45, 'rgba(255, 240, 186, 0.44)');
    grad.addColorStop(1.0, 'rgba(255, 240, 186, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(52, 128);
    ctx.lineTo(76, 128);
    ctx.lineTo(124, 0);
    ctx.lineTo(4, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  sharedHeadlightBeamTex = tex;
  return tex;
}

// ---------------------------------------------------------------------------
// Solar Riviera Satin-Glossy European Coachwork Material Factories
// (ZERO harsh black inverted-hull outlines or wireframes!)
// ---------------------------------------------------------------------------
interface BuildContext {
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
}

function createPaintMat(
  ctx: BuildContext,
  color: THREE.ColorRepresentation,
  roughness = 0.28,
  metalness = 0.22
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
  ctx.disposableMats.push(mat);
  return mat;
}

function createTrimMat(
  ctx: BuildContext,
  color: THREE.ColorRepresentation,
  roughness = 0.56,
  metalness = 0.14
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
  ctx.disposableMats.push(mat);
  return mat;
}

function createChromeMat(
  ctx: BuildContext,
  color: THREE.ColorRepresentation = 0xeaf0f5
): THREE.MeshStandardMaterial {
  // Balanced metalness (0.46) + slight warm specular glow so silver/chrome gleams cleanly without an envMap
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.18,
    metalness: 0.46,
    emissive: 0x262422,
    emissiveIntensity: 0.4,
  });
  ctx.disposableMats.push(mat);
  return mat;
}

function createGoldMat(ctx: BuildContext): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf0be42,
    roughness: 0.24,
    metalness: 0.44,
    emissive: 0x332206,
    emissiveIntensity: 0.3,
  });
  ctx.disposableMats.push(mat);
  return mat;
}

function createGlassMat(
  ctx: BuildContext,
  color: THREE.ColorRepresentation = 0x1e2c3c
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.14,
    metalness: 0.34,
  });
  ctx.disposableMats.push(mat);
  return mat;
}

function createBasicMat(
  ctx: BuildContext,
  params: THREE.MeshBasicMaterialParameters
): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial(params);
  ctx.disposableMats.push(mat);
  return mat;
}

interface PartOptions {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

function addPart(
  ctx: BuildContext,
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  opts: PartOptions = {}
): THREE.Mesh {
  ctx.disposableGeos.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
  if (opts.rx || opts.ry || opts.rz) {
    mesh.rotation.set(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0);
  }
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  parent.add(mesh);
  return mesh;
}

/**
 * Create a clean tapered wedge / extruded side-profile body centered in X.
 * Points are in (z, y) pairs where +Z is front, +Y is up.
 */
function createSideProfileGeo(
  pointsZY: Array<[number, number]>,
  width: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pointsZY[0][0], pointsZY[0][1]);
  for (let i = 1; i < pointsZY.length; i++) {
    shape.lineTo(pointsZY[i][0], pointsZY[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

interface WheelRig {
  frontSteerPivots: THREE.Group[];
  spinHubs: THREE.Group[];
  trackHalf: number;
  rearZ: number;
  wheelRadius: number;
}

function addWheelSet(
  ctx: BuildContext,
  root: THREE.Group,
  config: {
    frontZ: number;
    rearZ: number;
    trackHalf: number;
    radius: number;
    rearRadius?: number;
    width: number;
    rearWidth?: number;
    rimColor: THREE.ColorRepresentation;
    spokeColor: THREE.ColorRepresentation;
  }
): WheelRig {
  const tireMat = createTrimMat(ctx, 0x2a2420, 0.86, 0.04); // Warm sun-dusted tire rubber
  const rimMat = createChromeMat(ctx, config.rimColor);
  const spokeMat = createPaintMat(ctx, config.spokeColor, 0.3, 0.35);
  const hubMat = createTrimMat(ctx, 0x26201c, 0.55, 0.2);

  const frontSteerPivots: THREE.Group[] = [];
  const spinHubs: THREE.Group[] = [];

  const positions: Array<{ x: number; z: number; isFront: boolean; sideSign: number }> = [
    { x: config.trackHalf, z: config.frontZ, isFront: true, sideSign: 1 },
    { x: -config.trackHalf, z: config.frontZ, isFront: true, sideSign: -1 },
    { x: config.trackHalf, z: config.rearZ, isFront: false, sideSign: 1 },
    { x: -config.trackHalf, z: config.rearZ, isFront: false, sideSign: -1 },
  ];

  for (const pos of positions) {
    const r = pos.isFront ? config.radius : (config.rearRadius ?? config.radius);
    const w = pos.isFront ? config.width : (config.rearWidth ?? config.width);

    const mount = new THREE.Group();
    mount.position.set(pos.x, r, pos.z);
    root.add(mount);

    const spinHub = new THREE.Group();
    mount.add(spinHub);
    spinHubs.push(spinHub);
    if (pos.isFront) {
      frontSteerPivots.push(mount);
    }

    const tireGeo = new THREE.CylinderGeometry(r, r, w, 16);
    tireGeo.rotateZ(Math.PI / 2);
    addPart(ctx, spinHub, tireGeo, tireMat);

    const rimGeo = new THREE.CylinderGeometry(r * 0.67, r * 0.67, w + 0.036, 14);
    rimGeo.rotateZ(Math.PI / 2);
    addPart(ctx, spinHub, rimGeo, rimMat, { castShadow: false });

    const dishGeo = new THREE.CylinderGeometry(r * 0.52, r * 0.52, w + 0.052, 12);
    dishGeo.rotateZ(Math.PI / 2);
    addPart(ctx, spinHub, dishGeo, hubMat, { castShadow: false });

    const outerFaceX = pos.sideSign * (w * 0.5 + 0.032);
    for (let s = 0; s < 5; s++) {
      const ang = (s / 5) * Math.PI * 2;
      const spokeGeo = new THREE.BoxGeometry(0.038, r * 0.96, r * 0.17);
      const spoke = new THREE.Mesh(spokeGeo, spokeMat);
      ctx.disposableGeos.push(spokeGeo);
      spoke.position.set(outerFaceX, 0, 0);
      spoke.rotation.x = ang;
      spinHub.add(spoke);
    }

    const capGeo = new THREE.CylinderGeometry(r * 0.19, r * 0.19, w + 0.075, 10);
    capGeo.rotateZ(Math.PI / 2);
    addPart(ctx, spinHub, capGeo, rimMat, { castShadow: false });
  }

  return {
    frontSteerPivots,
    spinHubs,
    trackHalf: config.trackHalf,
    rearZ: config.rearZ,
    wheelRadius: config.rearRadius ?? config.radius,
  };
}

interface FlameRig {
  groups: THREE.Group[];
  outerMats: THREE.MeshBasicMaterial[];
}

function addExhaustFlames(
  ctx: BuildContext,
  bodyGroup: THREE.Group,
  pipePositions: Array<{ x: number; y: number; z: number }>,
  outerColor: THREE.ColorRepresentation
): FlameRig {
  const groups: THREE.Group[] = [];
  const outerMats: THREE.MeshBasicMaterial[] = [];

  for (const p of pipePositions) {
    const fg = new THREE.Group();
    fg.position.set(p.x, p.y, p.z);
    fg.visible = false;
    bodyGroup.add(fg);

    const outerGeo = new THREE.ConeGeometry(0.24, 1.55, 10);
    outerGeo.rotateX(-Math.PI / 2);
    outerGeo.translate(0, 0, -0.75);
    ctx.disposableGeos.push(outerGeo);
    const outerMat = createBasicMat(ctx, {
      color: outerColor,
      transparent: true,
      opacity: 0.9,
    });
    outerMats.push(outerMat);
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    fg.add(outerMesh);

    const innerGeo = new THREE.ConeGeometry(0.13, 1.0, 10);
    innerGeo.rotateX(-Math.PI / 2);
    innerGeo.translate(0, 0, -0.48);
    ctx.disposableGeos.push(innerGeo);
    const innerMat = createBasicMat(ctx, {
      color: 0xfffbe6,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    fg.add(innerMesh);

    groups.push(fg);
  }

  return { groups, outerMats };
}

interface ShadowHandle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

function addContactShadow(
  ctx: BuildContext,
  root: THREE.Group,
  width: number,
  length: number
): ShadowHandle {
  // Soft warm dark-espresso ground contact shadow matching Solar Riviera lighting!
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  ctx.disposableGeos.push(geo);
  const mat = createBasicMat(ctx, {
    color: 0x2b1d13,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.072;
  mesh.renderOrder = 2;
  root.add(mesh);
  return { mesh, mat };
}

interface UnderglowRig {
  poolGroup: THREE.Group;
  poolMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  tubeMeshes: THREE.Mesh[];
  tubeMat: THREE.MeshBasicMaterial;
}

function addUnderglowRig(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  width: number,
  length: number
): UnderglowRig {
  const poolGroup = new THREE.Group();
  poolGroup.position.y = 0.05;
  poolGroup.visible = false;
  root.add(poolGroup);

  // Outer wide neon ground wash (+25% larger for bold unmistakable glow even on lifted trucks!)
  const outerW = (width + 1.5) * 1.25;
  const outerL = (length + 1.5) * 1.25;
  const poolGeo = new THREE.PlaneGeometry(outerW, outerL);
  poolGeo.rotateX(-Math.PI / 2);
  ctx.disposableGeos.push(poolGeo);
  const poolMat = createBasicMat(ctx, {
    map: getUnderglowTexture(),
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  const poolMesh = new THREE.Mesh(poolGeo, poolMat);
  poolMesh.renderOrder = 3;
  poolGroup.add(poolMesh);

  // Intense inner neon core right beneath the chassis sills
  const coreGeo = new THREE.PlaneGeometry(width + 1.0, length + 0.9);
  coreGeo.rotateX(-Math.PI / 2);
  ctx.disposableGeos.push(coreGeo);
  const coreMat = createBasicMat(ctx, {
    map: getUnderglowTexture(),
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.position.y = 0.004;
  coreMesh.renderOrder = 4;
  poolGroup.add(coreMesh);

  const tubeMat = createBasicMat(ctx, {
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.96,
  });
  const tubeMeshes: THREE.Mesh[] = [];
  const tubeLen = Math.max(2.0, length * 0.58);
  const sideX = width * 0.48;
  for (const side of [-1, 1]) {
    const tubeGeo = new THREE.BoxGeometry(0.1, 0.08, tubeLen);
    ctx.disposableGeos.push(tubeGeo);
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.position.set(side * sideX, 0.22, 0);
    tube.visible = false;
    body.add(tube);
    tubeMeshes.push(tube);
  }

  return { poolGroup, poolMat, coreMat, tubeMeshes, tubeMat };
}

interface HeadlightBeamRig {
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
}

function addHeadlightBeams(
  ctx: BuildContext,
  root: THREE.Group,
  frontZ: number,
  lampSpacingX: number
): HeadlightBeamRig {
  const group = new THREE.Group();
  group.visible = false;
  root.add(group);

  const mat = createBasicMat(ctx, {
    map: getHeadlightBeamTexture(),
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });

  const beamLength = 11.5;
  const beamWidth = 3.8;
  for (const side of [-1, 1]) {
    const geo = new THREE.PlaneGeometry(beamWidth, beamLength);
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI);
    ctx.disposableGeos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(side * lampSpacingX, 0.09, frontZ + beamLength * 0.48);
    mesh.renderOrder = 3;
    group.add(mesh);
  }

  return { group, mat };
}

interface SpoilerMount {
  y: number;
  z: number;
  width: number;
}

interface SpoilerRig {
  groups: Record<SpoilerStyle, THREE.Group>;
}

function buildCustomSpoilers(
  ctx: BuildContext,
  body: THREE.Group,
  stockGroup: THREE.Group,
  mount: SpoilerMount,
  paintMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): SpoilerRig {
  const espressoCarbonMat = createTrimMat(ctx, 0x332720, 0.42, 0.22);

  // 1. Classic European Ducktail Spoiler
  const ducktail = new THREE.Group();
  ducktail.visible = false;
  addPart(ctx, ducktail, new THREE.BoxGeometry(mount.width * 0.94, 0.22, 0.32), paintMat, {
    x: 0,
    y: mount.y + 0.13,
    z: mount.z - 0.08,
    rx: -0.44,
  });
  addPart(ctx, ducktail, new THREE.BoxGeometry(mount.width * 0.92, 0.055, 0.1), accentMat, {
    x: 0,
    y: mount.y + 0.24,
    z: mount.z - 0.18,
    rx: -0.44,
  });
  body.add(ducktail);

  // 2. Motorsport GT Wing
  const gt = new THREE.Group();
  gt.visible = false;
  const gtY = mount.y + 0.56;
  const gtZ = mount.z - 0.08;
  addPart(ctx, gt, new THREE.BoxGeometry(mount.width * 1.04, 0.08, 0.44), espressoCarbonMat, {
    x: 0,
    y: gtY,
    z: gtZ,
    rx: -0.11,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, gt, new THREE.BoxGeometry(0.08, 0.58, 0.22), espressoCarbonMat, {
      x: side * (mount.width * 0.28),
      y: mount.y + 0.28,
      z: mount.z + 0.02,
      rx: -0.16,
    });
    addPart(ctx, gt, new THREE.BoxGeometry(0.075, 0.34, 0.56), accentMat, {
      x: side * (mount.width * 0.52),
      y: gtY - 0.02,
      z: gtZ,
    });
  }
  body.add(gt);

  // 3. Twin-Deck Grand Prix Time-Attack Wing
  const twin = new THREE.Group();
  twin.visible = false;
  const lowerY = mount.y + 0.45;
  const upperY = mount.y + 0.82;
  const twinZ = mount.z - 0.12;
  addPart(ctx, twin, new THREE.BoxGeometry(mount.width * 1.06, 0.075, 0.42), espressoCarbonMat, {
    x: 0,
    y: lowerY,
    z: twinZ + 0.04,
    rx: -0.08,
  });
  addPart(ctx, twin, new THREE.BoxGeometry(mount.width * 1.12, 0.075, 0.38), espressoCarbonMat, {
    x: 0,
    y: upperY,
    z: twinZ - 0.1,
    rx: -0.18,
  });
  addPart(ctx, twin, new THREE.BoxGeometry(mount.width * 1.1, 0.055, 0.1), paintMat, {
    x: 0,
    y: upperY + 0.065,
    z: twinZ - 0.27,
    rx: -0.32,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, twin, new THREE.BoxGeometry(0.08, 0.82, 0.22), espressoCarbonMat, {
      x: side * (mount.width * 0.3),
      y: mount.y + 0.41,
      z: mount.z - 0.04,
      rx: -0.14,
    });
    addPart(ctx, twin, new THREE.BoxGeometry(0.08, 0.66, 0.7), paintMat, {
      x: side * (mount.width * 0.55),
      y: mount.y + 0.64,
      z: twinZ - 0.04,
    });
  }
  body.add(twin);

  return {
    groups: {
      stock: stockGroup,
      ducktail,
      gt,
      twin,
    },
  };
}

// ---------------------------------------------------------------------------
// Individual Car Body Builders (Solar Riviera glossy European coachwork!)
// ---------------------------------------------------------------------------
interface BodyBuildResult {
  wheelRig: WheelRig;
  flameRig: FlameRig;
  taillightMats: THREE.MeshBasicMaterial[];
  brakeHaloMeshes: THREE.Mesh[];
  contactShadow: ShadowHandle;
  stockSpoilerGroup: THREE.Group;
  spoilerMount: SpoilerMount;
  shadowWidth: number;
  shadowLength: number;
  frontLampZ: number;
  lampSpacingX: number;
}

function buildJdmStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): BodyBuildResult {
  // Hero Solar Riviera Grand Touring Coupe (honoring the cobalt-blue & racing-cream coupe in mockup_solar_riviera!)
  const espressoMat = createTrimMat(ctx, 0x352922, 0.5, 0.16);
  const chromeMat = createChromeMat(ctx);
  const glassMat = createGlassMat(ctx, 0x1e2c3e);
  const sheenMat = createBasicMat(ctx, { color: 0xfff8e6, transparent: true, opacity: 0.34 });
  const headlightMat = createBasicMat(ctx, { color: 0xfff8d6 });
  const tailMat = createBasicMat(ctx, { color: 0xd4382c });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff3b2f,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.58, 5.12);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.44,
    rearZ: -1.36,
    trackHalf: 1.12,
    radius: 0.41,
    width: 0.36,
    rearWidth: 0.42,
    rimColor: 0xeef2f6, // Vintage Grand Prix bright polished silver rims!
    spokeColor: 0xd5dce3,
  });

  // Sleek satin-glossy Riviera GT fastback coupe hull
  const hullGeo = createSideProfileGeo(
    [
      [-2.38, 0.34],
      [-2.44, 0.78],
      [-2.18, 0.94],
      [-1.35, 0.98],
      [1.15, 0.94],
      [2.18, 0.74],
      [2.44, 0.56],
      [2.42, 0.28],
      [1.92, 0.24],
      [-2.12, 0.24],
    ],
    2.14
  );
  addPart(ctx, body, hullGeo, paintMat);

  // Sculpted widebody fenders
  const flarePositions = [
    { x: 1.09, z: 1.44, w: 0.3, l: 1.14, h: 0.52 },
    { x: -1.09, z: 1.44, w: 0.3, l: 1.14, h: 0.52 },
    { x: 1.12, z: -1.36, w: 0.34, l: 1.24, h: 0.56 },
    { x: -1.12, z: -1.36, w: 0.34, l: 1.24, h: 0.56 },
  ];
  for (const f of flarePositions) {
    addPart(ctx, body, new THREE.BoxGeometry(f.w, f.h, f.l), paintMat, {
      x: f.x,
      y: 0.62,
      z: f.z,
    });
  }

  // Painted side sills + gleaming chrome lower rocker trim!
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.22, 0.2, 1.72), paintMat, {
      x: side * 1.11,
      y: 0.34,
      z: 0.05,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.08, 0.07, 1.82), chromeMat, {
      x: side * 1.2,
      y: 0.27,
      z: 0.05,
      castShadow: false,
    });
  }

  // Iconic RACING CREAM CENTER GT STRIPE (over hood, roof & rear trunk, matching mockup_solar_riviera!)
  addPart(ctx, body, new THREE.BoxGeometry(0.68, 0.035, 1.54), accentMat, {
    x: 0,
    y: 0.87,
    z: 1.56,
    rx: 0.16,
    castShadow: false,
  });
  // Subtle recessed dark hood louvers flanking the stripe
  for (const side of [-0.52, 0.52]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.035, 0.42), espressoMat, {
      x: side,
      y: 0.9,
      z: 1.44,
      rx: 0.14,
      castShadow: false,
    });
  }

  // Gleaming CHROME FRONT BUMPER + dark mesh racing grille
  addPart(ctx, body, new THREE.BoxGeometry(2.26, 0.13, 0.2), chromeMat, {
    x: 0,
    y: 0.33,
    z: 2.46,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.3, 0.24, 0.12), espressoMat, {
    x: 0,
    y: 0.46,
    z: 2.42,
  });
  // Chrome grille surround bar
  addPart(ctx, body, new THREE.BoxGeometry(1.36, 0.05, 0.14), chromeMat, {
    x: 0,
    y: 0.57,
    z: 2.43,
    castShadow: false,
  });

  // Fastback smoked touring greenhouse
  const cabinGeo = createSideProfileGeo(
    [
      [-1.72, 0.92],
      [-0.86, 1.46],
      [0.24, 1.47],
      [0.98, 0.93],
    ],
    1.76
  );
  addPart(ctx, body, cabinGeo, glassMat);

  // Glossy painted roof + continuing Racing Cream center stripe + chrome window drip rails!
  addPart(ctx, body, new THREE.BoxGeometry(1.66, 0.09, 1.12), paintMat, {
    x: 0,
    y: 1.47,
    z: -0.32,
  });
  addPart(ctx, body, new THREE.BoxGeometry(0.68, 0.03, 1.14), accentMat, {
    x: 0,
    y: 1.525,
    z: -0.32,
    castShadow: false,
  });
  // Rear deck cream stripe continuation
  addPart(ctx, body, new THREE.BoxGeometry(0.68, 0.03, 0.72), accentMat, {
    x: 0,
    y: 0.96,
    z: -2.02,
    castShadow: false,
  });
  // Chrome side window trim rails
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.05, 0.05, 1.6), chromeMat, {
      x: side * 0.89,
      y: 0.96,
      z: -0.32,
      castShadow: false,
    });
  }

  // Sunlit glossy windshield reflection sheen
  addPart(ctx, body, new THREE.BoxGeometry(1.22, 0.028, 0.2), sheenMat, {
    x: 0.08,
    y: 1.24,
    z: 0.62,
    rx: 0.62,
    castShadow: false,
  });

  // Sleek chrome bullet side mirrors
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.22, 0.12, 0.18), chromeMat, {
      x: side * 1.1,
      y: 1.02,
      z: 0.42,
    });
  }

  // Stock spoiler: clean vintage Riviera low painted deck ducktail lip (matches mockup silhouette cleanly!)
  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.14, 0.16, 0.24), paintMat, {
    x: 0,
    y: 0.99,
    z: -2.32,
    rx: -0.32,
  });
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.68, 0.04, 0.25), accentMat, {
    x: 0,
    y: 1.07,
    z: -2.34,
    rx: -0.32,
    castShadow: false,
  });

  // Gleaming CHROME REAR BUMPER + polished twin exhaust pipes!
  addPart(ctx, body, new THREE.BoxGeometry(2.22, 0.13, 0.18), chromeMat, {
    x: 0,
    y: 0.39,
    z: -2.47,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.18, 0.16), espressoMat, {
    x: 0,
    y: 0.28,
    z: -2.41,
  });
  for (const xPos of [-0.54, 0.54]) {
    const pipeGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.36, 12);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, chromeMat, {
      x: xPos,
      y: 0.29,
      z: -2.5,
    });
  }

  // Classic Grand Prix round chrome-bezeled headlights & ruby rear lamps
  for (const side of [-1, 1]) {
    const bezelGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 14);
    bezelGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, bezelGeo, chromeMat, {
      x: side * 0.76,
      y: 0.65,
      z: 2.35,
      castShadow: false,
    });
    const lampGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.14, 14);
    lampGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, lampGeo, headlightMat, {
      x: side * 0.76,
      y: 0.65,
      z: 2.38,
      castShadow: false,
    });

    addPart(ctx, body, new THREE.BoxGeometry(0.56, 0.16, 0.12), tailMat, {
      x: side * 0.68,
      y: 0.72,
      z: -2.43,
      castShadow: false,
    });
  }

  const brakeHaloMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const haloGeo = new THREE.PlaneGeometry(0.86, 0.42);
    ctx.disposableGeos.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
    halo.position.set(side * 0.68, 0.72, -2.52);
    halo.rotation.y = Math.PI;
    halo.visible = false;
    body.add(halo);
    brakeHaloMeshes.push(halo);
  }

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [
      { x: -0.54, y: 0.29, z: -2.64 },
      { x: 0.54, y: 0.29, z: -2.64 },
    ],
    0xf5a623
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 0.94, z: -2.18, width: 2.32 },
    shadowWidth: 2.58,
    shadowLength: 5.12,
    frontLampZ: 2.42,
    lampSpacingX: 0.76,
  };
}

function buildHatchStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): BodyBuildResult {
  // Classic Italian Job Heist Mini Cooper S (Turin '69 icon!):
  // Compact rounded proportions, wheel-at-every-corner stance, contrast Racing Cream roof,
  // twin bonnet racing stripes, quad chrome rally fog lamps, round chrome-bezeled headlamps,
  // stubby flared arches, twin center exhausts & gleaming 24k GOLD BULLION BARS in the trunk!
  const darkTrimMat = createTrimMat(ctx, 0x2f251f, 0.56, 0.14);
  const interiorDarkMat = createTrimMat(ctx, 0x231b16, 0.8, 0.05);
  const chromeMat = createChromeMat(ctx);
  const goldBullionMat = createGoldMat(ctx);
  const goldGlintMat = createBasicMat(ctx, { color: 0xffe478 });
  const glassMat = createGlassMat(ctx, 0x1e2c3e);
  // Translucent smoked rear hatch window so the stacked gold bullion bars glint clearly inside!
  const rearGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1e2c3e,
    roughness: 0.14,
    metalness: 0.28,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  ctx.disposableMats.push(rearGlassMat);

  const fogMat = createBasicMat(ctx, { color: 0xfff3b8 });
  const headlightMat = createBasicMat(ctx, { color: 0xfff9e0 });
  const amberMat = createBasicMat(ctx, { color: 0xf59f24 });
  const tailMat = createBasicMat(ctx, { color: 0xd4322a });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff3b2f,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.38, 4.38);

  // Iconic "wheel at every corner" go-kart Mini stance with bright silver Minilite rims!
  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.38,
    rearZ: -1.32,
    trackHalf: 1.07,
    radius: 0.39,
    width: 0.36,
    rearWidth: 0.38,
    rimColor: 0xeff3f7,
    spokeColor: 0xd6dde5,
  });

  // Compact rounded Mini lower body profile (stubby sloped nose + crisp upright rear boot!)
  const hullGeo = createSideProfileGeo(
    [
      [-2.0, 0.32],
      [-2.08, 0.88],
      [-1.82, 0.98],
      [1.04, 0.98],
      [1.82, 0.88],
      [2.08, 0.66],
      [2.06, 0.28],
      [-1.94, 0.28],
    ],
    2.02
  );
  addPart(ctx, body, hullGeo, paintMat);

  // Rounded Mini nose-hood crown
  addPart(ctx, body, new THREE.BoxGeometry(1.78, 0.14, 1.04), paintMat, {
    x: 0,
    y: 0.95,
    z: 1.34,
    rx: 0.14,
  });

  // BOLD TWIN BONNET RACING STRIPES (Racing Cream accentMat!)
  for (const sx of [-0.36, 0.36]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.032, 1.04), accentMat, {
      x: sx,
      y: 1.03,
      z: 1.36,
      rx: 0.14,
      castShadow: false,
    });
  }

  // Upright iconic Mini cabin greenhouse (hollowed rear trunk bay for visible GOLD BULLION!)
  // Front windshield + side pillars + side windows
  const frontCabGeo = createSideProfileGeo(
    [
      [-0.74, 0.96],
      [-0.74, 1.62],
      [0.36, 1.63],
      [0.94, 0.98],
    ],
    1.8
  );
  addPart(ctx, body, frontCabGeo, glassMat);

  // Side rear C-pillars & side windows framing the gold-filled rear hatch bay
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.14, 0.64, 1.14), paintMat, {
      x: side * 0.84,
      y: 1.29,
      z: -1.26,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.44, 0.72), glassMat, {
      x: side * 0.9,
      y: 1.31,
      z: -1.18,
    });
  }

  // Dark recessed trunk bay floor & bulkhead behind front seats
  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.1, 1.14), interiorDarkMat, {
    x: 0,
    y: 0.97,
    z: -1.28,
  });

  // STACKED 24K GOLD BULLION BARS (Italian Job heist loot glinting through rear hatch glass!!)
  const ingotOffsets: Array<{ x: number; y: number; z: number; ry?: number }> = [
    // Bottom row (4 gleaming ingots)
    { x: -0.42, y: 1.08, z: -1.26 },
    { x: -0.14, y: 1.08, z: -1.24 },
    { x: 0.14, y: 1.08, z: -1.26 },
    { x: 0.42, y: 1.08, z: -1.24 },
    // Middle row (3 ingots)
    { x: -0.28, y: 1.2, z: -1.28, ry: 0.05 },
    { x: 0.0, y: 1.2, z: -1.26 },
    { x: 0.28, y: 1.2, z: -1.28, ry: -0.05 },
    // Top crown ingots (2 ingots catching bright sunlight!)
    { x: -0.15, y: 1.32, z: -1.28, ry: 0.04 },
    { x: 0.15, y: 1.32, z: -1.28, ry: -0.04 },
  ];
  for (const ig of ingotOffsets) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.11, 0.52), goldBullionMat, {
      x: ig.x,
      y: ig.y,
      z: ig.z,
      ry: ig.ry ?? 0,
      castShadow: false,
    });
    // Subtle top sunlit glint edge so the gold bars catch the eye even from isometric camera!
    addPart(ctx, body, new THREE.BoxGeometry(0.18, 0.02, 0.42), goldGlintMat, {
      x: ig.x,
      y: ig.y + 0.06,
      z: ig.z,
      ry: ig.ry ?? 0,
      castShadow: false,
    });
  }

  // Translucent smoked rear hatch window pane over the gold bullion stash!
  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.56, 0.05), rearGlassMat, {
    x: 0,
    y: 1.32,
    z: -1.78,
    rx: 0.26,
    castShadow: false,
  });

  // SIGNATURE CONTRAST RACING CREAM MINI ROOF (overhanging slightly with gleaming chrome gutter rail!)
  addPart(ctx, body, new THREE.BoxGeometry(1.88, 0.12, 2.22), accentMat, {
    x: 0,
    y: 1.67,
    z: -0.68,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.74, 0.06, 2.04), accentMat, {
    x: 0,
    y: 1.74,
    z: -0.68,
  });
  // Chrome Mini roof drip-rail wrapping around the contrast roof edge
  addPart(ctx, body, new THREE.BoxGeometry(1.94, 0.04, 2.28), chromeMat, {
    x: 0,
    y: 1.61,
    z: -0.68,
    castShadow: false,
  });

  // Stubby flared Mini Cooper rally wheel arches + chrome door handles & round bullet mirrors
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.44, 0.94), darkTrimMat, {
      x: side * 1.06,
      y: 0.54,
      z: 1.38,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.44, 0.96), darkTrimMat, {
      x: side * 1.06,
      y: 0.54,
      z: -1.32,
    });
    // Chrome rocker sill trim + door handle + round chrome door mirror
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.06, 1.72), chromeMat, {
      x: side * 1.03,
      y: 0.3,
      z: 0.03,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.06, 0.2), chromeMat, {
      x: side * 1.03,
      y: 0.84,
      z: -0.22,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.SphereGeometry(0.085, 10, 8), chromeMat, {
      x: side * 1.04,
      y: 1.06,
      z: 0.56,
    });
  }

  // Classic Mini wide CHROME-SLATTED FRONT GRILLE
  addPart(ctx, body, new THREE.BoxGeometry(1.24, 0.34, 0.1), darkTrimMat, {
    x: 0,
    y: 0.56,
    z: 2.08,
  });
  for (const gy of [0.46, 0.56, 0.66]) {
    addPart(ctx, body, new THREE.BoxGeometry(1.26, 0.038, 0.12), chromeMat, {
      x: 0,
      y: gy,
      z: 2.09,
      castShadow: false,
    });
  }

  // ICONIC QUAD CHROME RALLY FOG LAMPS (4 Monte Carlo / Italian Job auxiliary lamps across front grille!)
  addPart(ctx, body, new THREE.BoxGeometry(1.36, 0.07, 0.14), chromeMat, {
    x: 0,
    y: 0.56,
    z: 2.15,
  });
  for (const fx of [-0.46, -0.16, 0.16, 0.46]) {
    // Chrome lamp bucket shell
    const shellGeo = new THREE.CylinderGeometry(0.135, 0.11, 0.14, 14);
    shellGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, shellGeo, chromeMat, {
      x: fx,
      y: 0.66,
      z: 2.18,
    });
    // Bright glowing rally fog lens
    const lensGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.05, 14);
    lensGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, lensGeo, fogMat, {
      x: fx,
      y: 0.66,
      z: 2.25,
      castShadow: false,
    });
  }

  // ICONIC ROUND CHROME-BEZELED MINI HEADLAMPS on rounded front fenders + round amber indicators
  for (const side of [-1, 1]) {
    const podGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.18, 16);
    podGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, podGeo, chromeMat, {
      x: side * 0.78,
      y: 0.78,
      z: 2.02,
    });
    const lensGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.06, 16);
    lensGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, lensGeo, headlightMat, {
      x: side * 0.78,
      y: 0.78,
      z: 2.12,
      castShadow: false,
    });
    // Small round classic amber indicator below headlamp
    const indGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.08, 10);
    indGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, indGeo, amberMat, {
      x: side * 0.78,
      y: 0.54,
      z: 2.09,
      castShadow: false,
    });
  }

  // Gleaming CHROME FRONT & REAR MINI BUMPERS with classic vertical overriders!
  addPart(ctx, body, new THREE.BoxGeometry(2.14, 0.12, 0.16), chromeMat, {
    x: 0,
    y: 0.36,
    z: 2.14,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.14, 0.12, 0.16), chromeMat, {
    x: 0,
    y: 0.36,
    z: -2.1,
  });
  for (const ox of [-0.56, 0.56]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.09, 0.26, 0.16), chromeMat, {
      x: ox,
      y: 0.4,
      z: 2.18,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.09, 0.26, 0.16), chromeMat, {
      x: ox,
      y: 0.4,
      z: -2.14,
    });
  }

  // Stock spoiler: subtle classic Mini chrome roof-edge visor lip (swappable to ducktail / gt / twin!)
  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(1.76, 0.09, 0.26), accentMat, {
    x: 0,
    y: 1.72,
    z: -1.82,
    rx: -0.16,
  });

  // Classic upright compact Mini rear lamps + chrome boot handle
  addPart(ctx, body, new THREE.BoxGeometry(0.38, 0.07, 0.08), chromeMat, {
    x: 0,
    y: 0.68,
    z: -2.09,
    castShadow: false,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.38, 0.1), chromeMat, {
      x: side * 0.86,
      y: 0.72,
      z: -2.06,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.19, 0.32, 0.08), tailMat, {
      x: side * 0.86,
      y: 0.72,
      z: -2.1,
      castShadow: false,
    });
  }

  const brakeHaloMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const haloGeo = new THREE.PlaneGeometry(0.5, 0.54);
    ctx.disposableGeos.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
    halo.position.set(side * 0.86, 0.72, -2.18);
    halo.rotation.y = Math.PI;
    halo.visible = false;
    body.add(halo);
    brakeHaloMeshes.push(halo);
  }

  // Classic Mini Cooper S TWIN CENTER-EXIT CHROME EXHAUSTS!
  for (const px of [-0.15, 0.15]) {
    const pipeGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.34, 12);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, chromeMat, {
      x: px,
      y: 0.26,
      z: -2.16,
    });
  }

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [
      { x: -0.15, y: 0.26, z: -2.3 },
      { x: 0.15, y: 0.26, z: -2.3 },
    ],
    0xff7b29
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 1.68, z: -1.78, width: 1.88 },
    shadowWidth: 2.38,
    shadowLength: 4.38,
    frontLampZ: 2.18,
    lampSpacingX: 0.76,
  };
}

function buildMiniScStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): BodyBuildResult {
  // Mini Sovrano S/C: Bespoke Supercharged 60s Italian Job Mini Cooper S!
  // Compact 60s rounded proportions, wide gold-dish Minilite wheels, contrast Racing Cream roof,
  // vintage GP door roundels, quad chrome Monte Carlo fog lamps, gold bullion in the hatch,
  // and an unmistakable EXPOSED CHROME & GOLD ROOTS SUPERCHARGER BLOWER with triple red butterflies!
  const darkTrimMat = createTrimMat(ctx, 0x2d231d, 0.54, 0.16);
  const interiorDarkMat = createTrimMat(ctx, 0x211914, 0.82, 0.05);
  const chromeMat = createChromeMat(ctx);
  const goldMat = createGoldMat(ctx);
  const goldGlintMat = createBasicMat(ctx, { color: 0xffe478 });
  const roundelMat = createPaintMat(ctx, 0xf7eedc, 0.36, 0.08);
  const glassMat = createGlassMat(ctx, 0x1d2b3d);
  const rearGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1d2b3d,
    roughness: 0.14,
    metalness: 0.28,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  ctx.disposableMats.push(rearGlassMat);

  const intakeRedMat = createBasicMat(ctx, { color: 0xd94432 });
  const fogMat = createBasicMat(ctx, { color: 0xfff3b8 });
  const headlightMat = createBasicMat(ctx, { color: 0xfff9e0 });
  const amberMat = createBasicMat(ctx, { color: 0xf59f24 });
  const tailMat = createBasicMat(ctx, { color: 0xd4322a });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff3b2f,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.44, 4.42);

  // Ultra-nimble wheel-at-every-corner 60s Mini race stance w/ wide gold-dish Minilite alloys!
  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.38,
    rearZ: -1.32,
    trackHalf: 1.1,
    radius: 0.4,
    width: 0.38,
    rearWidth: 0.43,
    rimColor: 0xf0be42,
    spokeColor: 0x3b3026,
  });

  // Compact rounded 60s Mini body profile
  const hullGeo = createSideProfileGeo(
    [
      [-2.02, 0.32],
      [-2.1, 0.88],
      [-1.82, 0.99],
      [1.04, 0.99],
      [1.82, 0.89],
      [2.1, 0.66],
      [2.08, 0.28],
      [-1.96, 0.28],
    ],
    2.04
  );
  addPart(ctx, body, hullGeo, paintMat);

  // Rounded bonnet crown + twin Racing Cream bonnet stripes framing the exposed blower!
  addPart(ctx, body, new THREE.BoxGeometry(1.8, 0.14, 1.06), paintMat, {
    x: 0,
    y: 0.95,
    z: 1.34,
    rx: 0.14,
  });
  for (const sx of [-0.52, 0.52]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.18, 0.032, 1.04), accentMat, {
      x: sx,
      y: 1.03,
      z: 1.36,
      rx: 0.14,
      castShadow: false,
    });
  }

  // -------------------------------------------------------------------------
  // SIGNATURE EXPOSED CHROME & RIVIERA-GOLD ROOTS SUPERCHARGER BLOWER!
  // -------------------------------------------------------------------------
  // Dark machined hood cutout surround
  addPart(ctx, body, new THREE.BoxGeometry(0.78, 0.08, 0.82), darkTrimMat, {
    x: 0,
    y: 1.04,
    z: 1.34,
    rx: 0.12,
  });
  // Ribbed polished chrome Roots supercharger casing
  addPart(ctx, body, new THREE.BoxGeometry(0.62, 0.24, 0.68), chromeMat, {
    x: 0,
    y: 1.18,
    z: 1.34,
    rx: 0.06,
  });
  for (const rz of [1.12, 1.34, 1.56]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.66, 0.26, 0.05), goldMat, {
      x: 0,
      y: 1.18,
      z: rz,
      rx: 0.06,
      castShadow: false,
    });
  }
  // Front brass/gold blower drive pulley & dark serpentine drive belt
  const pulleyGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.08, 14);
  pulleyGeo.rotateX(Math.PI / 2);
  addPart(ctx, body, pulleyGeo, goldMat, {
    x: 0,
    y: 1.18,
    z: 1.72,
    castShadow: false,
  });
  addPart(ctx, body, new THREE.BoxGeometry(0.2, 0.26, 0.06), darkTrimMat, {
    x: 0,
    y: 1.06,
    z: 1.72,
    castShadow: false,
  });
  // Gleaming chrome bugcatcher intake scoop on top of blower!
  addPart(ctx, body, new THREE.BoxGeometry(0.68, 0.18, 0.78), chromeMat, {
    x: 0,
    y: 1.38,
    z: 1.38,
    rx: 0.04,
  });
  // Triple iconic terracotta-red butterfly intake valves staring forward!
  for (const bx of [-0.19, 0, 0.19]) {
    const valveGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.06, 10);
    valveGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, valveGeo, intakeRedMat, {
      x: bx,
      y: 1.38,
      z: 1.78,
      castShadow: false,
    });
  }

  // Upright 60s Mini greenhouse + rear gold bullion stash bay
  const frontCabGeo = createSideProfileGeo(
    [
      [-0.74, 0.97],
      [-0.74, 1.62],
      [0.36, 1.63],
      [0.94, 0.99],
    ],
    1.8
  );
  addPart(ctx, body, frontCabGeo, glassMat);

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.14, 0.64, 1.14), paintMat, {
      x: side * 0.84,
      y: 1.29,
      z: -1.26,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.44, 0.72), glassMat, {
      x: side * 0.9,
      y: 1.31,
      z: -1.18,
    });
  }

  // Dark recessed trunk bay + stacked 24k Gold Bullion Bars glinting behind rear glass!
  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.1, 1.14), interiorDarkMat, {
    x: 0,
    y: 0.97,
    z: -1.28,
  });
  const ingotOffsets: Array<{ x: number; y: number; z: number; ry?: number }> = [
    { x: -0.42, y: 1.08, z: -1.26 },
    { x: -0.14, y: 1.08, z: -1.24 },
    { x: 0.14, y: 1.08, z: -1.26 },
    { x: 0.42, y: 1.08, z: -1.24 },
    { x: -0.28, y: 1.2, z: -1.28, ry: 0.05 },
    { x: 0.0, y: 1.2, z: -1.26 },
    { x: 0.28, y: 1.2, z: -1.28, ry: -0.05 },
    { x: -0.15, y: 1.32, z: -1.28, ry: 0.04 },
    { x: 0.15, y: 1.32, z: -1.28, ry: -0.04 },
  ];
  for (const ig of ingotOffsets) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.11, 0.52), goldMat, {
      x: ig.x,
      y: ig.y,
      z: ig.z,
      ry: ig.ry ?? 0,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.18, 0.02, 0.42), goldGlintMat, {
      x: ig.x,
      y: ig.y + 0.06,
      z: ig.z,
      ry: ig.ry ?? 0,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.56, 0.05), rearGlassMat, {
    x: 0,
    y: 1.32,
    z: -1.78,
    rx: 0.26,
    castShadow: false,
  });

  // Signature contrast Racing Cream Mini roof + chrome drip-rail + gold roof stripe accent
  addPart(ctx, body, new THREE.BoxGeometry(1.88, 0.12, 2.22), accentMat, {
    x: 0,
    y: 1.67,
    z: -0.68,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.74, 0.06, 2.04), accentMat, {
    x: 0,
    y: 1.74,
    z: -0.68,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.94, 0.04, 2.28), chromeMat, {
    x: 0,
    y: 1.61,
    z: -0.68,
    castShadow: false,
  });

  // Wide bolted rally wheel-arch flares, vintage 60s Grand Prix white door roundels & chrome hardware
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.28, 0.46, 0.98), darkTrimMat, {
      x: side * 1.08,
      y: 0.55,
      z: 1.38,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.3, 0.46, 1.0), darkTrimMat, {
      x: side * 1.09,
      y: 0.55,
      z: -1.32,
    });
    // Classic 60s cream racing number roundel on each door!
    const roundelGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.04, 16);
    roundelGeo.rotateZ(Math.PI / 2);
    addPart(ctx, body, roundelGeo, roundelMat, {
      x: side * 1.03,
      y: 0.64,
      z: -0.02,
      castShadow: false,
    });
    // Subtle gold trim ring along lower sill
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.06, 1.74), goldMat, {
      x: side * 1.04,
      y: 0.3,
      z: 0.03,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.06, 0.2), chromeMat, {
      x: side * 1.04,
      y: 0.85,
      z: -0.22,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.SphereGeometry(0.085, 10, 8), chromeMat, {
      x: side * 1.05,
      y: 1.06,
      z: 0.56,
    });
  }
  // Vintage chrome Monza racing fuel cap on rear quarter
  const capGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.05, 12);
  capGeo.rotateZ(Math.PI / 2);
  addPart(ctx, body, capGeo, chromeMat, {
    x: 1.03,
    y: 0.82,
    z: -1.56,
    castShadow: false,
  });

  // Classic chrome-slatted oval Mini grille + Quad Chrome Rally Fog Lamps!
  addPart(ctx, body, new THREE.BoxGeometry(1.24, 0.34, 0.1), darkTrimMat, {
    x: 0,
    y: 0.56,
    z: 2.1,
  });
  for (const gy of [0.46, 0.56, 0.66]) {
    addPart(ctx, body, new THREE.BoxGeometry(1.26, 0.038, 0.12), chromeMat, {
      x: 0,
      y: gy,
      z: 2.11,
      castShadow: false,
    });
  }
  addPart(ctx, body, new THREE.BoxGeometry(1.38, 0.07, 0.14), chromeMat, {
    x: 0,
    y: 0.56,
    z: 2.17,
  });
  for (const fx of [-0.46, -0.16, 0.16, 0.46]) {
    const shellGeo = new THREE.CylinderGeometry(0.135, 0.11, 0.14, 14);
    shellGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, shellGeo, chromeMat, {
      x: fx,
      y: 0.66,
      z: 2.2,
    });
    const lensGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.05, 14);
    lensGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, lensGeo, fogMat, {
      x: fx,
      y: 0.66,
      z: 2.27,
      castShadow: false,
    });
  }

  // Round chrome-bezeled headlamps + amber indicators
  for (const side of [-1, 1]) {
    const podGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.18, 16);
    podGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, podGeo, chromeMat, {
      x: side * 0.78,
      y: 0.78,
      z: 2.04,
    });
    const lensGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.06, 16);
    lensGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, lensGeo, headlightMat, {
      x: side * 0.78,
      y: 0.78,
      z: 2.14,
      castShadow: false,
    });
    const indGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.08, 10);
    indGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, indGeo, amberMat, {
      x: side * 0.78,
      y: 0.54,
      z: 2.11,
      castShadow: false,
    });
  }

  // Chrome front & rear bumpers with vertical overriders
  addPart(ctx, body, new THREE.BoxGeometry(2.16, 0.12, 0.16), chromeMat, {
    x: 0,
    y: 0.36,
    z: 2.16,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.16, 0.12, 0.16), chromeMat, {
    x: 0,
    y: 0.36,
    z: -2.12,
  });
  for (const ox of [-0.56, 0.56]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.09, 0.26, 0.16), chromeMat, {
      x: ox,
      y: 0.4,
      z: 2.2,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.09, 0.26, 0.16), chromeMat, {
      x: ox,
      y: 0.4,
      z: -2.16,
    });
  }

  // Stock spoiler: sporty twin-strut vintage roof-edge rally wing w/ gold endplates!
  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(1.86, 0.08, 0.34), accentMat, {
    x: 0,
    y: 1.82,
    z: -1.86,
    rx: -0.18,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.07, 0.22, 0.36), goldMat, {
      x: side * 0.92,
      y: 1.76,
      z: -1.86,
    });
  }

  // Upright Mini rear lamps + chrome boot handle
  addPart(ctx, body, new THREE.BoxGeometry(0.38, 0.07, 0.08), chromeMat, {
    x: 0,
    y: 0.68,
    z: -2.11,
    castShadow: false,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.38, 0.1), chromeMat, {
      x: side * 0.86,
      y: 0.72,
      z: -2.08,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.19, 0.32, 0.08), tailMat, {
      x: side * 0.86,
      y: 0.72,
      z: -2.12,
      castShadow: false,
    });
  }

  const brakeHaloMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const haloGeo = new THREE.PlaneGeometry(0.5, 0.54);
    ctx.disposableGeos.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
    halo.position.set(side * 0.86, 0.72, -2.2);
    halo.rotation.y = Math.PI;
    halo.visible = false;
    body.add(halo);
    brakeHaloMeshes.push(halo);
  }

  // Twin center-exit chrome Mini Cooper S exhausts w/ supercharged golden-orange nitro flames!
  for (const px of [-0.15, 0.15]) {
    const pipeGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.36, 12);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, chromeMat, {
      x: px,
      y: 0.26,
      z: -2.18,
    });
  }

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [
      { x: -0.15, y: 0.26, z: -2.32 },
      { x: 0.15, y: 0.26, z: -2.32 },
    ],
    0xf5a623
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 1.68, z: -1.78, width: 1.9 },
    shadowWidth: 2.44,
    shadowLength: 4.42,
    frontLampZ: 2.2,
    lampSpacingX: 0.76,
  };
}

function buildMuscleStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): BodyBuildResult {
  const chromeMat = createChromeMat(ctx);
  const darkGrilleMat = createTrimMat(ctx, 0x2e231d, 0.54, 0.16);
  const glassMat = createGlassMat(ctx, 0x1d2b3c);
  const intakeRedMat = createBasicMat(ctx, { color: 0xd94b38 });
  const headlightMat = createBasicMat(ctx, { color: 0xfff4c2 });
  const tailMat = createBasicMat(ctx, { color: 0xd4352c });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff3b2f,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.58, 5.45);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.56,
    rearZ: -1.48,
    trackHalf: 1.12,
    radius: 0.41,
    rearRadius: 0.46,
    width: 0.36,
    rearWidth: 0.46,
    rimColor: 0xeef3f7,
    spokeColor: 0x453830,
  });

  const hullGeo = createSideProfileGeo(
    [
      [-2.56, 0.38],
      [-2.62, 0.94],
      [-1.78, 1.04],
      [-0.78, 1.02],
      [0.85, 0.98],
      [2.42, 0.92],
      [2.62, 0.72],
      [2.56, 0.3],
      [-2.42, 0.3],
    ],
    2.22
  );
  addPart(ctx, body, hullGeo, paintMat);

  const cabinGeo = createSideProfileGeo(
    [
      [-1.96, 1.02],
      [-0.84, 1.5],
      [0.2, 1.5],
      [0.82, 0.99],
    ],
    1.8
  );
  addPart(ctx, body, cabinGeo, glassMat);

  addPart(ctx, body, new THREE.BoxGeometry(1.74, 0.08, 1.04), paintMat, {
    x: 0,
    y: 1.52,
    z: -0.34,
  });

  for (const sx of [-0.28, 0.28]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.03, 1.58), accentMat, {
      x: sx,
      y: 0.99,
      z: 1.66,
      rx: 0.035,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.03, 1.06), accentMat, {
      x: sx,
      y: 1.57,
      z: -0.34,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.03, 0.64), accentMat, {
      x: sx,
      y: 1.03,
      z: -2.24,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(0.68, 0.34, 0.86), darkGrilleMat, {
    x: 0,
    y: 1.12,
    z: 1.48,
  });
  addPart(ctx, body, new THREE.BoxGeometry(0.76, 0.24, 0.98), chromeMat, {
    x: 0,
    y: 1.38,
    z: 1.54,
  });
  for (const bx of [-0.2, 0, 0.2]) {
    const valveGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10);
    valveGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, valveGeo, intakeRedMat, {
      x: bx,
      y: 1.38,
      z: 2.04,
      castShadow: false,
    });
  }

  for (let i = 0; i < 4; i++) {
    addPart(ctx, body, new THREE.BoxGeometry(1.48, 0.05, 0.16), darkGrilleMat, {
      x: 0,
      y: 1.4 - i * 0.1,
      z: -1.04 - i * 0.22,
      rx: -0.25,
    });
  }

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.24, 0.22, 0.28), accentMat, {
    x: 0,
    y: 1.08,
    z: -2.52,
    rx: -0.35,
  });

  addPart(ctx, body, new THREE.BoxGeometry(2.3, 0.18, 0.18), chromeMat, {
    x: 0,
    y: 0.42,
    z: -2.6,
  });

  addPart(ctx, body, new THREE.BoxGeometry(2.14, 0.34, 0.14), darkGrilleMat, {
    x: 0,
    y: 0.72,
    z: 2.56,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.3, 0.18, 0.22), chromeMat, {
    x: 0,
    y: 0.38,
    z: 2.6,
  });
  for (const hx of [-0.84, -0.58, 0.58, 0.84]) {
    const hlGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12);
    hlGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, hlGeo, headlightMat, {
      x: hx,
      y: 0.72,
      z: 2.62,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(1.94, 0.2, 0.1), tailMat, {
    x: 0,
    y: 0.76,
    z: -2.6,
    castShadow: false,
  });

  const brakeHaloMeshes: THREE.Mesh[] = [];
  const haloGeo = new THREE.PlaneGeometry(2.1, 0.44);
  ctx.disposableGeos.push(haloGeo);
  const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
  halo.position.set(0, 0.76, -2.68);
  halo.rotation.y = Math.PI;
  halo.visible = false;
  body.add(halo);
  brakeHaloMeshes.push(halo);

  for (const px of [-0.74, -0.5, 0.5, 0.74]) {
    const pipeGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.34, 10);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, chromeMat, {
      x: px,
      y: 0.32,
      z: -2.64,
    });
  }

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [
      { x: -0.62, y: 0.32, z: -2.76 },
      { x: 0.62, y: 0.32, z: -2.76 },
    ],
    0xff6b1a
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 0.96, z: -2.44, width: 2.24 },
    shadowWidth: 2.58,
    shadowLength: 5.45,
    frontLampZ: 2.62,
    lampSpacingX: 0.72,
  };
}

function buildTunerStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): BodyBuildResult {
  const carbonMat = createTrimMat(ctx, 0x332822, 0.45, 0.2);
  const glassMat = createGlassMat(ctx, 0x1d2b3c);
  const chromeMat = createChromeMat(ctx);
  const headlightMat = createBasicMat(ctx, { color: 0xfff8df });
  const tailMat = createBasicMat(ctx, { color: 0xd9302c });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff3b2f,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.58, 5.18);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.48,
    rearZ: -1.42,
    trackHalf: 1.14,
    radius: 0.42,
    width: 0.38,
    rearWidth: 0.44,
    rimColor: 0xe6ecf2,
    spokeColor: 0x5c524a,
  });

  const hullGeo = createSideProfileGeo(
    [
      [-2.42, 0.3],
      [-2.48, 0.88],
      [-2.14, 0.98],
      [-1.18, 1.0],
      [1.26, 0.94],
      [2.26, 0.72],
      [2.48, 0.52],
      [2.46, 0.24],
      [-2.32, 0.24],
    ],
    2.22
  );
  addPart(ctx, body, hullGeo, paintMat);

  const cabinGeo = createSideProfileGeo(
    [
      [-1.68, 0.98],
      [-0.86, 1.44],
      [0.28, 1.44],
      [1.04, 0.94],
    ],
    1.8
  );
  addPart(ctx, body, cabinGeo, glassMat);

  addPart(ctx, body, new THREE.BoxGeometry(1.66, 0.08, 1.12), paintMat, {
    x: 0,
    y: 1.46,
    z: -0.29,
  });

  addPart(ctx, body, new THREE.BoxGeometry(0.72, 0.06, 1.32), accentMat, {
    x: 0,
    y: 0.93,
    z: 1.42,
    rx: 0.12,
  });

  addPart(ctx, body, new THREE.BoxGeometry(2.44, 0.08, 0.42), carbonMat, {
    x: 0,
    y: 0.21,
    z: 2.38,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.18, 0.14, 0.32), carbonMat, {
      x: side * 1.18,
      y: 0.42,
      z: 2.16,
      rz: side * -0.28,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.22, 0.18, 2.04), carbonMat, {
      x: side * 1.15,
      y: 0.28,
      z: 0.04,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.48, 1.32), paintMat, {
      x: side * 1.15,
      y: 0.64,
      z: -1.36,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.04, 0.24, 0.28), carbonMat, {
    x: 0,
    y: 0.3,
    z: -2.44,
  });
  for (const fx of [-0.42, 0, 0.42]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.2, 0.34), carbonMat, {
      x: fx,
      y: 0.27,
      z: -2.52,
    });
  }

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.26, 0.09, 0.42), paintMat, {
    x: 0,
    y: 1.38,
    z: -2.26,
    rx: -0.08,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.12, 0.44, 0.32), paintMat, {
      x: side * 0.96,
      y: 1.16,
      z: -2.22,
    });
  }

  for (const tx of [-0.82, -0.5, 0.5, 0.82]) {
    const tlGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.08, 14);
    tlGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, tlGeo, tailMat, {
      x: tx,
      y: 0.74,
      z: -2.48,
      castShadow: false,
    });
  }

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.5, 0.14, 0.24), headlightMat, {
      x: side * 0.78,
      y: 0.66,
      z: 2.34,
      ry: side * 0.16,
      castShadow: false,
    });
  }

  for (const px of [-0.72, 0.72]) {
    const pipeGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.4, 12);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, chromeMat, {
      x: px,
      y: 0.31,
      z: -2.54,
    });
  }

  const brakeHaloMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const haloGeo = new THREE.PlaneGeometry(0.76, 0.42);
    ctx.disposableGeos.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
    halo.position.set(side * 0.66, 0.74, -2.56);
    halo.rotation.y = Math.PI;
    halo.visible = false;
    body.add(halo);
    brakeHaloMeshes.push(halo);
  }

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [
      { x: -0.72, y: 0.31, z: -2.7 },
      { x: 0.72, y: 0.31, z: -2.7 },
    ],
    0x2ea3b2
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 0.96, z: -2.24, width: 2.26 },
    shadowWidth: 2.58,
    shadowLength: 5.18,
    frontLampZ: 2.42,
    lampSpacingX: 0.78,
  };
}

function buildSuperStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): BodyBuildResult {
  // Dramatic Italian Riviera wedge supercar (Countach / Stratos vibe!)
  const darkMat = createTrimMat(ctx, 0x2e241f, 0.48, 0.18);
  const chromeMat = createChromeMat(ctx);
  const glassMat = createGlassMat(ctx, 0x1a2838);
  const goldAccentMat = createGoldMat(ctx);
  const headlightMat = createBasicMat(ctx, { color: 0xfff8de });
  const tailMat = createBasicMat(ctx, { color: 0xe63946 });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff3b30,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.66, 5.3);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.48,
    rearZ: -1.42,
    trackHalf: 1.18,
    radius: 0.41,
    rearRadius: 0.45,
    width: 0.38,
    rearWidth: 0.48,
    rimColor: 0xf0be42, // Classic Italian supercar gold-mesh rims
    spokeColor: 0xd9a832,
  });

  const wedgeGeo = createSideProfileGeo(
    [
      [-2.48, 0.3],
      [-2.54, 0.96],
      [-0.78, 1.02],
      [0.82, 0.86],
      [2.54, 0.44],
      [2.5, 0.22],
      [-2.38, 0.22],
    ],
    2.32
  );
  addPart(ctx, body, wedgeGeo, paintMat);

  const canopyGeo = createSideProfileGeo(
    [
      [-1.12, 1.0],
      [-0.44, 1.32],
      [0.44, 1.3],
      [1.36, 0.74],
    ],
    1.68
  );
  addPart(ctx, body, canopyGeo, glassMat);

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.28, 0.44, 1.56), darkMat, {
      x: side * 1.16,
      y: 0.56,
      z: -0.62,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.065, 3.4), goldAccentMat, {
      x: side * 1.21,
      y: 0.32,
      z: 0.0,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(1.42, 0.08, 1.32), darkMat, {
    x: 0,
    y: 1.0,
    z: -1.68,
  });
  for (let i = 0; i < 5; i++) {
    addPart(ctx, body, new THREE.BoxGeometry(1.36, 0.06, 0.14), accentMat, {
      x: 0,
      y: 1.06 + (4 - i) * 0.03,
      z: -1.16 - i * 0.24,
      rx: -0.22,
    });
  }
  addPart(ctx, body, new THREE.BoxGeometry(0.92, 0.04, 1.06), goldAccentMat, {
    x: 0,
    y: 1.03,
    z: -1.64,
    castShadow: false,
  });

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.38, 0.09, 0.44), paintMat, {
    x: 0,
    y: 1.28,
    z: -2.36,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.14, 0.34, 0.38), paintMat, {
      x: side * 0.88,
      y: 1.1,
      z: -2.32,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.3, 0.06, 0.08), chromeMat, {
    x: 0,
    y: 0.25,
    z: 2.54,
    castShadow: false,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.56, 0.08, 0.14), headlightMat, {
      x: side * 0.72,
      y: 0.48,
      z: 2.48,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.18, 0.14, 0.1), tailMat, {
    x: 0,
    y: 0.78,
    z: -2.54,
    castShadow: false,
  });

  const brakeHaloMeshes: THREE.Mesh[] = [];
  const haloGeo = new THREE.PlaneGeometry(2.3, 0.4);
  ctx.disposableGeos.push(haloGeo);
  const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
  halo.position.set(0, 0.78, -2.62);
  halo.rotation.y = Math.PI;
  halo.visible = false;
  body.add(halo);
  brakeHaloMeshes.push(halo);

  for (const px of [-0.26, 0, 0.26]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.18, 0.14, 0.32), chromeMat, {
      x: px,
      y: 0.36,
      z: -2.56,
    });
  }

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [
      { x: -0.26, y: 0.36, z: -2.7 },
      { x: 0.26, y: 0.36, z: -2.7 },
    ],
    0xff8a24
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 0.96, z: -2.32, width: 2.36 },
    shadowWidth: 2.66,
    shadowLength: 5.3,
    frontLampZ: 2.52,
    lampSpacingX: 0.72,
  };
}

function buildBossStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshStandardMaterial,
  _accentMat: THREE.MeshStandardMaterial
): BodyBuildResult {
  const goldMat = createGoldMat(ctx);
  const goldGlowMat = createBasicMat(ctx, { color: 0xffe066 });
  const carbonMat = createTrimMat(ctx, 0x2a221d, 0.44, 0.22);
  const glassMat = createGlassMat(ctx, 0x1a2433);
  const headlightMat = createBasicMat(ctx, { color: 0xfff0a8 });
  const tailMat = createBasicMat(ctx, { color: 0xe6353b });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff3b30,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.78, 5.4);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.52,
    rearZ: -1.44,
    trackHalf: 1.22,
    radius: 0.43,
    rearRadius: 0.46,
    width: 0.42,
    rearWidth: 0.5,
    rimColor: 0xf5c249,
    spokeColor: 0xe0a526,
  });

  const hullGeo = createSideProfileGeo(
    [
      [-2.5, 0.3],
      [-2.58, 0.94],
      [-1.55, 1.0],
      [1.15, 0.92],
      [2.32, 0.66],
      [2.56, 0.46],
      [2.52, 0.22],
      [-2.42, 0.22],
    ],
    2.32
  );
  addPart(ctx, body, hullGeo, paintMat);

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.36, 0.48, 1.26), paintMat, {
      x: side * 1.18,
      y: 0.58,
      z: 1.48,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.42, 0.56, 1.44), paintMat, {
      x: side * 1.21,
      y: 0.64,
      z: -1.42,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.1, 2.2), goldMat, {
      x: side * 1.28,
      y: 0.24,
      z: 0.04,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.26, 0.12, 0.42), goldMat, {
      x: side * 1.26,
      y: 0.44,
      z: 2.18,
      rz: side * -0.22,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.6, 0.09, 0.44), carbonMat, {
    x: 0,
    y: 0.2,
    z: 2.44,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.58, 0.05, 0.1), goldMat, {
    x: 0,
    y: 0.22,
    z: 2.66,
  });

  const cabinGeo = createSideProfileGeo(
    [
      [-1.68, 0.96],
      [-0.74, 1.4],
      [0.28, 1.4],
      [1.14, 0.88],
    ],
    1.72
  );
  addPart(ctx, body, cabinGeo, glassMat);

  const finGeo = createSideProfileGeo(
    [
      [-2.32, 0.96],
      [-2.24, 1.48],
      [-0.78, 1.44],
      [-0.95, 0.98],
    ],
    0.1
  );
  addPart(ctx, body, finGeo, paintMat);
  addPart(ctx, body, new THREE.BoxGeometry(0.12, 0.06, 1.42), goldMat, {
    x: 0,
    y: 1.49,
    z: -1.52,
  });

  for (const hx of [-0.38, 0.38]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.16, 0.05, 1.38), goldMat, {
      x: hx,
      y: 0.91,
      z: 1.46,
      rx: 0.14,
    });
  }

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.68, 0.09, 0.48), carbonMat, {
    x: 0,
    y: 1.62,
    z: -2.4,
    rx: -0.12,
  });
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.64, 0.05, 0.16), goldMat, {
    x: 0,
    y: 1.71,
    z: -2.56,
    rx: -0.24,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.09, 0.66, 0.24), goldMat, {
      x: side * 0.72,
      y: 1.28,
      z: -2.26,
      rx: -0.2,
    });
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.08, 0.42, 0.68), goldMat, {
      x: side * 1.34,
      y: 1.6,
      z: -2.42,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.2, 0.28, 0.28), carbonMat, {
    x: 0,
    y: 0.32,
    z: -2.52,
  });
  for (const fx of [-0.48, 0, 0.48]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.07, 0.22, 0.34), goldMat, {
      x: fx,
      y: 0.28,
      z: -2.6,
    });
  }
  for (const px of [-0.76, 0.76]) {
    const pipeGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.44, 12);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, goldMat, {
      x: px,
      y: 0.36,
      z: -2.6,
    });
    const coreGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12);
    coreGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, coreGeo, goldGlowMat, {
      x: px,
      y: 0.36,
      z: -2.81,
      castShadow: false,
    });
  }

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.56, 0.12, 0.2), headlightMat, {
      x: side * 0.78,
      y: 0.56,
      z: 2.46,
      ry: side * 0.2,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.76, 0.14, 0.12), tailMat, {
      x: side * 0.72,
      y: 0.76,
      z: -2.56,
      castShadow: false,
    });
  }

  const brakeHaloMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const haloGeo = new THREE.PlaneGeometry(0.92, 0.42);
    ctx.disposableGeos.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
    halo.position.set(side * 0.72, 0.76, -2.66);
    halo.rotation.y = Math.PI;
    halo.visible = false;
    body.add(halo);
    brakeHaloMeshes.push(halo);
  }

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [
      { x: -0.76, y: 0.36, z: -2.84 },
      { x: 0.76, y: 0.36, z: -2.84 },
    ],
    0xf5c249
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 0.96, z: -2.36, width: 2.54 },
    shadowWidth: 2.78,
    shadowLength: 5.4,
    frontLampZ: 2.52,
    lampSpacingX: 0.78,
  };
}

function buildRetroStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): BodyBuildResult {
  // Panda 86: Satin two-tone 80s hatchback coupe with pop-up headlights & chrome trim
  const pandaDarkMat = createTrimMat(ctx, 0x352922, 0.52, 0.16);
  const chromeMat = createChromeMat(ctx);
  const glassMat = createGlassMat(ctx, 0x1e2c3e);
  const sheenMat = createBasicMat(ctx, { color: 0xfff8e6, transparent: true, opacity: 0.32 });
  const headlightMat = createBasicMat(ctx, { color: 0xfff5c4 });
  const amberMat = createBasicMat(ctx, { color: 0xf59f24 });
  const tailMat = createBasicMat(ctx, { color: 0xd4352c });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff3b2f,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.42, 4.92);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.4,
    rearZ: -1.34,
    trackHalf: 1.06,
    radius: 0.39,
    width: 0.34,
    rearWidth: 0.38,
    rimColor: 0xe6edf2,
    spokeColor: 0x453830,
  });

  const upperHullGeo = createSideProfileGeo(
    [
      [-2.3, 0.52],
      [-2.34, 0.94],
      [-1.56, 0.98],
      [1.14, 0.95],
      [2.16, 0.76],
      [2.34, 0.6],
      [2.32, 0.48],
      [-2.24, 0.48],
    ],
    2.04
  );
  addPart(ctx, body, upperHullGeo, paintMat);

  addPart(ctx, body, new THREE.BoxGeometry(2.1, 0.28, 4.66), pandaDarkMat, {
    x: 0,
    y: 0.36,
    z: 0.0,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.065, 4.24), pandaDarkMat, {
      x: side * 1.04,
      y: 0.64,
      z: 0.02,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.18, 0.38, 0.96), pandaDarkMat, {
      x: side * 1.05,
      y: 0.52,
      z: 1.4,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.2, 0.38, 1.02), pandaDarkMat, {
      x: side * 1.06,
      y: 0.52,
      z: -1.34,
    });
  }

  const cabinGeo = createSideProfileGeo(
    [
      [-2.1, 0.94],
      [-1.12, 1.48],
      [0.24, 1.48],
      [0.98, 0.94],
    ],
    1.78
  );
  addPart(ctx, body, cabinGeo, glassMat);

  addPart(ctx, body, new THREE.BoxGeometry(1.66, 0.08, 1.32), paintMat, {
    x: 0,
    y: 1.5,
    z: -0.44,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.22, 0.03, 0.2), sheenMat, {
    x: 0.06,
    y: 1.24,
    z: 0.62,
    rx: 0.64,
    castShadow: false,
  });

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.46, 0.24, 0.36), paintMat, {
      x: side * 0.68,
      y: 0.86,
      z: 2.02,
      rx: -0.14,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.38, 0.17, 0.08), headlightMat, {
      x: side * 0.68,
      y: 0.84,
      z: 2.21,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.34, 0.09, 0.08), amberMat, {
      x: side * 0.72,
      y: 0.44,
      z: 2.34,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.14, 0.09, 0.28), pandaDarkMat, {
    x: 0,
    y: 0.2,
    z: 2.32,
  });

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(1.98, 0.14, 0.24), accentMat, {
    x: 0,
    y: 1.0,
    z: -2.26,
    rx: -0.24,
  });

  addPart(ctx, body, new THREE.BoxGeometry(1.88, 0.2, 0.1), pandaDarkMat, {
    x: 0,
    y: 0.74,
    z: -2.33,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.62, 0.14, 0.08), tailMat, {
      x: side * 0.58,
      y: 0.74,
      z: -2.37,
      castShadow: false,
    });
  }

  const brakeHaloMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const haloGeo = new THREE.PlaneGeometry(0.76, 0.36);
    ctx.disposableGeos.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
    halo.position.set(side * 0.58, 0.74, -2.44);
    halo.rotation.y = Math.PI;
    halo.visible = false;
    body.add(halo);
    brakeHaloMeshes.push(halo);
  }

  const pipeGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.36, 12);
  pipeGeo.rotateX(Math.PI / 2);
  addPart(ctx, body, pipeGeo, chromeMat, {
    x: -0.62,
    y: 0.28,
    z: -2.42,
  });

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [{ x: -0.62, y: 0.28, z: -2.56 }],
    0xff7b29
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 0.94, z: -2.18, width: 2.06 },
    shadowWidth: 2.42,
    shadowLength: 4.92,
    frontLampZ: 2.34,
    lampSpacingX: 0.68,
  };
}

function buildTruckStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): BodyBuildResult {
  const steelMat = createTrimMat(ctx, 0x3b2d24, 0.52, 0.2);
  const bedMat = createTrimMat(ctx, 0x2b211b, 0.75, 0.08);
  const glassMat = createGlassMat(ctx, 0x1e2c3e);
  const chromeMat = createChromeMat(ctx);
  const roofLightMat = createBasicMat(ctx, { color: 0xfff5b8 });
  const headlightMat = createBasicMat(ctx, { color: 0xfff8d6 });
  const tailMat = createBasicMat(ctx, { color: 0xd4352c });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff3b2f,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.74, 5.45);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.56,
    rearZ: -1.46,
    trackHalf: 1.22,
    radius: 0.52,
    rearRadius: 0.52,
    width: 0.46,
    rearWidth: 0.5,
    rimColor: 0xf2c14e,
    spokeColor: 0x3a2a20,
  });

  addPart(ctx, body, new THREE.BoxGeometry(2.04, 0.34, 4.92), steelMat, {
    x: 0,
    y: 0.54,
    z: 0.0,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.26, 0.62, 2.94), paintMat, {
    x: 0,
    y: 0.98,
    z: 1.06,
  });

  addPart(ctx, body, new THREE.BoxGeometry(2.02, 0.16, 2.04), bedMat, {
    x: 0,
    y: 0.74,
    z: -1.42,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.58, 2.08), paintMat, {
      x: side * 1.01,
      y: 1.0,
      z: -1.44,
    });
  }
  addPart(ctx, body, new THREE.BoxGeometry(2.22, 0.56, 0.18), paintMat, {
    x: 0,
    y: 1.0,
    z: -2.44,
  });
  const spareGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 14);
  addPart(ctx, body, spareGeo, steelMat, {
    x: 0,
    y: 0.96,
    z: -1.52,
    rx: 0.32,
  });

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.32, 0.5, 1.24), steelMat, {
      x: side * 1.18,
      y: 0.86,
      z: 1.56,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.32, 0.5, 1.26), steelMat, {
      x: side * 1.18,
      y: 0.86,
      z: -1.46,
    });
  }

  const cabGeo = createSideProfileGeo(
    [
      [-0.44, 1.26],
      [-0.36, 1.94],
      [0.74, 1.94],
      [1.18, 1.28],
    ],
    1.94
  );
  addPart(ctx, body, cabGeo, glassMat);
  addPart(ctx, body, new THREE.BoxGeometry(1.88, 0.1, 1.16), paintMat, {
    x: 0,
    y: 1.96,
    z: 0.18,
  });

  const barRadius = 0.085;
  for (const side of [-1, 1]) {
    const postGeo = new THREE.CylinderGeometry(barRadius, barRadius, 0.82, 10);
    addPart(ctx, body, postGeo, chromeMat, {
      x: side * 0.84,
      y: 1.62,
      z: -0.58,
    });
    const braceGeo = new THREE.CylinderGeometry(barRadius * 0.85, barRadius * 0.85, 1.22, 10);
    addPart(ctx, body, braceGeo, chromeMat, {
      x: side * 0.84,
      y: 1.52,
      z: -1.04,
      rx: 0.82,
    });
  }
  const crossGeo = new THREE.CylinderGeometry(barRadius, barRadius, 1.76, 10);
  crossGeo.rotateZ(Math.PI / 2);
  addPart(ctx, body, crossGeo, chromeMat, {
    x: 0,
    y: 2.02,
    z: -0.58,
  });

  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.1, 0.18), steelMat, {
    x: 0,
    y: 2.08,
    z: 0.56,
  });
  for (const lx of [-0.54, -0.18, 0.18, 0.54]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.26, 0.14, 0.12), roofLightMat, {
      x: lx,
      y: 2.15,
      z: 0.62,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(1.94, 0.34, 0.16), steelMat, {
    x: 0,
    y: 0.96,
    z: 2.54,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.58, 0.32, 0.24), chromeMat, {
    x: 0,
    y: 0.52,
    z: 2.56,
    rx: -0.32,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.26, 0.14, 0.2), chromeMat, {
    x: 0,
    y: 0.72,
    z: 2.62,
  });

  addPart(ctx, body, new THREE.BoxGeometry(0.84, 0.04, 1.24), accentMat, {
    x: 0,
    y: 1.31,
    z: 1.82,
    castShadow: false,
  });

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.2, 0.1, 0.22), accentMat, {
    x: 0,
    y: 1.3,
    z: -2.44,
  });

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.42, 0.22, 0.12), headlightMat, {
      x: side * 0.86,
      y: 1.0,
      z: 2.56,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.44, 0.12), tailMat, {
      x: side * 0.98,
      y: 1.02,
      z: -2.54,
      castShadow: false,
    });
  }

  const brakeHaloMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const haloGeo = new THREE.PlaneGeometry(0.48, 0.62);
    ctx.disposableGeos.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
    halo.position.set(side * 0.98, 1.02, -2.62);
    halo.rotation.y = Math.PI;
    halo.visible = false;
    body.add(halo);
    brakeHaloMeshes.push(halo);
  }

  for (const px of [-0.66, 0.66]) {
    const pipeGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.38, 12);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, chromeMat, {
      x: px,
      y: 0.48,
      z: -2.56,
    });
  }

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [
      { x: -0.66, y: 0.48, z: -2.72 },
      { x: 0.66, y: 0.48, z: -2.72 },
    ],
    0xff7b29
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 1.24, z: -2.38, width: 2.26 },
    shadowWidth: 2.74,
    shadowLength: 5.45,
    frontLampZ: 2.6,
    lampSpacingX: 0.86,
  };
}

function buildGtStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): BodyBuildResult {
  // Kuro GT-40: Ultra-low Le Mans endurance GT with gleaming chrome accents & racing stripes
  const carbonMat = createTrimMat(ctx, 0x2f2520, 0.46, 0.2);
  const chromeMat = createChromeMat(ctx);
  const glassMat = createGlassMat(ctx, 0x1a283c);
  const headlightMat = createBasicMat(ctx, { color: 0xfff8df });
  const tailMat = createBasicMat(ctx, { color: 0xe6353b });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff3b30,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.68, 5.26);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.5,
    rearZ: -1.42,
    trackHalf: 1.18,
    radius: 0.42,
    rearRadius: 0.45,
    width: 0.4,
    rearWidth: 0.48,
    rimColor: 0xf0be42,
    spokeColor: 0x3b312a,
  });

  const hullGeo = createSideProfileGeo(
    [
      [-2.44, 0.28],
      [-2.5, 0.9],
      [-1.56, 0.96],
      [-0.45, 0.92],
      [1.15, 0.86],
      [2.16, 0.66],
      [2.52, 0.44],
      [2.48, 0.2],
      [-2.36, 0.2],
    ],
    2.32
  );
  addPart(ctx, body, hullGeo, paintMat);

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.32, 0.44, 1.32), paintMat, {
      x: side * 1.16,
      y: 0.58,
      z: 1.48,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.36, 0.52, 1.44), paintMat, {
      x: side * 1.18,
      y: 0.64,
      z: -1.4,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.14, 2.04), carbonMat, {
      x: side * 1.18,
      y: 0.24,
      z: 0.04,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.05, 0.05, 2.1), accentMat, {
      x: side * 1.31,
      y: 0.25,
      z: 0.04,
      castShadow: false,
    });
  }

  for (const hx of [-0.38, 0.38]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.46, 0.1, 0.96), carbonMat, {
      x: hx,
      y: 0.81,
      z: 1.56,
      rx: 0.2,
    });
  }
  addPart(ctx, body, new THREE.BoxGeometry(0.34, 0.03, 1.55), accentMat, {
    x: 0,
    y: 0.84,
    z: 1.62,
    rx: 0.19,
    castShadow: false,
  });

  const cabinGeo = createSideProfileGeo(
    [
      [-1.18, 0.94],
      [-0.46, 1.3],
      [0.42, 1.3],
      [1.18, 0.84],
    ],
    1.56
  );
  addPart(ctx, body, cabinGeo, glassMat);

  addPart(ctx, body, new THREE.BoxGeometry(0.46, 0.22, 0.86), paintMat, {
    x: 0,
    y: 1.38,
    z: -0.32,
  });
  addPart(ctx, body, new THREE.BoxGeometry(0.36, 0.12, 0.08), carbonMat, {
    x: 0,
    y: 1.39,
    z: 0.12,
  });
  for (const side of [-1, 1]) {
    const buttressGeo = createSideProfileGeo(
      [
        [-2.24, 0.92],
        [-2.24, 1.06],
        [-0.58, 1.28],
        [-0.64, 0.94],
      ],
      0.24
    );
    addPart(ctx, body, buttressGeo, paintMat, {
      x: side * 0.84,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.5, 0.08, 0.44), carbonMat, {
    x: 0,
    y: 0.19,
    z: 2.42,
  });

  addPart(ctx, body, new THREE.BoxGeometry(2.26, 0.26, 0.34), carbonMat, {
    x: 0,
    y: 0.3,
    z: -2.46,
  });
  for (const fx of [-0.66, -0.22, 0.22, 0.66]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.22, 0.4), carbonMat, {
      x: fx,
      y: 0.26,
      z: -2.54,
    });
  }

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.38, 0.09, 0.44), carbonMat, {
    x: 0,
    y: 1.24,
    z: -2.36,
    rx: -0.09,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.08, 0.32, 0.48), accentMat, {
      x: side * 1.18,
      y: 1.2,
      z: -2.36,
    });
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.1, 0.32, 0.24), carbonMat, {
      x: side * 0.78,
      y: 1.06,
      z: -2.28,
    });
  }

  for (const px of [-0.28, 0.28]) {
    const pipeGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.36, 12);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, chromeMat, {
      x: px,
      y: 0.66,
      z: -2.54,
    });
  }
  for (const side of [-1, 1]) {
    const tlGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.08, 14);
    tlGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, tlGeo, tailMat, {
      x: side * 0.84,
      y: 0.72,
      z: -2.52,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.46, 0.14, 0.32), headlightMat, {
      x: side * 0.86,
      y: 0.6,
      z: 2.26,
      rx: 0.24,
      castShadow: false,
    });
  }

  const brakeHaloMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const haloGeo = new THREE.PlaneGeometry(0.68, 0.44);
    ctx.disposableGeos.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
    halo.position.set(side * 0.84, 0.72, -2.6);
    halo.rotation.y = Math.PI;
    halo.visible = false;
    body.add(halo);
    brakeHaloMeshes.push(halo);
  }

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [
      { x: -0.28, y: 0.66, z: -2.68 },
      { x: 0.28, y: 0.66, z: -2.68 },
    ],
    0x2ea3b2
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 0.94, z: -2.32, width: 2.38 },
    shadowWidth: 2.68,
    shadowLength: 5.26,
    frontLampZ: 2.48,
    lampSpacingX: 0.84,
  };
}

function buildHyperStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshStandardMaterial,
  _accentMat: THREE.MeshStandardMaterial
): BodyBuildResult {
  // Phantom V12: Bespoke Riviera Monaco hyper-drifter with twin shark-fins & gold/rose prestige accents
  const stealthMat = createTrimMat(ctx, 0x262120, 0.42, 0.24);
  const chromeMat = createChromeMat(ctx);
  const glassMat = createGlassMat(ctx, 0x162236);
  const trimAccentMat = createBasicMat(ctx, { color: 0xf5c249 });
  const trimTurquoiseMat = createBasicMat(ctx, { color: 0x38d0dc });
  const headlightMat = createBasicMat(ctx, { color: 0xfff8e0 });
  const tailMat = createBasicMat(ctx, { color: 0xe63950 });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff3b52,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.78, 5.46);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.54,
    rearZ: -1.44,
    trackHalf: 1.22,
    radius: 0.43,
    rearRadius: 0.46,
    width: 0.42,
    rearWidth: 0.52,
    rimColor: 0xf5c249,
    spokeColor: 0x2e2825,
  });

  const hullGeo = createSideProfileGeo(
    [
      [-2.52, 0.28],
      [-2.6, 0.92],
      [-1.38, 0.98],
      [0.65, 0.86],
      [2.28, 0.56],
      [2.62, 0.36],
      [2.56, 0.2],
      [-2.44, 0.2],
    ],
    2.36
  );
  addPart(ctx, body, hullGeo, paintMat);

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.38, 0.44, 1.38), paintMat, {
      x: side * 1.19,
      y: 0.54,
      z: 1.5,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.42, 0.54, 1.5), paintMat, {
      x: side * 1.22,
      y: 0.62,
      z: -1.42,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.14, 2.34), stealthMat, {
      x: side * 1.26,
      y: 0.24,
      z: 0.04,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.06, 2.42), trimAccentMat, {
      x: side * 1.38,
      y: 0.26,
      z: 0.04,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.24, 0.48), stealthMat, {
      x: side * 1.28,
      y: 0.34,
      z: 2.26,
    });
  }

  const canopyGeo = createSideProfileGeo(
    [
      [-1.08, 0.94],
      [-0.32, 1.34],
      [0.52, 1.3],
      [1.42, 0.72],
    ],
    1.52
  );
  addPart(ctx, body, canopyGeo, glassMat);

  for (const side of [-1, 1]) {
    const finGeo = createSideProfileGeo(
      [
        [-2.48, 0.92],
        [-2.42, 1.54],
        [-0.98, 1.34],
        [-1.08, 0.94],
      ],
      0.11
    );
    addPart(ctx, body, finGeo, paintMat, {
      x: side * 0.72,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.08, 0.06, 1.48), trimAccentMat, {
      x: side * 0.72,
      y: 1.45,
      z: -1.72,
      rx: -0.14,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(0.88, 0.06, 1.42), stealthMat, {
    x: 0,
    y: 0.98,
    z: -1.68,
  });
  for (let i = 0; i < 4; i++) {
    addPart(ctx, body, new THREE.BoxGeometry(0.62, 0.04, 0.14), trimTurquoiseMat, {
      x: 0,
      y: 1.02,
      z: -1.24 - i * 0.28,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.6, 0.08, 0.44), stealthMat, {
    x: 0,
    y: 0.19,
    z: 2.48,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.56, 0.05, 0.08), trimAccentMat, {
    x: 0,
    y: 0.21,
    z: 2.7,
    castShadow: false,
  });

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.56, 0.08, 0.44), stealthMat, {
    x: 0,
    y: 1.42,
    z: -2.42,
    rx: -0.12,
  });
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.52, 0.04, 0.09), trimTurquoiseMat, {
    x: 0,
    y: 1.46,
    z: -2.6,
    castShadow: false,
  });

  addPart(ctx, body, new THREE.BoxGeometry(2.3, 0.26, 0.3), stealthMat, {
    x: 0,
    y: 0.32,
    z: -2.56,
  });
  const quadOffsets = [
    { x: -0.22, y: 0.56 },
    { x: 0.22, y: 0.56 },
    { x: -0.18, y: 0.38 },
    { x: 0.18, y: 0.38 },
  ];
  for (const qo of quadOffsets) {
    const pipeGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.36, 10);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, chromeMat, {
      x: qo.x,
      y: qo.y,
      z: -2.64,
    });
  }

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.62, 0.09, 0.18), headlightMat, {
      x: side * 0.78,
      y: 0.48,
      z: 2.52,
      ry: side * 0.22,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.76, 0.12, 0.1), tailMat, {
      x: side * 0.78,
      y: 0.78,
      z: -2.6,
      rz: side * 0.12,
      castShadow: false,
    });
  }

  const brakeHaloMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const haloGeo = new THREE.PlaneGeometry(0.92, 0.4);
    ctx.disposableGeos.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
    halo.position.set(side * 0.78, 0.78, -2.68);
    halo.rotation.y = Math.PI;
    halo.visible = false;
    body.add(halo);
    brakeHaloMeshes.push(halo);
  }

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [
      { x: -0.22, y: 0.52, z: -2.8 },
      { x: 0.22, y: 0.52, z: -2.8 },
    ],
    0x38d0dc
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 0.96, z: -2.38, width: 2.54 },
    shadowWidth: 2.78,
    shadowLength: 5.46,
    frontLampZ: 2.56,
    lampSpacingX: 0.78,
  };
}

// ---------------------------------------------------------------------------
// Public API: buildPlayerCar (all 10 styles + live Spoilers, Underglow, Night Mode, 3D Jumps)
// ---------------------------------------------------------------------------
export function buildPlayerCar(
  spec: CarSpec,
  colorOverride?: string,
  custom?: CarCustomization
): PlayerCarHandle {
  const ctx: BuildContext = {
    disposableGeos: [],
    disposableMats: [],
  };

  const root = new THREE.Group();
  root.name = `player-car-${spec.id}`;

  const body = new THREE.Group();
  body.name = 'car-body';
  root.add(body);

  const initialColor = colorOverride ?? spec.defaultColor;
  const paintMat = createPaintMat(ctx, initialColor, 0.28, 0.22);
  const accentMat = createPaintMat(ctx, spec.accentColor, 0.34, 0.16);

  const builders: Record<
    CarBodyStyle,
    (
      c: BuildContext,
      r: THREE.Group,
      b: THREE.Group,
      p: THREE.MeshStandardMaterial,
      a: THREE.MeshStandardMaterial
    ) => BodyBuildResult
  > = {
    jdm: buildJdmStyle,
    hatch: buildHatchStyle,
    mini_sc: buildMiniScStyle,
    muscle: buildMuscleStyle,
    tuner: buildTunerStyle,
    super: buildSuperStyle,
    boss: buildBossStyle,
    retro: buildRetroStyle,
    truck: buildTruckStyle,
    gt: buildGtStyle,
    hyper: buildHyperStyle,
  };

  const built = (builders[spec.bodyStyle] ?? buildJdmStyle)(ctx, root, body, paintMat, accentMat);

  const spoilerRig = buildCustomSpoilers(
    ctx,
    body,
    built.stockSpoilerGroup,
    built.spoilerMount,
    paintMat,
    accentMat
  );

  const underglowRig = addUnderglowRig(
    ctx,
    root,
    body,
    built.shadowWidth - 0.16,
    built.shadowLength - 0.2
  );

  const headlightBeams = addHeadlightBeams(ctx, root, built.frontLampZ, built.lampSpacingX);

  let currentSpoiler: SpoilerStyle = 'stock';
  let currentUnderglow: UnderglowColor = 'none';
  let nightDarkness = 0;
  let animTime = 0;
  let backfireTimer = 0;
  let boostVisual = 0;

  const baseTailColor = new THREE.Color(0xc42824);
  const brightTailColor = new THREE.Color(0xff382e);

  function syncLightingGlow(carY: number): void {
    const heightFade = 1 / (1 + Math.max(0, carY) * 0.2);

    const hasUnderglow = currentUnderglow !== 'none' && UNDERGLOW_HEX[currentUnderglow] !== null;
    underglowRig.poolGroup.visible = hasUnderglow;
    for (let i = 0; i < underglowRig.tubeMeshes.length; i++) {
      underglowRig.tubeMeshes[i].visible = hasUnderglow;
    }
    if (hasUnderglow) {
      const outerAlpha = (0.55 + nightDarkness * 0.45) * heightFade;
      const coreAlpha = (0.42 + nightDarkness * 0.54) * heightFade;
      underglowRig.poolMat.opacity = Math.min(1.0, outerAlpha);
      underglowRig.coreMat.opacity = Math.min(1.0, coreAlpha);
      underglowRig.poolGroup.position.y = 0.05 - carY;
      const spread = 1 + Math.max(0, carY) * 0.08;
      underglowRig.poolGroup.scale.set(spread, 1, spread);
    }

    const showBeams = nightDarkness > 0.16;
    headlightBeams.group.visible = showBeams;
    if (showBeams) {
      const beamAlpha = Math.min(0.68, ((nightDarkness - 0.16) / 0.84) * 0.65) * heightFade;
      headlightBeams.mat.opacity = beamAlpha;
      headlightBeams.group.position.y = -carY;
    }
  }

  function setSpoiler(style: SpoilerStyle): void {
    currentSpoiler = spoilerRig.groups[style] ? style : 'stock';
    (Object.keys(spoilerRig.groups) as SpoilerStyle[]).forEach((key) => {
      spoilerRig.groups[key].visible = key === currentSpoiler;
    });
  }

  function setUnderglow(color: UnderglowColor): void {
    currentUnderglow = color;
    const hex = UNDERGLOW_HEX[color];
    if (hex) {
      underglowRig.poolMat.color.set(hex);
      underglowRig.coreMat.color.set(hex);
      underglowRig.tubeMat.color.set(hex);
    }
    syncLightingGlow(root.position.y);
  }

  function setNightMode(darkness: number): void {
    nightDarkness = Math.max(0, Math.min(1, Number.isFinite(darkness) ? darkness : 0));
    syncLightingGlow(root.position.y);
  }

  setSpoiler(custom?.spoiler ?? 'stock');
  setUnderglow(custom?.underglow ?? 'none');

  function updateVisuals(state: VehicleState, rawDt: number): void {
    const dt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 0, 0), 0.05);
    animTime += dt;

    const carY = Math.max(0, Number.isFinite(state.y) ? state.y : 0);
    const airPitch = Number.isFinite(state.airPitch) ? state.airPitch : 0;

    root.position.set(state.x, carY, state.z);
    root.rotation.set(0, state.heading, 0);

    built.contactShadow.mesh.position.y = 0.072 - carY;
    const shadowScale = 1 + carY * 0.065;
    built.contactShadow.mesh.scale.set(shadowScale, 1, shadowScale);
    built.contactShadow.mat.opacity = 0.34 / (1 + carY * 0.16);

    syncLightingGlow(carY);

    body.rotation.set(state.pitch + airPitch, 0, state.roll);
    const engineVib = state.isAirborne
      ? 0
      : state.isBoosting
        ? Math.sin(animTime * 55) * 0.018
        : Math.sin(animTime * 22) * 0.004 * Math.min(1, state.speed / 20);
    body.position.y = engineVib;

    const steerPivots = built.wheelRig.frontSteerPivots;
    for (let i = 0; i < steerPivots.length; i++) {
      steerPivots[i].rotation.y = state.steerAngle;
    }
    const spinHubs = built.wheelRig.spinHubs;
    for (let i = 0; i < spinHubs.length; i++) {
      spinHubs[i].rotation.x = state.wheelSpin;
    }

    const brakingBright =
      state.pitch > 0.014 || state.isDrifting || state.forwardSpeed < -0.5;
    for (let i = 0; i < built.taillightMats.length; i++) {
      built.taillightMats[i].color.copy(
        brakingBright || nightDarkness > 0.5 ? brightTailColor : baseTailColor
      );
    }
    for (let i = 0; i < built.brakeHaloMeshes.length; i++) {
      built.brakeHaloMeshes[i].visible = brakingBright || nightDarkness > 0.45;
    }

    const targetBoost = state.isBoosting ? 1 : 0;
    boostVisual += (targetBoost - boostVisual) * (1 - Math.exp(-18 * dt));

    if (backfireTimer > 0) {
      backfireTimer = Math.max(0, backfireTimer - dt);
    } else if (
      !state.isBoosting &&
      state.isDrifting &&
      state.driftMultiplier >= 3 &&
      Math.sin(animTime * 19.7) > 0.96
    ) {
      backfireTimer = 0.09;
    }

    const flameActive = boostVisual > 0.06 || backfireTimer > 0;
    const flicker = 0.85 + Math.sin(animTime * 68) * 0.22 + Math.cos(animTime * 113) * 0.13;
    const lenScale =
      boostVisual > 0.06 ? (0.75 + boostVisual * 0.85) * flicker : 0.42 * flicker;
    const radScale =
      boostVisual > 0.06
        ? 0.78 + boostVisual * 0.35 * (0.9 + Math.sin(animTime * 80) * 0.15)
        : 0.62;

    const flames = built.flameRig.groups;
    for (let i = 0; i < flames.length; i++) {
      flames[i].visible = flameActive;
      if (flameActive) {
        flames[i].scale.set(radScale, radScale, lenScale);
      }
    }
  }

  function setColor(hex: string): void {
    paintMat.color.set(hex);
  }

  function getRearWheelOffsets(): { trackHalf: number; rearZ: number; wheelRadius: number } {
    return {
      trackHalf: built.wheelRig.trackHalf,
      rearZ: built.wheelRig.rearZ,
      wheelRadius: built.wheelRig.wheelRadius,
    };
  }

  function dispose(): void {
    for (let i = 0; i < ctx.disposableGeos.length; i++) {
      ctx.disposableGeos[i].dispose();
    }
    for (let i = 0; i < ctx.disposableMats.length; i++) {
      ctx.disposableMats[i].dispose();
    }
  }

  return {
    group: root,
    updateVisuals,
    setColor,
    setSpoiler,
    setUnderglow,
    setNightMode,
    getRearWheelOffsets,
    dispose,
  };
}

// ---------------------------------------------------------------------------
// Public API: buildPoliceCar (Mediterranean Polizia / Riviera Interceptor!)
// ---------------------------------------------------------------------------
export function buildPoliceCar(): PoliceCarHandle {
  const ctx: BuildContext = {
    disposableGeos: [],
    disposableMats: [],
  };

  const root = new THREE.Group();
  root.name = 'riviera-polizia-interceptor';

  const body = new THREE.Group();
  root.add(body);

  // Crisp Riviera Navy-Blue & Warm Cream Polizia livery (zero comic ink outlines!)
  const navyMat = createPaintMat(ctx, 0x1a3860, 0.28, 0.24);
  const creamMat = createPaintMat(ctx, 0xf7eedc, 0.3, 0.16);
  const goldStripeMat = createGoldMat(ctx);
  const glassMat = createGlassMat(ctx, 0x1c2c40);
  const chromeMat = createChromeMat(ctx);
  const headlightMat = createBasicMat(ctx, { color: 0xfff8d6 });
  const tailMat = createBasicMat(ctx, { color: 0xd9302c });

  // European Polizia glowing Sapphire-Blue & Bright White twin roof lightbar!
  const blueBeaconMat = createBasicMat(ctx, { color: 0x184280 });
  const whiteBeaconMat = createBasicMat(ctx, { color: 0x7a8ca3 });
  const blueHaloMat = createBasicMat(ctx, {
    color: 0x1e90ff,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const whiteHaloMat = createBasicMat(ctx, {
    color: 0xe6f4ff,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  addContactShadow(ctx, root, 2.52, 5.2);
  const headlightBeams = addHeadlightBeams(ctx, root, 2.52, 0.78);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.48,
    rearZ: -1.42,
    trackHalf: 1.1,
    radius: 0.42,
    width: 0.36,
    rimColor: 0xeaf0f5,
    spokeColor: 0x1d3557,
  });

  // Deep Riviera Navy-Blue glossy cruiser hull
  const hullGeo = createSideProfileGeo(
    [
      [-2.48, 0.34],
      [-2.52, 0.9],
      [-1.78, 0.98],
      [1.18, 0.96],
      [2.26, 0.84],
      [2.5, 0.62],
      [2.48, 0.28],
      [-2.4, 0.28],
    ],
    2.18
  );
  addPart(ctx, body, hullGeo, navyMat);

  // Crisp Warm Cream Riviera Polizia side doors + gold beltline trim + Italian Polizia door shield crests
  addPart(ctx, body, new THREE.BoxGeometry(2.24, 0.58, 1.98), creamMat, {
    x: 0,
    y: 0.68,
    z: -0.04,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.05, 0.08, 4.4), goldStripeMat, {
      x: side * 1.12,
      y: 0.66,
      z: 0.0,
      castShadow: false,
    });
    // Classic Polizia door crest emblem
    addPart(ctx, body, new THREE.BoxGeometry(0.05, 0.24, 0.24), navyMat, {
      x: side * 1.13,
      y: 0.68,
      z: 0.12,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.14, 0.14), goldStripeMat, {
      x: side * 1.135,
      y: 0.68,
      z: 0.12,
      castShadow: false,
    });
  }
  // Classic Italian Polizia cream hood center stripe + chrome grille bar
  addPart(ctx, body, new THREE.BoxGeometry(0.46, 0.03, 1.38), creamMat, {
    x: 0,
    y: 0.94,
    z: 1.66,
    rx: 0.09,
    castShadow: false,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.1, 0.2, 0.08), chromeMat, {
    x: 0,
    y: 0.68,
    z: 2.49,
    castShadow: false,
  });

  const cabinGeo = createSideProfileGeo(
    [
      [-1.58, 0.96],
      [-0.96, 1.54],
      [0.36, 1.54],
      [0.98, 0.96],
    ],
    1.86
  );
  addPart(ctx, body, cabinGeo, glassMat);

  // Warm Cream roof cap
  addPart(ctx, body, new THREE.BoxGeometry(1.78, 0.1, 1.36), creamMat, {
    x: 0,
    y: 1.56,
    z: -0.3,
  });

  // Polished Chrome European front push-bumper & chrome rear bumper
  addPart(ctx, body, new THREE.BoxGeometry(1.72, 0.1, 0.12), chromeMat, {
    x: 0,
    y: 0.52,
    z: 2.6,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.1, 0.12), chromeMat, {
    x: 0,
    y: 0.76,
    z: 2.58,
  });
  for (const rx of [-0.52, 0.52]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.11, 0.52, 0.18), chromeMat, {
      x: rx,
      y: 0.58,
      z: 2.58,
    });
  }
  addPart(ctx, body, new THREE.BoxGeometry(2.24, 0.14, 0.16), chromeMat, {
    x: 0,
    y: 0.38,
    z: -2.54,
  });

  // Sleek Riviera Polizia twin roof lightbar (Sapphire-Blue & White!)
  addPart(ctx, body, new THREE.BoxGeometry(1.52, 0.08, 0.32), chromeMat, {
    x: 0,
    y: 1.65,
    z: -0.18,
  });
  addPart(ctx, body, new THREE.BoxGeometry(0.32, 0.18, 0.28), navyMat, {
    x: 0,
    y: 1.76,
    z: -0.18,
  });

  // Left (+X) Sapphire-Blue beacon & Right (-X) Bright White beacon
  addPart(ctx, body, new THREE.BoxGeometry(0.56, 0.18, 0.28), blueBeaconMat, {
    x: 0.44,
    y: 1.76,
    z: -0.18,
    castShadow: false,
  });
  addPart(ctx, body, new THREE.BoxGeometry(0.56, 0.18, 0.28), whiteBeaconMat, {
    x: -0.44,
    y: 1.76,
    z: -0.18,
    castShadow: false,
  });

  const blueHaloGeo = new THREE.SphereGeometry(0.74, 10, 8);
  const whiteHaloGeo = new THREE.SphereGeometry(0.7, 10, 8);
  ctx.disposableGeos.push(blueHaloGeo, whiteHaloGeo);

  const blueHalo = new THREE.Mesh(blueHaloGeo, blueHaloMat);
  blueHalo.position.set(0.44, 1.82, -0.18);
  blueHalo.visible = false;
  body.add(blueHalo);

  const whiteHalo = new THREE.Mesh(whiteHaloGeo, whiteHaloMat);
  whiteHalo.position.set(-0.44, 1.82, -0.18);
  whiteHalo.visible = false;
  body.add(whiteHalo);

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.44, 0.16, 0.12), headlightMat, {
      x: side * 0.78,
      y: 0.7,
      z: 2.48,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.5, 0.16, 0.12), tailMat, {
      x: side * 0.72,
      y: 0.74,
      z: -2.52,
      castShadow: false,
    });
  }

  let sirenTime = Math.random() * 10;
  let wheelSpin = 0;

  const blueDim = new THREE.Color(0x184280);
  const blueHot = new THREE.Color(0x2ea3ff);
  const whiteDim = new THREE.Color(0x7c8ea6);
  const whiteHot = new THREE.Color(0xffffff);

  function setNightMode(darkness: number): void {
    const d = Math.max(0, Math.min(1, Number.isFinite(darkness) ? darkness : 0));
    const show = d > 0.18;
    headlightBeams.group.visible = show;
    if (show) {
      headlightBeams.mat.opacity = Math.min(0.62, ((d - 0.18) / 0.82) * 0.58);
    }
  }

  function updateVisuals(
    rawDt: number,
    speed: number,
    steerAngle: number,
    sirenOn: boolean
  ): void {
    const dt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 0, 0), 0.05);
    wheelSpin = (wheelSpin + (speed / 0.42) * dt) % (Math.PI * 200);

    for (let i = 0; i < wheelRig.frontSteerPivots.length; i++) {
      wheelRig.frontSteerPivots[i].rotation.y = steerAngle;
    }
    for (let i = 0; i < wheelRig.spinHubs.length; i++) {
      wheelRig.spinHubs[i].rotation.x = wheelSpin;
    }

    const targetRoll = Math.max(-0.14, Math.min(0.14, steerAngle * Math.min(speed, 30) * 0.009));
    body.rotation.z += (targetRoll - body.rotation.z) * (1 - Math.exp(-8 * dt));

    if (sirenOn) {
      sirenTime += dt;
      // Snappy European Polizia double-strobe alternating Sapphire-Blue & Bright White!
      const cycle = (sirenTime * 3.5) % 1.0;
      const blueFlash = (cycle >= 0.0 && cycle < 0.15) || (cycle >= 0.22 && cycle < 0.37);
      const whiteFlash = (cycle >= 0.5 && cycle < 0.65) || (cycle >= 0.72 && cycle < 0.87);

      blueBeaconMat.color.copy(blueFlash ? blueHot : blueDim);
      whiteBeaconMat.color.copy(whiteFlash ? whiteHot : whiteDim);
      blueHalo.visible = blueFlash;
      whiteHalo.visible = whiteFlash;

      if (blueFlash) {
        const s = 0.95 + Math.sin(sirenTime * 48) * 0.18;
        blueHalo.scale.setScalar(s);
      }
      if (whiteFlash) {
        const s = 0.95 + Math.cos(sirenTime * 48) * 0.18;
        whiteHalo.scale.setScalar(s);
      }
    } else {
      blueBeaconMat.color.copy(blueDim);
      whiteBeaconMat.color.copy(whiteDim);
      blueHalo.visible = false;
      whiteHalo.visible = false;
    }
  }

  function dispose(): void {
    for (let i = 0; i < ctx.disposableGeos.length; i++) {
      ctx.disposableGeos[i].dispose();
    }
    for (let i = 0; i < ctx.disposableMats.length; i++) {
      ctx.disposableMats[i].dispose();
    }
  }

  return {
    group: root,
    updateVisuals,
    setNightMode,
    dispose,
  };
}
