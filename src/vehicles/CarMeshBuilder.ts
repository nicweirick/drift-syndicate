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
// Shared cel-shading & glow resources (singleton, never disposed per vehicle)
// ---------------------------------------------------------------------------
let sharedToonGradient: THREE.DataTexture | null = null;
let sharedOutlineMat: THREE.MeshBasicMaterial | null = null;
let sharedCreaseMat: THREE.LineBasicMaterial | null = null;
let sharedUnderglowTex: THREE.Texture | null = null;
let sharedHeadlightBeamTex: THREE.Texture | null = null;

export function getVehicleToonGradient(): THREE.DataTexture {
  if (!sharedToonGradient) {
    // 4-band crisp cel-shading ramp: cool shadow, midtone, bright, highlight
    const data = new Uint8Array([
      102, 102, 102, 255,
      166, 166, 166, 255,
      224, 224, 224, 255,
      255, 255, 255, 255,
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

function getOutlineMaterial(): THREE.MeshBasicMaterial {
  if (!sharedOutlineMat) {
    sharedOutlineMat = new THREE.MeshBasicMaterial({
      color: 0x151822,
      side: THREE.BackSide,
    });
  }
  return sharedOutlineMat;
}

function getCreaseMaterial(): THREE.LineBasicMaterial {
  if (!sharedCreaseMat) {
    sharedCreaseMat = new THREE.LineBasicMaterial({
      color: 0x151822,
    });
  }
  return sharedCreaseMat;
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
    // Soft luminous oval neon pool radiating out from under the sills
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
    // Conical light fan widening from bottom (lamp) to top (road ahead)
    const grad = ctx.createLinearGradient(64, 128, 64, 0);
    grad.addColorStop(0.0, 'rgba(255, 248, 210, 0.92)');
    grad.addColorStop(0.45, 'rgba(255, 244, 195, 0.44)');
    grad.addColorStop(1.0, 'rgba(255, 244, 195, 0.0)');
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

interface BuildContext {
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
}

function createToonMat(ctx: BuildContext, color: THREE.ColorRepresentation): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color,
    gradientMap: getVehicleToonGradient(),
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
  outline?: number;
  crease?: boolean;
  creaseAngle?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

const _bbSize = new THREE.Vector3();
const _bbCenter = new THREE.Vector3();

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

  const thickness = opts.outline ?? 0.055;
  if (thickness > 0) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    if (bb) {
      bb.getSize(_bbSize);
      bb.getCenter(_bbCenter);
      const sx = _bbSize.x > 0.01 ? (_bbSize.x + thickness * 2) / _bbSize.x : 1.05;
      const sy = _bbSize.y > 0.01 ? (_bbSize.y + thickness * 2) / _bbSize.y : 1.05;
      const sz = _bbSize.z > 0.01 ? (_bbSize.z + thickness * 2) / _bbSize.z : 1.05;

      const outlineMesh = new THREE.Mesh(geo, getOutlineMaterial());
      outlineMesh.scale.set(
        Math.min(sx, 1.45),
        Math.min(sy, 1.45),
        Math.min(sz, 1.45)
      );
      outlineMesh.position.set(
        _bbCenter.x * (1 - outlineMesh.scale.x),
        _bbCenter.y * (1 - outlineMesh.scale.y),
        _bbCenter.z * (1 - outlineMesh.scale.z)
      );
      outlineMesh.castShadow = false;
      outlineMesh.receiveShadow = false;
      mesh.add(outlineMesh);
    }
  }

  if (opts.crease ?? true) {
    const edgesGeo = new THREE.EdgesGeometry(geo, opts.creaseAngle ?? 26);
    ctx.disposableGeos.push(edgesGeo);
    const lines = new THREE.LineSegments(edgesGeo, getCreaseMaterial());
    mesh.add(lines);
  }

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
  const tireMat = createToonMat(ctx, 0x1c1f29);
  const rimMat = createToonMat(ctx, config.rimColor);
  const spokeMat = createToonMat(ctx, config.spokeColor);
  const hubMat = createToonMat(ctx, 0x161922);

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

    const tireGeo = new THREE.CylinderGeometry(r, r, w, 14);
    tireGeo.rotateZ(Math.PI / 2);
    addPart(ctx, spinHub, tireGeo, tireMat, {
      outline: 0.048,
      crease: false,
    });

    const rimGeo = new THREE.CylinderGeometry(r * 0.66, r * 0.66, w + 0.04, 12);
    rimGeo.rotateZ(Math.PI / 2);
    addPart(ctx, spinHub, rimGeo, rimMat, {
      outline: 0,
      crease: true,
      creaseAngle: 35,
      castShadow: false,
    });

    const dishGeo = new THREE.CylinderGeometry(r * 0.52, r * 0.52, w + 0.055, 10);
    dishGeo.rotateZ(Math.PI / 2);
    addPart(ctx, spinHub, dishGeo, hubMat, {
      outline: 0,
      crease: false,
      castShadow: false,
    });

    const outerFaceX = pos.sideSign * (w * 0.5 + 0.032);
    for (let s = 0; s < 5; s++) {
      const ang = (s / 5) * Math.PI * 2;
      const spokeGeo = new THREE.BoxGeometry(0.04, r * 0.96, r * 0.19);
      const spoke = new THREE.Mesh(spokeGeo, spokeMat);
      ctx.disposableGeos.push(spokeGeo);
      spoke.position.set(outerFaceX, 0, 0);
      spoke.rotation.x = ang;
      spinHub.add(spoke);
    }

    const capGeo = new THREE.CylinderGeometry(r * 0.18, r * 0.18, w + 0.08, 8);
    capGeo.rotateZ(Math.PI / 2);
    addPart(ctx, spinHub, capGeo, rimMat, {
      outline: 0,
      crease: false,
      castShadow: false,
    });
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

    const outerGeo = new THREE.ConeGeometry(0.24, 1.55, 8);
    outerGeo.rotateX(-Math.PI / 2);
    outerGeo.translate(0, 0, -0.75);
    ctx.disposableGeos.push(outerGeo);
    const outerMat = createBasicMat(ctx, {
      color: outerColor,
      transparent: true,
      opacity: 0.92,
    });
    outerMats.push(outerMat);
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    fg.add(outerMesh);

    const innerGeo = new THREE.ConeGeometry(0.13, 1.0, 8);
    innerGeo.rotateX(-Math.PI / 2);
    innerGeo.translate(0, 0, -0.48);
    ctx.disposableGeos.push(innerGeo);
    const innerMat = createBasicMat(ctx, {
      color: 0xfffde6,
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
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  ctx.disposableGeos.push(geo);
  const mat = createBasicMat(ctx, {
    color: 0x0f121a,
    transparent: true,
    opacity: 0.36,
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
  poolMesh: THREE.Mesh;
  poolMat: THREE.MeshBasicMaterial;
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
  // Soft radial glowing neon light-pool directly on the asphalt beneath the chassis
  const poolGeo = new THREE.PlaneGeometry(width + 1.5, length + 1.5);
  poolGeo.rotateX(-Math.PI / 2);
  ctx.disposableGeos.push(poolGeo);
  const poolMat = createBasicMat(ctx, {
    map: getUnderglowTexture(),
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  const poolMesh = new THREE.Mesh(poolGeo, poolMat);
  poolMesh.position.y = 0.082;
  poolMesh.renderOrder = 3;
  poolMesh.visible = false;
  root.add(poolMesh);

  // Crisp glowing neon tube strips tucked along both lower side skirts
  const tubeMat = createBasicMat(ctx, {
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.92,
  });
  const tubeMeshes: THREE.Mesh[] = [];
  const tubeLen = Math.max(2.0, length * 0.56);
  const sideX = width * 0.48;
  for (const side of [-1, 1]) {
    const tubeGeo = new THREE.BoxGeometry(0.08, 0.07, tubeLen);
    ctx.disposableGeos.push(tubeGeo);
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.position.set(side * sideX, 0.21, 0);
    tube.visible = false;
    body.add(tube);
    tubeMeshes.push(tube);
  }

  return { poolMesh, poolMat, tubeMeshes, tubeMat };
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
    color: 0xfff5cc,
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
    // Rotate flat onto XZ plane so canvas top (v=1 -> local +Y -> -Z after -PI/2) points along +Z!
    // Rotate +PI/2 on X then PI on Y, OR rotateX(-PI/2) and rotateY(PI):
    // Let's check: PlaneGeometry local +Y is texture top (y=0 in canvas, faded wide tip),
    // local -Y is texture bottom (y=128 in canvas, bright narrow lamp base).
    // After rotateX(+Math.PI / 2): (x, y, 0) -> (x, 0, +y) so +Y (wide faded tip) points along +Z!
    // Wait: check normal of PlaneGeometry (+Z) after rotateX(+PI/2): (0,0,1) -> (0,-1,0) (down!).
    // Instead use rotateX(-Math.PI / 2) -> normal (0,+1,0) UP! Then rotateY(Math.PI) -> (-x, 0, +y):
    // wide faded tip (+Y) points along +Z AND normal still points +Y (UP)!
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
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): SpoilerRig {
  const carbonMat = createToonMat(ctx, 0x181c26);

  // 1. Ducktail spoiler
  const ducktail = new THREE.Group();
  ducktail.visible = false;
  addPart(ctx, ducktail, new THREE.BoxGeometry(mount.width * 0.94, 0.24, 0.34), paintMat, {
    x: 0,
    y: mount.y + 0.14,
    z: mount.z - 0.08,
    rx: -0.44,
    outline: 0.042,
  });
  addPart(ctx, ducktail, new THREE.BoxGeometry(mount.width * 0.92, 0.06, 0.1), accentMat, {
    x: 0,
    y: mount.y + 0.25,
    z: mount.z - 0.18,
    rx: -0.44,
    outline: 0.02,
    crease: false,
  });
  body.add(ducktail);

  // 2. Motorsport GT Wing
  const gt = new THREE.Group();
  gt.visible = false;
  const gtY = mount.y + 0.58;
  const gtZ = mount.z - 0.08;
  addPart(ctx, gt, new THREE.BoxGeometry(mount.width * 1.04, 0.085, 0.46), carbonMat, {
    x: 0,
    y: gtY,
    z: gtZ,
    rx: -0.11,
    outline: 0.045,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, gt, new THREE.BoxGeometry(0.08, 0.6, 0.24), carbonMat, {
      x: side * (mount.width * 0.28),
      y: mount.y + 0.29,
      z: mount.z + 0.02,
      rx: -0.16,
      outline: 0.028,
    });
    addPart(ctx, gt, new THREE.BoxGeometry(0.075, 0.36, 0.58), accentMat, {
      x: side * (mount.width * 0.52),
      y: gtY - 0.02,
      z: gtZ,
      outline: 0.032,
    });
  }
  body.add(gt);

  // 3. Extreme Twin-Deck Time-Attack Bi-Plane Wing!
  const twin = new THREE.Group();
  twin.visible = false;
  const lowerY = mount.y + 0.46;
  const upperY = mount.y + 0.84;
  const twinZ = mount.z - 0.12;
  addPart(ctx, twin, new THREE.BoxGeometry(mount.width * 1.06, 0.08, 0.44), carbonMat, {
    x: 0,
    y: lowerY,
    z: twinZ + 0.04,
    rx: -0.08,
    outline: 0.042,
  });
  addPart(ctx, twin, new THREE.BoxGeometry(mount.width * 1.12, 0.08, 0.4), carbonMat, {
    x: 0,
    y: upperY,
    z: twinZ - 0.1,
    rx: -0.18,
    outline: 0.045,
  });
  // Bright accent Gurney flap on top blade
  addPart(ctx, twin, new THREE.BoxGeometry(mount.width * 1.1, 0.06, 0.1), paintMat, {
    x: 0,
    y: upperY + 0.07,
    z: twinZ - 0.27,
    rx: -0.32,
    outline: 0.022,
    crease: false,
  });
  for (const side of [-1, 1]) {
    // Tall swan-neck dual pylons
    addPart(ctx, twin, new THREE.BoxGeometry(0.08, 0.84, 0.24), carbonMat, {
      x: side * (mount.width * 0.3),
      y: mount.y + 0.42,
      z: mount.z - 0.04,
      rx: -0.14,
      outline: 0.028,
    });
    // Massive dual-deck side endplates
    addPart(ctx, twin, new THREE.BoxGeometry(0.08, 0.68, 0.72), paintMat, {
      x: side * (mount.width * 0.55),
      y: mount.y + 0.65,
      z: twinZ - 0.04,
      outline: 0.036,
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
// Individual Car Body Builders (all 10 styles face +Z, wheels sit on y = 0)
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
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  const carbonMat = createToonMat(ctx, 0x1b1f2b);
  const glassMat = createToonMat(ctx, 0x20293d);
  const roofDarkMat = createToonMat(ctx, 0x222736);
  const sheenMat = createBasicMat(ctx, { color: 0x9fc2e8, transparent: true, opacity: 0.35 });
  const headlightMat = createBasicMat(ctx, { color: 0xfff8d9 });
  const tailMat = createBasicMat(ctx, { color: 0xc81e30 });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff2b4a,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const exhaustMat = createToonMat(ctx, 0x8d99ae);
  const helmetMat = createToonMat(ctx, 0xf28444);

  const contactShadow = addContactShadow(ctx, root, 2.58, 5.1);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.44,
    rearZ: -1.36,
    trackHalf: 1.12,
    radius: 0.41,
    width: 0.36,
    rearWidth: 0.42,
    rimColor: 0xc9a356,
    spokeColor: 0x242834,
  });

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
  addPart(ctx, body, hullGeo, paintMat, { outline: 0.06 });

  const flarePositions = [
    { x: 1.1, z: 1.44, w: 0.34, l: 1.12, h: 0.54 },
    { x: -1.1, z: 1.44, w: 0.34, l: 1.12, h: 0.54 },
    { x: 1.13, z: -1.36, w: 0.38, l: 1.24, h: 0.58 },
    { x: -1.13, z: -1.36, w: 0.38, l: 1.24, h: 0.58 },
  ];
  for (const f of flarePositions) {
    addPart(ctx, body, new THREE.BoxGeometry(f.w, f.h, f.l), paintMat, {
      x: f.x,
      y: 0.62,
      z: f.z,
      outline: 0.048,
    });
  }

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.22, 1.72), paintMat, {
      x: side * 1.12,
      y: 0.34,
      z: 0.05,
      outline: 0.04,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.14, 0.08, 1.78), carbonMat, {
      x: side * 1.18,
      y: 0.22,
      z: 0.05,
      outline: 0.03,
      crease: false,
    });
  }

  // Iconic BLACK VENTED CENTER HOOD
  addPart(ctx, body, new THREE.BoxGeometry(1.36, 0.14, 1.56), carbonMat, {
    x: 0,
    y: 0.91,
    z: 1.32,
    rx: 0.11,
    outline: 0.042,
  });
  for (const side of [-0.34, 0.34]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.36, 0.05, 0.42), accentMat, {
      x: side,
      y: 0.99,
      z: 1.42,
      rx: 0.11,
      outline: 0,
      crease: true,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.36, 0.09, 0.34), carbonMat, {
    x: 0,
    y: 0.24,
    z: 2.38,
    outline: 0.04,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.32, 0.26, 0.12), carbonMat, {
    x: 0,
    y: 0.42,
    z: 2.41,
    outline: 0,
    crease: true,
  });

  const cabinGeo = createSideProfileGeo(
    [
      [-1.72, 0.92],
      [-0.86, 1.46],
      [0.24, 1.47],
      [0.98, 0.93],
    ],
    1.76
  );
  addPart(ctx, body, cabinGeo, glassMat, { outline: 0.052 });

  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.08, 1.06), roofDarkMat, {
    x: 0,
    y: 1.48,
    z: -0.32,
    outline: 0.036,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.24, 0.03, 0.22), sheenMat, {
    x: 0.08,
    y: 1.24,
    z: 0.62,
    rx: 0.62,
    outline: 0,
    crease: false,
    castShadow: false,
  });
  addPart(ctx, body, new THREE.SphereGeometry(0.18, 10, 8), helmetMat, {
    x: -0.26,
    y: 1.22,
    z: 0.02,
    outline: 0.02,
    crease: false,
    castShadow: false,
  });

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.13, 0.18), paintMat, {
      x: side * 1.12,
      y: 1.02,
      z: 0.42,
      outline: 0.035,
    });
  }

  // Stock TALL BLACK REAR GT WING (mounted in swappable stockSpoilerGroup)
  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.38, 0.08, 0.44), carbonMat, {
    x: 0,
    y: 1.54,
    z: -2.26,
    rx: -0.1,
    outline: 0.045,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.08, 0.62, 0.24), carbonMat, {
      x: side * 0.62,
      y: 1.22,
      z: -2.14,
      rx: -0.18,
      outline: 0.03,
    });
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.07, 0.34, 0.56), carbonMat, {
      x: side * 1.19,
      y: 1.52,
      z: -2.26,
      outline: 0.035,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(1.78, 0.24, 0.22), carbonMat, {
    x: 0,
    y: 0.34,
    z: -2.4,
    outline: 0.035,
  });
  for (const xPos of [-0.56, 0.56]) {
    const pipeGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.36, 10);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, exhaustMat, {
      x: xPos,
      y: 0.33,
      z: -2.48,
      outline: 0.03,
      crease: false,
    });
  }

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.46, 0.15, 0.18), headlightMat, {
      x: side * 0.74,
      y: 0.66,
      z: 2.34,
      outline: 0.025,
      crease: false,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.54, 0.16, 0.12), tailMat, {
      x: side * 0.68,
      y: 0.72,
      z: -2.42,
      outline: 0.025,
      crease: false,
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
      { x: -0.56, y: 0.33, z: -2.62 },
      { x: 0.56, y: 0.33, z: -2.62 },
    ],
    0x00e5ff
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
    shadowLength: 5.1,
    frontLampZ: 2.4,
    lampSpacingX: 0.74,
  };
}

function buildHatchStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  const darkTrimMat = createToonMat(ctx, 0x202430);
  const glassMat = createToonMat(ctx, 0x232d42);
  const fogMat = createBasicMat(ctx, { color: 0xfff1a8 });
  const headlightMat = createBasicMat(ctx, { color: 0xfff9de });
  const tailMat = createBasicMat(ctx, { color: 0xc91e2e });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff2b4a,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const mudflapMat = createToonMat(ctx, 0xe63946);

  const contactShadow = addContactShadow(ctx, root, 2.46, 4.6);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.32,
    rearZ: -1.28,
    trackHalf: 1.08,
    radius: 0.42,
    width: 0.36,
    rimColor: 0xf4f6fa,
    spokeColor: 0xd9e1ec,
  });

  const hullGeo = createSideProfileGeo(
    [
      [-2.14, 0.34],
      [-2.2, 0.98],
      [-1.55, 1.02],
      [1.15, 1.0],
      [2.05, 0.84],
      [2.22, 0.58],
      [2.2, 0.28],
      [-2.04, 0.28],
    ],
    2.1
  );
  addPart(ctx, body, hullGeo, paintMat, { outline: 0.058 });

  const cabinGeo = createSideProfileGeo(
    [
      [-1.98, 0.98],
      [-1.68, 1.66],
      [0.34, 1.68],
      [0.98, 0.99],
    ],
    1.88
  );
  addPart(ctx, body, cabinGeo, glassMat, { outline: 0.052 });

  addPart(ctx, body, new THREE.BoxGeometry(1.76, 0.1, 1.88), paintMat, {
    x: 0,
    y: 1.69,
    z: -0.68,
    outline: 0.04,
  });
  addPart(ctx, body, new THREE.BoxGeometry(0.58, 0.24, 0.62), accentMat, {
    x: 0,
    y: 1.84,
    z: -0.18,
    outline: 0.04,
  });

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.28, 0.52, 1.04), paintMat, {
      x: side * 1.08,
      y: 0.62,
      z: 1.32,
      outline: 0.042,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.3, 0.54, 1.08), paintMat, {
      x: side * 1.09,
      y: 0.63,
      z: -1.28,
      outline: 0.042,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.34, 0.26, 0.06), mudflapMat, {
      x: side * 1.02,
      y: 0.22,
      z: -1.8,
      outline: 0.025,
      crease: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(1.36, 0.12, 0.22), darkTrimMat, {
    x: 0,
    y: 0.66,
    z: 2.26,
    outline: 0.03,
  });
  for (const fx of [-0.46, -0.16, 0.16, 0.46]) {
    const fogGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.14, 10);
    fogGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, fogGeo, fogMat, {
      x: fx,
      y: 0.74,
      z: 2.34,
      outline: 0.028,
      crease: false,
      castShadow: false,
    });
  }

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(1.96, 0.14, 0.48), accentMat, {
    x: 0,
    y: 1.78,
    z: -1.96,
    rx: -0.18,
    outline: 0.045,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.1, 0.34, 0.46), accentMat, {
      x: side * 0.96,
      y: 1.66,
      z: -1.92,
      outline: 0.032,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.16, 0.24, 0.26), darkTrimMat, {
    x: 0,
    y: 0.38,
    z: 2.18,
    outline: 0.035,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.16, 0.24, 0.24), darkTrimMat, {
    x: 0,
    y: 0.38,
    z: -2.16,
    outline: 0.035,
  });

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.36, 0.2, 0.12), headlightMat, {
      x: side * 0.8,
      y: 0.74,
      z: 2.18,
      outline: 0.025,
      crease: false,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.28, 0.44, 0.12), tailMat, {
      x: side * 0.86,
      y: 0.86,
      z: -2.18,
      outline: 0.025,
      crease: false,
      castShadow: false,
    });
  }

  const brakeHaloMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const haloGeo = new THREE.PlaneGeometry(0.56, 0.6);
    ctx.disposableGeos.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, brakeHaloMat);
    halo.position.set(side * 0.86, 0.86, -2.28);
    halo.rotation.y = Math.PI;
    halo.visible = false;
    body.add(halo);
    brakeHaloMeshes.push(halo);
  }

  const pipeGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.34, 10);
  pipeGeo.rotateX(Math.PI / 2);
  addPart(ctx, body, pipeGeo, createToonMat(ctx, 0x9aa5b4), {
    x: -0.58,
    y: 0.32,
    z: -2.26,
    outline: 0.03,
    crease: false,
  });

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [{ x: -0.58, y: 0.32, z: -2.4 }],
    0xff7b29
  );

  return {
    wheelRig,
    flameRig,
    taillightMats: [tailMat],
    brakeHaloMeshes,
    contactShadow,
    stockSpoilerGroup,
    spoilerMount: { y: 1.66, z: -1.84, width: 1.98 },
    shadowWidth: 2.46,
    shadowLength: 4.6,
    frontLampZ: 2.26,
    lampSpacingX: 0.76,
  };
}

function buildMuscleStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  const chromeMat = createToonMat(ctx, 0xd8e0ea);
  const darkGrilleMat = createToonMat(ctx, 0x181c26);
  const glassMat = createToonMat(ctx, 0x1e2638);
  const intakeRedMat = createBasicMat(ctx, { color: 0xe63946 });
  const headlightMat = createBasicMat(ctx, { color: 0xfff4c2 });
  const tailMat = createBasicMat(ctx, { color: 0xc91e2e });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff2b4a,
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
    rimColor: 0xd9e1ec,
    spokeColor: 0x262b38,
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
  addPart(ctx, body, hullGeo, paintMat, { outline: 0.062 });

  const cabinGeo = createSideProfileGeo(
    [
      [-1.96, 1.02],
      [-0.84, 1.5],
      [0.2, 1.5],
      [0.82, 0.99],
    ],
    1.8
  );
  addPart(ctx, body, cabinGeo, glassMat, { outline: 0.052 });

  addPart(ctx, body, new THREE.BoxGeometry(1.74, 0.08, 1.04), paintMat, {
    x: 0,
    y: 1.52,
    z: -0.34,
    outline: 0.036,
  });

  for (const sx of [-0.28, 0.28]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.03, 1.58), accentMat, {
      x: sx,
      y: 0.99,
      z: 1.66,
      rx: 0.035,
      outline: 0,
      crease: false,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.03, 1.06), accentMat, {
      x: sx,
      y: 1.57,
      z: -0.34,
      outline: 0,
      crease: false,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.03, 0.64), accentMat, {
      x: sx,
      y: 1.03,
      z: -2.24,
      outline: 0,
      crease: false,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(0.68, 0.34, 0.86), darkGrilleMat, {
    x: 0,
    y: 1.12,
    z: 1.48,
    outline: 0.04,
  });
  addPart(ctx, body, new THREE.BoxGeometry(0.76, 0.24, 0.98), chromeMat, {
    x: 0,
    y: 1.38,
    z: 1.54,
    outline: 0.042,
  });
  for (const bx of [-0.2, 0, 0.2]) {
    const valveGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8);
    valveGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, valveGeo, intakeRedMat, {
      x: bx,
      y: 1.38,
      z: 2.04,
      outline: 0,
      crease: false,
      castShadow: false,
    });
  }

  for (let i = 0; i < 4; i++) {
    addPart(ctx, body, new THREE.BoxGeometry(1.48, 0.05, 0.16), darkGrilleMat, {
      x: 0,
      y: 1.4 - i * 0.1,
      z: -1.04 - i * 0.22,
      rx: -0.25,
      outline: 0.02,
      crease: false,
    });
  }

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.24, 0.22, 0.28), accentMat, {
    x: 0,
    y: 1.08,
    z: -2.52,
    rx: -0.35,
    outline: 0.04,
  });

  addPart(ctx, body, new THREE.BoxGeometry(2.3, 0.18, 0.18), chromeMat, {
    x: 0,
    y: 0.42,
    z: -2.6,
    outline: 0.032,
  });

  addPart(ctx, body, new THREE.BoxGeometry(2.14, 0.34, 0.14), darkGrilleMat, {
    x: 0,
    y: 0.72,
    z: 2.56,
    outline: 0.03,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.3, 0.18, 0.22), chromeMat, {
    x: 0,
    y: 0.38,
    z: 2.6,
    outline: 0.032,
  });
  for (const hx of [-0.84, -0.58, 0.58, 0.84]) {
    const hlGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10);
    hlGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, hlGeo, headlightMat, {
      x: hx,
      y: 0.72,
      z: 2.62,
      outline: 0,
      crease: false,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(1.94, 0.2, 0.1), tailMat, {
    x: 0,
    y: 0.76,
    z: -2.6,
    outline: 0.028,
    crease: false,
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
    const pipeGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.34, 8);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, chromeMat, {
      x: px,
      y: 0.32,
      z: -2.64,
      outline: 0.025,
      crease: false,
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
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  const carbonMat = createToonMat(ctx, 0x191d28);
  const glassMat = createToonMat(ctx, 0x1d2538);
  const titaniumMat = createToonMat(ctx, 0x9eb2cc);
  const headlightMat = createBasicMat(ctx, { color: 0xeef9ff });
  const tailMat = createBasicMat(ctx, { color: 0xd41c2c });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff2244,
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
    rimColor: 0x3b4254,
    spokeColor: 0xd8e0ec,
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
  addPart(ctx, body, hullGeo, paintMat, { outline: 0.058 });

  const cabinGeo = createSideProfileGeo(
    [
      [-1.68, 0.98],
      [-0.86, 1.44],
      [0.28, 1.44],
      [1.04, 0.94],
    ],
    1.8
  );
  addPart(ctx, body, cabinGeo, glassMat, { outline: 0.05 });

  addPart(ctx, body, new THREE.BoxGeometry(1.66, 0.08, 1.12), paintMat, {
    x: 0,
    y: 1.46,
    z: -0.29,
    outline: 0.036,
  });

  addPart(ctx, body, new THREE.BoxGeometry(0.76, 0.08, 1.3), accentMat, {
    x: 0,
    y: 0.93,
    z: 1.42,
    rx: 0.12,
    outline: 0.03,
  });

  addPart(ctx, body, new THREE.BoxGeometry(2.44, 0.08, 0.42), carbonMat, {
    x: 0,
    y: 0.21,
    z: 2.38,
    outline: 0.04,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.18, 0.14, 0.32), carbonMat, {
      x: side * 1.18,
      y: 0.42,
      z: 2.16,
      rz: side * -0.28,
      outline: 0.025,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.22, 0.18, 2.04), carbonMat, {
      x: side * 1.15,
      y: 0.28,
      z: 0.04,
      outline: 0.036,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.48, 1.32), paintMat, {
      x: side * 1.15,
      y: 0.64,
      z: -1.36,
      outline: 0.042,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.04, 0.24, 0.28), carbonMat, {
    x: 0,
    y: 0.3,
    z: -2.44,
    outline: 0.036,
  });
  for (const fx of [-0.42, 0, 0.42]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.2, 0.34), carbonMat, {
      x: fx,
      y: 0.27,
      z: -2.52,
      outline: 0,
      crease: false,
    });
  }

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.26, 0.09, 0.42), paintMat, {
    x: 0,
    y: 1.38,
    z: -2.26,
    rx: -0.08,
    outline: 0.044,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.12, 0.44, 0.32), paintMat, {
      x: side * 0.96,
      y: 1.16,
      z: -2.22,
      outline: 0.032,
    });
  }

  for (const tx of [-0.82, -0.5, 0.5, 0.82]) {
    const tlGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.08, 12);
    tlGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, tlGeo, tailMat, {
      x: tx,
      y: 0.74,
      z: -2.48,
      outline: 0.022,
      crease: false,
      castShadow: false,
    });
  }

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.5, 0.14, 0.24), headlightMat, {
      x: side * 0.78,
      y: 0.66,
      z: 2.34,
      ry: side * 0.16,
      outline: 0.025,
      crease: false,
      castShadow: false,
    });
  }

  for (const px of [-0.72, 0.72]) {
    const pipeGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.4, 10);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, titaniumMat, {
      x: px,
      y: 0.31,
      z: -2.54,
      outline: 0.03,
      crease: false,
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
    0x00d9ff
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
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  const darkMat = createToonMat(ctx, 0x161926);
  const glassMat = createToonMat(ctx, 0x182238);
  const neonMat = createBasicMat(ctx, { color: 0x00f0ff });
  const headlightMat = createBasicMat(ctx, { color: 0xe0ffff });
  const tailMat = createBasicMat(ctx, { color: 0xff2a85 });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff2a85,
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
    rimColor: 0x00d9ff,
    spokeColor: 0x1e2230,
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
  addPart(ctx, body, wedgeGeo, paintMat, { outline: 0.06 });

  const canopyGeo = createSideProfileGeo(
    [
      [-1.12, 1.0],
      [-0.44, 1.32],
      [0.44, 1.3],
      [1.36, 0.74],
    ],
    1.68
  );
  addPart(ctx, body, canopyGeo, glassMat, { outline: 0.048 });

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.28, 0.44, 1.56), darkMat, {
      x: side * 1.16,
      y: 0.56,
      z: -0.62,
      outline: 0.04,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.07, 3.4), neonMat, {
      x: side * 1.21,
      y: 0.32,
      z: 0.0,
      outline: 0,
      crease: false,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(1.42, 0.08, 1.32), darkMat, {
    x: 0,
    y: 1.0,
    z: -1.68,
    outline: 0.03,
  });
  for (let i = 0; i < 5; i++) {
    addPart(ctx, body, new THREE.BoxGeometry(1.36, 0.06, 0.14), accentMat, {
      x: 0,
      y: 1.06 + (4 - i) * 0.03,
      z: -1.16 - i * 0.24,
      rx: -0.22,
      outline: 0.025,
    });
  }
  addPart(ctx, body, new THREE.BoxGeometry(0.92, 0.04, 1.06), neonMat, {
    x: 0,
    y: 1.03,
    z: -1.64,
    outline: 0,
    crease: false,
    castShadow: false,
  });

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.38, 0.09, 0.44), paintMat, {
    x: 0,
    y: 1.28,
    z: -2.36,
    outline: 0.044,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.14, 0.34, 0.38), paintMat, {
      x: side * 0.88,
      y: 1.1,
      z: -2.32,
      outline: 0.032,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.3, 0.06, 0.08), neonMat, {
    x: 0,
    y: 0.25,
    z: 2.54,
    outline: 0,
    crease: false,
    castShadow: false,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.56, 0.08, 0.14), headlightMat, {
      x: side * 0.72,
      y: 0.48,
      z: 2.48,
      outline: 0,
      crease: false,
      castShadow: false,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.18, 0.14, 0.1), tailMat, {
    x: 0,
    y: 0.78,
    z: -2.54,
    outline: 0.025,
    crease: false,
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
    addPart(ctx, body, new THREE.BoxGeometry(0.18, 0.14, 0.32), darkMat, {
      x: px,
      y: 0.36,
      z: -2.56,
      outline: 0.024,
      crease: false,
    });
  }

  const flameRig = addExhaustFlames(
    ctx,
    body,
    [
      { x: -0.26, y: 0.36, z: -2.7 },
      { x: 0.26, y: 0.36, z: -2.7 },
    ],
    0xff33cc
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
  paintMat: THREE.MeshToonMaterial,
  _accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  const goldMat = createToonMat(ctx, 0xffd23f);
  const goldGlowMat = createBasicMat(ctx, { color: 0xffe066 });
  const carbonMat = createToonMat(ctx, 0x161922);
  const glassMat = createToonMat(ctx, 0x1a2030);
  const headlightMat = createBasicMat(ctx, { color: 0xfff0a8 });
  const tailMat = createBasicMat(ctx, { color: 0xff2b3d });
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
    rimColor: 0xffd23f,
    spokeColor: 0xffc300,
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
  addPart(ctx, body, hullGeo, paintMat, { outline: 0.062 });

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.36, 0.48, 1.26), paintMat, {
      x: side * 1.18,
      y: 0.58,
      z: 1.48,
      outline: 0.048,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.42, 0.56, 1.44), paintMat, {
      x: side * 1.21,
      y: 0.64,
      z: -1.42,
      outline: 0.05,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.1, 2.2), goldMat, {
      x: side * 1.28,
      y: 0.24,
      z: 0.04,
      outline: 0.03,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.26, 0.12, 0.42), goldMat, {
      x: side * 1.26,
      y: 0.44,
      z: 2.18,
      rz: side * -0.22,
      outline: 0.028,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.6, 0.09, 0.44), carbonMat, {
    x: 0,
    y: 0.2,
    z: 2.44,
    outline: 0.04,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.58, 0.05, 0.1), goldMat, {
    x: 0,
    y: 0.22,
    z: 2.66,
    outline: 0,
    crease: false,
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
  addPart(ctx, body, cabinGeo, glassMat, { outline: 0.05 });

  const finGeo = createSideProfileGeo(
    [
      [-2.32, 0.96],
      [-2.24, 1.48],
      [-0.78, 1.44],
      [-0.95, 0.98],
    ],
    0.1
  );
  addPart(ctx, body, finGeo, paintMat, { outline: 0.036 });
  addPart(ctx, body, new THREE.BoxGeometry(0.12, 0.06, 1.42), goldMat, {
    x: 0,
    y: 1.49,
    z: -1.52,
    outline: 0,
    crease: false,
  });

  for (const hx of [-0.38, 0.38]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.16, 0.05, 1.38), goldMat, {
      x: hx,
      y: 0.91,
      z: 1.46,
      rx: 0.14,
      outline: 0,
      crease: false,
    });
  }

  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.68, 0.09, 0.48), carbonMat, {
    x: 0,
    y: 1.62,
    z: -2.4,
    rx: -0.12,
    outline: 0.048,
  });
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.64, 0.05, 0.16), goldMat, {
    x: 0,
    y: 1.71,
    z: -2.56,
    rx: -0.24,
    outline: 0.025,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.09, 0.66, 0.24), goldMat, {
      x: side * 0.72,
      y: 1.28,
      z: -2.26,
      rx: -0.2,
      outline: 0.03,
    });
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.08, 0.42, 0.68), goldMat, {
      x: side * 1.34,
      y: 1.6,
      z: -2.42,
      outline: 0.036,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(2.2, 0.28, 0.28), carbonMat, {
    x: 0,
    y: 0.32,
    z: -2.52,
    outline: 0.036,
  });
  for (const fx of [-0.48, 0, 0.48]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.07, 0.22, 0.34), goldMat, {
      x: fx,
      y: 0.28,
      z: -2.6,
      outline: 0,
      crease: false,
    });
  }
  for (const px of [-0.76, 0.76]) {
    const pipeGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.44, 10);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, goldMat, {
      x: px,
      y: 0.36,
      z: -2.6,
      outline: 0.03,
      crease: false,
    });
    const coreGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10);
    coreGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, coreGeo, goldGlowMat, {
      x: px,
      y: 0.36,
      z: -2.81,
      outline: 0,
      crease: false,
      castShadow: false,
    });
  }

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.56, 0.12, 0.2), headlightMat, {
      x: side * 0.78,
      y: 0.56,
      z: 2.46,
      ry: side * 0.2,
      outline: 0.02,
      crease: false,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.76, 0.14, 0.12), tailMat, {
      x: side * 0.72,
      y: 0.76,
      z: -2.56,
      outline: 0.022,
      crease: false,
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
    0xffd23f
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

// ---------------------------------------------------------------------------
// 4 BRAND-NEW V2 CAR BODY STYLES: retro, truck, gt, hyper
// ---------------------------------------------------------------------------

function buildRetroStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  // Panda 86: Classic boxy 80s JDM hatchback coupe with pop-up headlights & panda two-tone lower trim!
  const pandaDarkMat = createToonMat(ctx, 0x1e222e);
  const glassMat = createToonMat(ctx, 0x222c40);
  const sheenMat = createBasicMat(ctx, { color: 0xa4c8eb, transparent: true, opacity: 0.34 });
  const headlightMat = createBasicMat(ctx, { color: 0xfff5c4 });
  const amberMat = createBasicMat(ctx, { color: 0xffa726 });
  const tailMat = createBasicMat(ctx, { color: 0xc91e2e });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff2b4a,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const exhaustMat = createToonMat(ctx, 0x9aa5b4);

  const contactShadow = addContactShadow(ctx, root, 2.42, 4.92);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.4,
    rearZ: -1.34,
    trackHalf: 1.06,
    radius: 0.39,
    width: 0.34,
    rearWidth: 0.38,
    rimColor: 0xd0d7e2, // Classic Watanabe silver lip + charcoal spokes
    spokeColor: 0x242834,
  });

  // Crisp 80s wedge hatchback upper body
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
  addPart(ctx, body, upperHullGeo, paintMat, { outline: 0.056 });

  // Iconic PANDA TWO-TONE lower charcoal skirt & bumper wrap!
  addPart(ctx, body, new THREE.BoxGeometry(2.1, 0.28, 4.66), pandaDarkMat, {
    x: 0,
    y: 0.36,
    z: 0.0,
    outline: 0.048,
  });
  // Crisp panda side pin-stripe along beltline
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.07, 4.24), pandaDarkMat, {
      x: side * 1.04,
      y: 0.64,
      z: 0.02,
      outline: 0,
      crease: false,
    });
    // Boxy 80s fender flares
    addPart(ctx, body, new THREE.BoxGeometry(0.18, 0.38, 0.96), pandaDarkMat, {
      x: side * 1.05,
      y: 0.52,
      z: 1.4,
      outline: 0.036,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.2, 0.38, 1.02), pandaDarkMat, {
      x: side * 1.06,
      y: 0.52,
      z: -1.34,
      outline: 0.036,
    });
  }

  // Classic sloped AE86 hatchback cabin
  const cabinGeo = createSideProfileGeo(
    [
      [-2.1, 0.94],
      [-1.12, 1.48],
      [0.24, 1.48],
      [0.98, 0.94],
    ],
    1.78
  );
  addPart(ctx, body, cabinGeo, glassMat, { outline: 0.05 });

  // Painted roof cap + windshield reflection
  addPart(ctx, body, new THREE.BoxGeometry(1.66, 0.08, 1.32), paintMat, {
    x: 0,
    y: 1.5,
    z: -0.44,
    outline: 0.036,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.22, 0.03, 0.2), sheenMat, {
    x: 0.06,
    y: 1.24,
    z: 0.62,
    rx: 0.64,
    outline: 0,
    crease: false,
    castShadow: false,
  });

  // Signature POP-UP HEADLIGHT PODS (raised classic Trueno wedge housings!)
  for (const side of [-1, 1]) {
    // Pop-up lid housing
    addPart(ctx, body, new THREE.BoxGeometry(0.46, 0.24, 0.36), paintMat, {
      x: side * 0.68,
      y: 0.86,
      z: 2.02,
      rx: -0.14,
      outline: 0.034,
    });
    // Glowing square sealed-beam lamp face
    addPart(ctx, body, new THREE.BoxGeometry(0.38, 0.17, 0.08), headlightMat, {
      x: side * 0.68,
      y: 0.84,
      z: 2.21,
      outline: 0.02,
      crease: false,
      castShadow: false,
    });
    // Amber bumper turn signals
    addPart(ctx, body, new THREE.BoxGeometry(0.34, 0.09, 0.08), amberMat, {
      x: side * 0.72,
      y: 0.44,
      z: 2.34,
      outline: 0,
      crease: false,
      castShadow: false,
    });
  }

  // Sporty lower front lip
  addPart(ctx, body, new THREE.BoxGeometry(2.14, 0.09, 0.28), pandaDarkMat, {
    x: 0,
    y: 0.2,
    z: 2.32,
    outline: 0.032,
  });

  // Classic black stock rear trunk lip spoiler
  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(1.98, 0.14, 0.24), accentMat, {
    x: 0,
    y: 1.0,
    z: -2.26,
    rx: -0.24,
    outline: 0.036,
  });

  // 80s rectangular dual taillights
  addPart(ctx, body, new THREE.BoxGeometry(1.88, 0.2, 0.1), pandaDarkMat, {
    x: 0,
    y: 0.74,
    z: -2.33,
    outline: 0.024,
    crease: false,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.62, 0.14, 0.08), tailMat, {
      x: side * 0.58,
      y: 0.74,
      z: -2.37,
      outline: 0.018,
      crease: false,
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

  // Classic single angled JDM exhaust tip
  const pipeGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.36, 10);
  pipeGeo.rotateX(Math.PI / 2);
  addPart(ctx, body, pipeGeo, exhaustMat, {
    x: -0.62,
    y: 0.28,
    z: -2.42,
    outline: 0.028,
    crease: false,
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
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  // Dune Bruiser: Lifted wide-stance cel-shaded street/baja pickup with open bed, tubular rollbar, roof lightbar & beefy tires!
  const steelMat = createToonMat(ctx, 0x202430);
  const bedMat = createToonMat(ctx, 0x1a1e28);
  const glassMat = createToonMat(ctx, 0x202b40);
  const chromeMat = createToonMat(ctx, 0xd8e0ea);
  const roofLightMat = createBasicMat(ctx, { color: 0xfff5b8 });
  const headlightMat = createBasicMat(ctx, { color: 0xfff8d6 });
  const tailMat = createBasicMat(ctx, { color: 0xd41e2e });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff2b4a,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });

  const contactShadow = addContactShadow(ctx, root, 2.74, 5.45);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.56,
    rearZ: -1.46,
    trackHalf: 1.22,
    radius: 0.52, // Big lifted meaty tires!
    rearRadius: 0.52,
    width: 0.46,
    rearWidth: 0.5,
    rimColor: 0xffd23f,
    spokeColor: 0x222633,
  });

  // Lifted lower chassis skid frame
  addPart(ctx, body, new THREE.BoxGeometry(2.04, 0.34, 4.92), steelMat, {
    x: 0,
    y: 0.54,
    z: 0.0,
    outline: 0.052,
  });

  // Tall muscular pickup front hood + cab lower body
  addPart(ctx, body, new THREE.BoxGeometry(2.26, 0.62, 2.94), paintMat, {
    x: 0,
    y: 0.98,
    z: 1.06,
    outline: 0.06,
  });

  // Open rear pickup cargo bed (recessed floor + raised left/right/tailgate walls!)
  addPart(ctx, body, new THREE.BoxGeometry(2.02, 0.16, 2.04), bedMat, {
    x: 0,
    y: 0.74,
    z: -1.42,
    outline: 0.036,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.58, 2.08), paintMat, {
      x: side * 1.01,
      y: 1.0,
      z: -1.44,
      outline: 0.048,
    });
  }
  // Tailgate
  addPart(ctx, body, new THREE.BoxGeometry(2.22, 0.56, 0.18), paintMat, {
    x: 0,
    y: 1.0,
    z: -2.44,
    outline: 0.048,
  });
  // Angled spare desert tire strapped inside open bed!
  const spareGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 12);
  addPart(ctx, body, spareGeo, steelMat, {
    x: 0,
    y: 0.96,
    z: -1.52,
    rx: 0.32,
    outline: 0.036,
    crease: false,
  });

  // Chunky flared widebody wheel-arch fenders
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.32, 0.5, 1.24), steelMat, {
      x: side * 1.18,
      y: 0.86,
      z: 1.56,
      outline: 0.04,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.32, 0.5, 1.26), steelMat, {
      x: side * 1.18,
      y: 0.86,
      z: -1.46,
      outline: 0.04,
    });
  }

  // Tall boxy truck cab greenhouse + painted roof
  const cabGeo = createSideProfileGeo(
    [
      [-0.44, 1.26],
      [-0.36, 1.94],
      [0.74, 1.94],
      [1.18, 1.28],
    ],
    1.94
  );
  addPart(ctx, body, cabGeo, glassMat, { outline: 0.052 });
  addPart(ctx, body, new THREE.BoxGeometry(1.88, 0.1, 1.16), paintMat, {
    x: 0,
    y: 1.96,
    z: 0.18,
    outline: 0.04,
  });

  // Prominent TUBULAR ROLLBAR rising behind cab + diagonal rear braces into bed!
  const barRadius = 0.085;
  for (const side of [-1, 1]) {
    const postGeo = new THREE.CylinderGeometry(barRadius, barRadius, 0.82, 8);
    addPart(ctx, body, postGeo, steelMat, {
      x: side * 0.84,
      y: 1.62,
      z: -0.58,
      outline: 0.025,
      crease: false,
    });
    const braceGeo = new THREE.CylinderGeometry(barRadius * 0.85, barRadius * 0.85, 1.22, 8);
    addPart(ctx, body, braceGeo, steelMat, {
      x: side * 0.84,
      y: 1.52,
      z: -1.04,
      rx: 0.82,
      outline: 0.024,
      crease: false,
    });
  }
  const crossGeo = new THREE.CylinderGeometry(barRadius, barRadius, 1.76, 8);
  crossGeo.rotateZ(Math.PI / 2);
  addPart(ctx, body, crossGeo, steelMat, {
    x: 0,
    y: 2.02,
    z: -0.58,
    outline: 0.026,
    crease: false,
  });

  // 4-Lamp OFF-ROAD ROOF LIGHTBAR (blazing gold/white!)
  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.1, 0.18), steelMat, {
    x: 0,
    y: 2.08,
    z: 0.56,
    outline: 0.028,
  });
  for (const lx of [-0.54, -0.18, 0.18, 0.54]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.26, 0.14, 0.12), roofLightMat, {
      x: lx,
      y: 2.15,
      z: 0.62,
      outline: 0.02,
      crease: false,
      castShadow: false,
    });
  }

  // Heavy front steel bullbar + chrome skid plate + grille
  addPart(ctx, body, new THREE.BoxGeometry(1.94, 0.34, 0.16), steelMat, {
    x: 0,
    y: 0.96,
    z: 2.54,
    outline: 0.032,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.58, 0.32, 0.24), chromeMat, {
    x: 0,
    y: 0.52,
    z: 2.56,
    rx: -0.32,
    outline: 0.032,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.26, 0.14, 0.2), steelMat, {
    x: 0,
    y: 0.72,
    z: 2.62,
    outline: 0.03,
  });

  // Accent hood stripe
  addPart(ctx, body, new THREE.BoxGeometry(0.84, 0.04, 1.24), accentMat, {
    x: 0,
    y: 1.31,
    z: 1.82,
    outline: 0,
    crease: false,
  });

  // Stock spoiler group: rugged low tailgate accent lip
  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.2, 0.1, 0.22), accentMat, {
    x: 0,
    y: 1.3,
    z: -2.44,
    outline: 0.028,
  });

  // Bold rectangular truck headlights & tall vertical taillights
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.42, 0.22, 0.12), headlightMat, {
      x: side * 0.86,
      y: 1.0,
      z: 2.56,
      outline: 0.024,
      crease: false,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.44, 0.12), tailMat, {
      x: side * 0.98,
      y: 1.02,
      z: -2.54,
      outline: 0.022,
      crease: false,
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

  // Twin chunky chrome exhausts under rear bumper
  for (const px of [-0.66, 0.66]) {
    const pipeGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.38, 10);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, chromeMat, {
      x: px,
      y: 0.48,
      z: -2.56,
      outline: 0.028,
      crease: false,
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
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  // Kuro GT-40: Ultra-low widebody Le Mans endurance racer with sculpted hood vents, roof intake scoop, flying buttresses & wide rear diffuser!
  const carbonMat = createToonMat(ctx, 0x161a24);
  const glassMat = createToonMat(ctx, 0x1b263c);
  const cyanTrimMat = createBasicMat(ctx, { color: 0x00d9ff });
  const headlightMat = createBasicMat(ctx, { color: 0xf0fbff });
  const tailMat = createBasicMat(ctx, { color: 0xe6223a });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff2644,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const exhaustMat = createToonMat(ctx, 0xadb8c7);

  const contactShadow = addContactShadow(ctx, root, 2.68, 5.26);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.5,
    rearZ: -1.42,
    trackHalf: 1.18,
    radius: 0.42,
    rearRadius: 0.45,
    width: 0.4,
    rearWidth: 0.48,
    rimColor: 0x00d9ff,
    spokeColor: 0x1e2432,
  });

  // Ultra-low Le Mans endurance body profile (sleek curved nose + high rear haunches!)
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
  addPart(ctx, body, hullGeo, paintMat, { outline: 0.06 });

  // Sculpted wide endurance wheel arches + side aero air channels
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.32, 0.44, 1.32), paintMat, {
      x: side * 1.16,
      y: 0.58,
      z: 1.48,
      outline: 0.044,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.36, 0.52, 1.44), paintMat, {
      x: side * 1.18,
      y: 0.64,
      z: -1.4,
      outline: 0.046,
    });
    // Sculpted side endurance aero sill + cyan racing pin-stripe
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.14, 2.04), carbonMat, {
      x: side * 1.18,
      y: 0.24,
      z: 0.04,
      outline: 0.032,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.05, 0.05, 2.1), cyanTrimMat, {
      x: side * 1.31,
      y: 0.25,
      z: 0.04,
      outline: 0,
      crease: false,
      castShadow: false,
    });
  }

  // Deep sculpted twin Le Mans HOOD EXTRACTOR VENTS!
  for (const hx of [-0.38, 0.38]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.46, 0.1, 0.96), carbonMat, {
      x: hx,
      y: 0.81,
      z: 1.56,
      rx: 0.2,
      outline: 0.026,
    });
  }
  // Racing center hood stripe
  addPart(ctx, body, new THREE.BoxGeometry(0.32, 0.03, 1.55), accentMat, {
    x: 0,
    y: 0.84,
    z: 1.62,
    rx: 0.19,
    outline: 0,
    crease: false,
  });

  // Ultra-low wrap-around Le Mans teardrop cockpit
  const cabinGeo = createSideProfileGeo(
    [
      [-1.18, 0.94],
      [-0.46, 1.3],
      [0.42, 1.3],
      [1.18, 0.84],
    ],
    1.56
  );
  addPart(ctx, body, cabinGeo, glassMat, { outline: 0.048 });

  // Signature OVERHEAD ROOF INTAKE SCOOP + twin flying buttresses!
  addPart(ctx, body, new THREE.BoxGeometry(0.46, 0.22, 0.86), paintMat, {
    x: 0,
    y: 1.38,
    z: -0.32,
    outline: 0.034,
  });
  addPart(ctx, body, new THREE.BoxGeometry(0.36, 0.12, 0.08), carbonMat, {
    x: 0,
    y: 1.39,
    z: 0.12,
    outline: 0,
    crease: false,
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
      outline: 0.034,
    });
  }

  // Front carbon endurance splitter
  addPart(ctx, body, new THREE.BoxGeometry(2.5, 0.08, 0.44), carbonMat, {
    x: 0,
    y: 0.19,
    z: 2.42,
    outline: 0.036,
  });

  // Wide finned endurance REAR DIFFUSER
  addPart(ctx, body, new THREE.BoxGeometry(2.26, 0.26, 0.34), carbonMat, {
    x: 0,
    y: 0.3,
    z: -2.46,
    outline: 0.036,
  });
  for (const fx of [-0.66, -0.22, 0.22, 0.66]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.22, 0.4), carbonMat, {
      x: fx,
      y: 0.26,
      z: -2.54,
      outline: 0,
      crease: false,
    });
  }

  // Stock spoiler: sleek low-drag Le Mans rear deck wing bridging the buttresses
  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.38, 0.09, 0.44), carbonMat, {
    x: 0,
    y: 1.24,
    z: -2.36,
    rx: -0.09,
    outline: 0.042,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.08, 0.32, 0.48), accentMat, {
      x: side * 1.18,
      y: 1.2,
      z: -2.36,
      outline: 0.03,
    });
    addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(0.1, 0.32, 0.24), carbonMat, {
      x: side * 0.78,
      y: 1.06,
      z: -2.28,
      outline: 0.026,
    });
  }

  // Twin high-mount center endurance exhausts + twin glowing round turbine taillights!
  for (const px of [-0.28, 0.28]) {
    const pipeGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.36, 10);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, exhaustMat, {
      x: px,
      y: 0.66,
      z: -2.54,
      outline: 0.028,
      crease: false,
    });
  }
  for (const side of [-1, 1]) {
    const tlGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12);
    tlGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, tlGeo, tailMat, {
      x: side * 0.84,
      y: 0.72,
      z: -2.52,
      outline: 0.024,
      crease: false,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.46, 0.14, 0.32), headlightMat, {
      x: side * 0.86,
      y: 0.6,
      z: 2.26,
      rx: 0.24,
      outline: 0.024,
      crease: false,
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
    0x00d9ff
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
  paintMat: THREE.MeshToonMaterial,
  _accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  // Phantom V12: Stealth angular hyper-drifter with TWIN rear shark-fins, glowing neon trim strips, and quad center exhausts!
  const stealthMat = createToonMat(ctx, 0x151822);
  const glassMat = createToonMat(ctx, 0x161f34);
  const neonPinkMat = createBasicMat(ctx, { color: 0xff2e97 });
  const neonCyanMat = createBasicMat(ctx, { color: 0x00f0ff });
  const headlightMat = createBasicMat(ctx, { color: 0xe6ffff });
  const tailMat = createBasicMat(ctx, { color: 0xff2e97 });
  const brakeHaloMat = createBasicMat(ctx, {
    color: 0xff2e97,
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
    rimColor: 0xff2e97, // Glowing magenta hyper-rims!
    spokeColor: 0x1a1e2c,
  });

  // Angular stealth-fighter wedge monocoque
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
  addPart(ctx, body, hullGeo, paintMat, { outline: 0.062 });

  // Sculpted stealth fighter fender pods + glowing neon side trim blades
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.38, 0.44, 1.38), paintMat, {
      x: side * 1.19,
      y: 0.54,
      z: 1.5,
      outline: 0.048,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.42, 0.54, 1.5), paintMat, {
      x: side * 1.22,
      y: 0.62,
      z: -1.42,
      outline: 0.05,
    });
    // Carbon side aero winglet + blazing neon trim strip!
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.14, 2.34), stealthMat, {
      x: side * 1.26,
      y: 0.24,
      z: 0.04,
      outline: 0.032,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.06, 2.42), neonPinkMat, {
      x: side * 1.38,
      y: 0.26,
      z: 0.04,
      outline: 0,
      crease: false,
      castShadow: false,
    });
    // Front angular dive winglet
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.24, 0.48), stealthMat, {
      x: side * 1.28,
      y: 0.34,
      z: 2.26,
      outline: 0.028,
    });
  }

  // Fighter-jet narrow forward canopy
  const canopyGeo = createSideProfileGeo(
    [
      [-1.08, 0.94],
      [-0.32, 1.34],
      [0.52, 1.3],
      [1.42, 0.72],
    ],
    1.52
  );
  addPart(ctx, body, canopyGeo, glassMat, { outline: 0.048 });

  // Signature TWIN REAR SHARK-FINS flanking glowing V12 plasma spine!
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
      outline: 0.036,
    });
    // Glowing neon crest along each twin shark-fin!
    addPart(ctx, body, new THREE.BoxGeometry(0.08, 0.06, 1.48), neonPinkMat, {
      x: side * 0.72,
      y: 1.45,
      z: -1.72,
      rx: -0.14,
      outline: 0,
      crease: false,
      castShadow: false,
    });
  }

  // Glowing V12 glass engine spine down the center deck
  addPart(ctx, body, new THREE.BoxGeometry(0.88, 0.06, 1.42), stealthMat, {
    x: 0,
    y: 0.98,
    z: -1.68,
    outline: 0.025,
  });
  for (let i = 0; i < 4; i++) {
    addPart(ctx, body, new THREE.BoxGeometry(0.62, 0.04, 0.14), neonCyanMat, {
      x: 0,
      y: 1.02,
      z: -1.24 - i * 0.28,
      outline: 0,
      crease: false,
      castShadow: false,
    });
  }

  // Razor front splitter with neon accent lip
  addPart(ctx, body, new THREE.BoxGeometry(2.6, 0.08, 0.44), stealthMat, {
    x: 0,
    y: 0.19,
    z: 2.48,
    outline: 0.036,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.56, 0.05, 0.08), neonPinkMat, {
    x: 0,
    y: 0.21,
    z: 2.7,
    outline: 0,
    crease: false,
    castShadow: false,
  });

  // Stock spoiler: stealth active-aero bridge connecting the twin shark-fins
  const stockSpoilerGroup = new THREE.Group();
  body.add(stockSpoilerGroup);
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.56, 0.08, 0.44), stealthMat, {
    x: 0,
    y: 1.42,
    z: -2.42,
    rx: -0.12,
    outline: 0.044,
  });
  addPart(ctx, stockSpoilerGroup, new THREE.BoxGeometry(2.52, 0.04, 0.09), neonCyanMat, {
    x: 0,
    y: 1.46,
    z: -2.6,
    outline: 0,
    crease: false,
    castShadow: false,
  });

  // Quad CENTER-MOUNTED hyper exhaust cannons!
  addPart(ctx, body, new THREE.BoxGeometry(2.3, 0.26, 0.3), stealthMat, {
    x: 0,
    y: 0.32,
    z: -2.56,
    outline: 0.036,
  });
  const quadOffsets = [
    { x: -0.22, y: 0.56 },
    { x: 0.22, y: 0.56 },
    { x: -0.18, y: 0.38 },
    { x: 0.18, y: 0.38 },
  ];
  for (const qo of quadOffsets) {
    const pipeGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.36, 8);
    pipeGeo.rotateX(Math.PI / 2);
    addPart(ctx, body, pipeGeo, createToonMat(ctx, 0x9aa6ba), {
      x: qo.x,
      y: qo.y,
      z: -2.64,
      outline: 0.022,
      crease: false,
    });
  }

  // Razor laser headlights & dramatic full-width magenta X-blade taillights!
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.62, 0.09, 0.18), headlightMat, {
      x: side * 0.78,
      y: 0.48,
      z: 2.52,
      ry: side * 0.22,
      outline: 0,
      crease: false,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.76, 0.12, 0.1), tailMat, {
      x: side * 0.78,
      y: 0.78,
      z: -2.6,
      rz: side * 0.12,
      outline: 0.02,
      crease: false,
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
    0x00f0ff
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
  const paintMat = createToonMat(ctx, initialColor);
  const accentMat = createToonMat(ctx, spec.accentColor);

  const builders: Record<
    CarBodyStyle,
    (
      c: BuildContext,
      r: THREE.Group,
      b: THREE.Group,
      p: THREE.MeshToonMaterial,
      a: THREE.MeshToonMaterial
    ) => BodyBuildResult
  > = {
    jdm: buildJdmStyle,
    hatch: buildHatchStyle,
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

  // Build swappable 3D spoiler options (zero runtime geometry churn!)
  const spoilerRig = buildCustomSpoilers(
    ctx,
    body,
    built.stockSpoilerGroup,
    built.spoilerMount,
    paintMat,
    accentMat
  );

  // Build glowing neon underglow pool + side neon sills
  const underglowRig = addUnderglowRig(
    ctx,
    root,
    body,
    built.shadowWidth - 0.16,
    built.shadowLength - 0.2
  );

  // Build sunset/night ground-projected headlight beams
  const headlightBeams = addHeadlightBeams(ctx, root, built.frontLampZ, built.lampSpacingX);

  let currentSpoiler: SpoilerStyle = 'stock';
  let currentUnderglow: UnderglowColor = 'none';
  let nightDarkness = 0; // 0 = day, 0.55 = sunset, 1.0 = night
  let animTime = 0;
  let backfireTimer = 0;
  let boostVisual = 0;

  const baseTailColor = new THREE.Color(
    spec.bodyStyle === 'super' || spec.bodyStyle === 'hyper' ? 0xc41a64 : 0xb81a2b
  );
  const brightTailColor = new THREE.Color(
    spec.bodyStyle === 'super' || spec.bodyStyle === 'hyper' ? 0xff4da6 : 0xff2640
  );

  function syncLightingGlow(carY: number): void {
    const heightFade = 1 / (1 + Math.max(0, carY) * 0.22);

    // Underglow: subtle crisp tint in Day (0.38), vivid glowing neon pool at Sunset (0.68) & Night (0.94)!
    const hasUnderglow = currentUnderglow !== 'none' && UNDERGLOW_HEX[currentUnderglow] !== null;
    underglowRig.poolMesh.visible = hasUnderglow;
    for (let i = 0; i < underglowRig.tubeMeshes.length; i++) {
      underglowRig.tubeMeshes[i].visible = hasUnderglow;
    }
    if (hasUnderglow) {
      const baseAlpha = 0.38 + nightDarkness * 0.56;
      underglowRig.poolMat.opacity = baseAlpha * heightFade;
      underglowRig.poolMesh.position.y = 0.082 - carY;
      const spread = 1 + Math.max(0, carY) * 0.08;
      underglowRig.poolMesh.scale.set(spread, 1, spread);
    }

    // Headlight ground beams appear smoothly at Sunset & blaze cleanly at Night!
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
      underglowRig.tubeMat.color.set(hex);
    }
    syncLightingGlow(root.position.y);
  }

  function setNightMode(darkness: number): void {
    nightDarkness = Math.max(0, Math.min(1, Number.isFinite(darkness) ? darkness : 0));
    syncLightingGlow(root.position.y);
  }

  // Apply initial customization
  setSpoiler(custom?.spoiler ?? 'stock');
  setUnderglow(custom?.underglow ?? 'none');

  function updateVisuals(state: VehicleState, rawDt: number): void {
    const dt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 0, 0), 0.05);
    animTime += dt;

    const carY = Math.max(0, Number.isFinite(state.y) ? state.y : 0);
    const airPitch = Number.isFinite(state.airPitch) ? state.airPitch : 0;

    // Position (including 3D jump altitude!) & heading (heading = 0 points along +Z)
    root.position.set(state.x, carY, state.z);
    root.rotation.set(0, state.heading, 0);

    // Pin drop contact shadow cleanly to road surface y = 0.072 while scaling/fading gently with jump height!
    built.contactShadow.mesh.position.y = 0.072 - carY;
    const shadowScale = 1 + carY * 0.065;
    built.contactShadow.mesh.scale.set(shadowScale, 1, shadowScale);
    built.contactShadow.mat.opacity = 0.36 / (1 + carY * 0.16);

    // Sync underglow & headlight beams relative to ground altitude
    syncLightingGlow(carY);

    // Suspension pitch + 3D airborne pitch & body roll into drifts
    body.rotation.set(state.pitch + airPitch, 0, state.roll);
    const engineVib = state.isAirborne
      ? 0
      : state.isBoosting
        ? Math.sin(animTime * 55) * 0.018
        : Math.sin(animTime * 22) * 0.004 * Math.min(1, state.speed / 20);
    body.position.y = engineVib;

    // Front wheel steering & all-wheel spin
    const steerPivots = built.wheelRig.frontSteerPivots;
    for (let i = 0; i < steerPivots.length; i++) {
      steerPivots[i].rotation.y = state.steerAngle;
    }
    const spinHubs = built.wheelRig.spinHubs;
    for (let i = 0; i < spinHubs.length; i++) {
      spinHubs[i].rotation.x = state.wheelSpin;
    }

    // Brake light glow when decelerating, reversing, drifting, or night-time driving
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

    // Nitro exhaust flame cones + high-multiplier drift backfire pops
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
// Public API: buildPoliceCar
// ---------------------------------------------------------------------------
export function buildPoliceCar(): PoliceCarHandle {
  const ctx: BuildContext = {
    disposableGeos: [],
    disposableMats: [],
  };

  const root = new THREE.Group();
  root.name = 'police-interceptor';

  const body = new THREE.Group();
  root.add(body);

  const blackMat = createToonMat(ctx, 0x1b1e29);
  const whiteMat = createToonMat(ctx, 0xf3f6fa);
  const glassMat = createToonMat(ctx, 0x1f283b);
  const steelMat = createToonMat(ctx, 0x3b4252);
  const headlightMat = createBasicMat(ctx, { color: 0xfff8d6 });
  const tailMat = createBasicMat(ctx, { color: 0xd91e36 });

  const redBeaconMat = createBasicMat(ctx, { color: 0x7a1220 });
  const blueBeaconMat = createBasicMat(ctx, { color: 0x12327a });
  const redHaloMat = createBasicMat(ctx, {
    color: 0xff2233,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const blueHaloMat = createBasicMat(ctx, {
    color: 0x1e88ff,
    transparent: true,
    opacity: 0.55,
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
    rimColor: 0x262b38,
    spokeColor: 0xc2cbd6,
  });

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
  addPart(ctx, body, hullGeo, blackMat, { outline: 0.058 });

  addPart(ctx, body, new THREE.BoxGeometry(2.24, 0.58, 1.98), whiteMat, {
    x: 0,
    y: 0.68,
    z: -0.04,
    outline: 0.044,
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
  addPart(ctx, body, cabinGeo, glassMat, { outline: 0.05 });

  addPart(ctx, body, new THREE.BoxGeometry(1.78, 0.1, 1.36), whiteMat, {
    x: 0,
    y: 1.56,
    z: -0.3,
    outline: 0.038,
  });

  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.1, 0.12), steelMat, {
    x: 0,
    y: 0.54,
    z: 2.62,
    outline: 0.03,
  });
  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.1, 0.12), steelMat, {
    x: 0,
    y: 0.78,
    z: 2.58,
    outline: 0.03,
  });
  for (const rx of [-0.52, 0.52]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.12, 0.54, 0.2), steelMat, {
      x: rx,
      y: 0.6,
      z: 2.58,
      outline: 0.03,
    });
  }

  addPart(ctx, body, new THREE.BoxGeometry(1.48, 0.08, 0.34), blackMat, {
    x: 0,
    y: 1.65,
    z: -0.18,
    outline: 0.03,
  });

  addPart(ctx, body, new THREE.BoxGeometry(0.32, 0.18, 0.3), whiteMat, {
    x: 0,
    y: 1.76,
    z: -0.18,
    outline: 0.025,
  });

  addPart(ctx, body, new THREE.BoxGeometry(0.54, 0.18, 0.3), redBeaconMat, {
    x: 0.44,
    y: 1.76,
    z: -0.18,
    outline: 0.025,
    crease: false,
    castShadow: false,
  });
  addPart(ctx, body, new THREE.BoxGeometry(0.54, 0.18, 0.3), blueBeaconMat, {
    x: -0.44,
    y: 1.76,
    z: -0.18,
    outline: 0.025,
    crease: false,
    castShadow: false,
  });

  const redHaloGeo = new THREE.SphereGeometry(0.72, 10, 8);
  const blueHaloGeo = new THREE.SphereGeometry(0.72, 10, 8);
  ctx.disposableGeos.push(redHaloGeo, blueHaloGeo);

  const redHalo = new THREE.Mesh(redHaloGeo, redHaloMat);
  redHalo.position.set(0.44, 1.82, -0.18);
  redHalo.visible = false;
  body.add(redHalo);

  const blueHalo = new THREE.Mesh(blueHaloGeo, blueHaloMat);
  blueHalo.position.set(-0.44, 1.82, -0.18);
  blueHalo.visible = false;
  body.add(blueHalo);

  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.44, 0.16, 0.12), headlightMat, {
      x: side * 0.78,
      y: 0.7,
      z: 2.48,
      outline: 0.02,
      crease: false,
      castShadow: false,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.5, 0.16, 0.12), tailMat, {
      x: side * 0.72,
      y: 0.74,
      z: -2.52,
      outline: 0.02,
      crease: false,
      castShadow: false,
    });
  }

  let sirenTime = Math.random() * 10;
  let wheelSpin = 0;

  const redDim = new THREE.Color(0x6e131e);
  const redHot = new THREE.Color(0xff2938);
  const blueDim = new THREE.Color(0x132b6e);
  const blueHot = new THREE.Color(0x2ea3ff);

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
      const cycle = (sirenTime * 3.4) % 1.0;
      const redFlash = (cycle >= 0.0 && cycle < 0.14) || (cycle >= 0.22 && cycle < 0.36);
      const blueFlash = (cycle >= 0.5 && cycle < 0.64) || (cycle >= 0.72 && cycle < 0.86);

      redBeaconMat.color.copy(redFlash ? redHot : redDim);
      blueBeaconMat.color.copy(blueFlash ? blueHot : blueDim);
      redHalo.visible = redFlash;
      blueHalo.visible = blueFlash;

      if (redFlash) {
        const s = 0.95 + Math.sin(sirenTime * 48) * 0.18;
        redHalo.scale.setScalar(s);
      }
      if (blueFlash) {
        const s = 0.95 + Math.cos(sirenTime * 48) * 0.18;
        blueHalo.scale.setScalar(s);
      }
    } else {
      redBeaconMat.color.copy(redDim);
      blueBeaconMat.color.copy(blueDim);
      redHalo.visible = false;
      blueHalo.visible = false;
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
