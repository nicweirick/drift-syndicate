import * as THREE from 'three';
import type { CarBodyStyle, CarSpec, VehicleState } from '../types';

export interface PlayerCarHandle {
  group: THREE.Group;
  updateVisuals: (state: VehicleState, dt: number) => void;
  setColor: (hex: string) => void;
  getRearWheelOffsets: () => { trackHalf: number; rearZ: number; wheelRadius: number };
  dispose: () => void;
}

export interface PoliceCarHandle {
  group: THREE.Group;
  updateVisuals: (dt: number, speed: number, steerAngle: number, sirenOn: boolean) => void;
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Shared cel-shading resources (singleton, never disposed per vehicle)
// ---------------------------------------------------------------------------
let sharedToonGradient: THREE.DataTexture | null = null;
let sharedOutlineMat: THREE.MeshBasicMaterial | null = null;
let sharedCreaseMat: THREE.LineBasicMaterial | null = null;
let sharedContactShadowMat: THREE.MeshBasicMaterial | null = null;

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

function getContactShadowMaterial(): THREE.MeshBasicMaterial {
  if (!sharedContactShadowMat) {
    sharedContactShadowMat = new THREE.MeshBasicMaterial({
      color: 0x0f121a,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
  }
  return sharedContactShadowMat;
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
  outline?: number; // thickness in world units, 0 to skip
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
  // ExtrudeGeometry builds shape in XY with depth along +Z.
  // Rotate +90 deg around Y: (x_s, y_s, z_ext) -> (z_ext, y_s, -x_s).
  // Wait: to map shape's X directly to +Z and depth to centered X:
  // Rotate -90 deg around Y: (x_s, y_s, z_ext) -> (-z_ext, y_s, +x_s)!
  geo.rotateY(-Math.PI / 2);
  // Now depth runs from -width to 0 along X; translate by +width/2 to center on X=0!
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

    // Tire cylinder (axis along X)
    const tireGeo = new THREE.CylinderGeometry(r, r, w, 14);
    tireGeo.rotateZ(Math.PI / 2);
    addPart(ctx, spinHub, tireGeo, tireMat, {
      outline: 0.048,
      crease: false,
    });

    // Rim lip barrel (visible on outer face)
    const rimGeo = new THREE.CylinderGeometry(r * 0.66, r * 0.66, w + 0.04, 12);
    rimGeo.rotateZ(Math.PI / 2);
    addPart(ctx, spinHub, rimGeo, rimMat, {
      outline: 0,
      crease: true,
      creaseAngle: 35,
      castShadow: false,
    });

    // Inner recessed dish
    const dishGeo = new THREE.CylinderGeometry(r * 0.52, r * 0.52, w + 0.055, 10);
    dishGeo.rotateZ(Math.PI / 2);
    addPart(ctx, spinHub, dishGeo, hubMat, {
      outline: 0,
      crease: false,
      castShadow: false,
    });

    // 5-spoke star pattern on outer side so wheel rotation pops visually!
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

    // Center cap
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

    // Outer nitro cone pointing backward (-Z)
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

    // Hot white-yellow inner core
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

function addContactShadow(
  ctx: BuildContext,
  root: THREE.Group,
  width: number,
  length: number
): void {
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  ctx.disposableGeos.push(geo);
  const mesh = new THREE.Mesh(geo, getContactShadowMaterial());
  mesh.position.y = 0.072;
  mesh.renderOrder = 2;
  root.add(mesh);
}

// ---------------------------------------------------------------------------
// Individual Car Body Builders (all face +Z, wheels sit on y = 0)
// ---------------------------------------------------------------------------
interface BodyBuildResult {
  wheelRig: WheelRig;
  flameRig: FlameRig;
  taillightMats: THREE.MeshBasicMaterial[];
  brakeHaloMeshes: THREE.Mesh[];
}

function buildJdmStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  // Hero car honoring Kitsune S15 from photo-1..3.jpg:
  // White widebody coupe, black vented hood, dark tinted fastback cabin, wide arches, tall black GT wing!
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

  addContactShadow(ctx, root, 2.58, 5.1);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.44,
    rearZ: -1.36,
    trackHalf: 1.12,
    radius: 0.41,
    width: 0.36,
    rearWidth: 0.42,
    rimColor: 0xc9a356, // Warm bronze-gold lip matching photo-1..3!
    spokeColor: 0x242834,
  });

  // Sculpted lower widebody chassis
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

  // Widebody fender flares (front & rear left/right — signature stance!)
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

  // Side skirts linking front & rear flares
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.22, 1.72), paintMat, {
      x: side * 1.12,
      y: 0.34,
      z: 0.05,
      outline: 0.04,
    });
    // Lower black carbon skirt lip
    addPart(ctx, body, new THREE.BoxGeometry(0.14, 0.08, 1.78), carbonMat, {
      x: side * 1.18,
      y: 0.22,
      z: 0.05,
      outline: 0.03,
      crease: false,
    });
  }

  // Iconic BLACK VENTED CENTER HOOD (matching photo-1..3.jpg!)
  const hoodGeo = new THREE.BoxGeometry(1.36, 0.14, 1.56);
  addPart(ctx, body, hoodGeo, carbonMat, {
    x: 0,
    y: 0.91,
    z: 1.32,
    rx: 0.11,
    outline: 0.042,
  });
  // Recessed hood heat-extractor louvers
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

  // Front aggressive splitter + intercooler grille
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

  // Fastback dark cabin greenhouse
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

  // Crisp glossy dark roof cap + white pillar trim framing the cabin
  addPart(ctx, body, new THREE.BoxGeometry(1.56, 0.08, 1.06), roofDarkMat, {
    x: 0,
    y: 1.48,
    z: -0.32,
    outline: 0.036,
  });
  // Windshield specular reflection bar (classic cel-shaded detail!)
  addPart(ctx, body, new THREE.BoxGeometry(1.24, 0.03, 0.22), sheenMat, {
    x: 0.08,
    y: 1.24,
    z: 0.62,
    rx: 0.62,
    outline: 0,
    crease: false,
    castShadow: false,
  });
  // Subtle driver helmet visible inside cabin (echoing photo-2!)
  addPart(ctx, body, new THREE.SphereGeometry(0.18, 10, 8), helmetMat, {
    x: -0.26,
    y: 1.22,
    z: 0.02,
    outline: 0.02,
    crease: false,
    castShadow: false,
  });

  // Side mirrors
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.13, 0.18), paintMat, {
      x: side * 1.12,
      y: 1.02,
      z: 0.42,
      outline: 0.035,
    });
  }

  // Signature TALL BLACK REAR GT WING (iconic from photo-1..3.jpg!)
  addPart(ctx, body, new THREE.BoxGeometry(2.38, 0.08, 0.44), carbonMat, {
    x: 0,
    y: 1.54,
    z: -2.26,
    rx: -0.1,
    outline: 0.045,
  });
  for (const side of [-1, 1]) {
    // Wing struts
    addPart(ctx, body, new THREE.BoxGeometry(0.08, 0.62, 0.24), carbonMat, {
      x: side * 0.62,
      y: 1.22,
      z: -2.14,
      rx: -0.18,
      outline: 0.03,
    });
    // Vertical wing endplates
    addPart(ctx, body, new THREE.BoxGeometry(0.07, 0.34, 0.56), carbonMat, {
      x: side * 1.19,
      y: 1.52,
      z: -2.26,
      outline: 0.035,
    });
  }

  // Rear black diffuser & angled twin exhaust pipes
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

  // Angular headlights & glowing red rear light bar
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

  // Dynamic brake light glow halos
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

  return { wheelRig, flameRig, taillightMats: [tailMat], brakeHaloMeshes };
}

function buildHatchStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  // Compact chunky rally hot-hatch with roof scoop, rally fog pods, tall boxy hatch, rally wing!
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

  addContactShadow(ctx, root, 2.46, 4.6);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.32,
    rearZ: -1.28,
    trackHalf: 1.08,
    radius: 0.42,
    width: 0.36,
    rimColor: 0xf4f6fa, // Classic white rally tarmac wheels
    spokeColor: 0xd9e1ec,
  });

  // Chunky hatchback body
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

  // Tall boxy hatchback greenhouse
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

  // Painted roof panel + prominent RALLY ROOF SCOOP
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

  // Boxy Group-B rally fender arches + bright red rally mudflaps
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
    // Rear rally mudflaps
    addPart(ctx, body, new THREE.BoxGeometry(0.34, 0.26, 0.06), mudflapMat, {
      x: side * 1.02,
      y: 0.22,
      z: -1.8,
      outline: 0.025,
      crease: false,
    });
  }

  // Front rally fog-light pod bar (4 round rally lamps!)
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

  // Chunky upper roof-edge rally spoiler
  addPart(ctx, body, new THREE.BoxGeometry(1.96, 0.14, 0.48), accentMat, {
    x: 0,
    y: 1.78,
    z: -1.96,
    rx: -0.18,
    outline: 0.045,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.1, 0.34, 0.46), accentMat, {
      x: side * 0.96,
      y: 1.66,
      z: -1.92,
      outline: 0.032,
    });
  }

  // Front black bumper & rear bumper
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

  // Headlights & tall vertical hatchback taillights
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

  // Single chunky rally cannon exhaust on right-rear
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

  return { wheelRig, flameRig, taillightMats: [tailMat], brakeHaloMeshes };
}

function buildMuscleStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  // Long aggressive retro-80s V8 muscle coupe with exposed chrome supercharger & dual racing stripes!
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

  addContactShadow(ctx, root, 2.58, 5.45);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.56,
    rearZ: -1.48,
    trackHalf: 1.12,
    radius: 0.41,
    rearRadius: 0.46, // Big meaty drag-muscle rear tires!
    width: 0.36,
    rearWidth: 0.46,
    rimColor: 0xd9e1ec,
    spokeColor: 0x262b38,
  });

  // Long muscular slab-sided body with kicked rear haunches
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

  // Fastback cabin with aggressive rear louver slats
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

  // Painted roof panel
  addPart(ctx, body, new THREE.BoxGeometry(1.74, 0.08, 1.04), paintMat, {
    x: 0,
    y: 1.52,
    z: -0.34,
    outline: 0.036,
  });

  // Bold DUAL RACING STRIPES across hood, roof, and rear deck!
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

  // MASSIVE EXPOSED CHROME SUPERCHARGER BLOWER ON HOOD!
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
  // Triple red butterfly intake valves on front of blower scoop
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

  // Rear window muscle louvers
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

  // Ducktail rear muscle spoiler + rear chrome bumper
  addPart(ctx, body, new THREE.BoxGeometry(2.24, 0.22, 0.28), accentMat, {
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

  // Recessed dark front grille + quad round headlights + chrome front bumper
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

  // Full-width muscle taillights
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

  // Quad rear chrome exhausts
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

  return { wheelRig, flameRig, taillightMats: [tailMat], brakeHaloMeshes };
}

function buildTunerStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  // Sleek low-slung street tuner (Sakura GT-R) with twin tailpipes, rear diffuser, splitters, side skirts, quad round taillights!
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

  addContactShadow(ctx, root, 2.58, 5.18);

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

  // Low-slung athletic coupe silhouette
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

  // Sleek tapered cabin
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

  // Painted roof panel
  addPart(ctx, body, new THREE.BoxGeometry(1.66, 0.08, 1.12), paintMat, {
    x: 0,
    y: 1.46,
    z: -0.29,
    outline: 0.036,
  });

  // Hood NACA intake duct + subtle carbon center stripe
  addPart(ctx, body, new THREE.BoxGeometry(0.76, 0.08, 1.3), accentMat, {
    x: 0,
    y: 0.93,
    z: 1.42,
    rx: 0.12,
    outline: 0.03,
  });

  // Aggressive carbon front splitter + side canards + deep side skirts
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
    // Deep side skirts
    addPart(ctx, body, new THREE.BoxGeometry(0.22, 0.18, 2.04), carbonMat, {
      x: side * 1.15,
      y: 0.28,
      z: 0.04,
      outline: 0.036,
    });
    // Sculpted rear fender haunch flare
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.48, 1.32), paintMat, {
      x: side * 1.15,
      y: 0.64,
      z: -1.36,
      outline: 0.042,
    });
  }

  // Aggressive finned rear diffuser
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

  // Sculpted mid-high GT-R rear wing
  addPart(ctx, body, new THREE.BoxGeometry(2.26, 0.09, 0.42), paintMat, {
    x: 0,
    y: 1.38,
    z: -2.26,
    rx: -0.08,
    outline: 0.044,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.12, 0.44, 0.32), paintMat, {
      x: side * 0.96,
      y: 1.16,
      z: -2.22,
      outline: 0.032,
    });
  }

  // Iconic QUAD ROUND GT-R TAILLIGHTS!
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

  // Sharp swept-back LED headlights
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

  // Twin oversized titanium cannon tailpipes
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

  return { wheelRig, flameRig, taillightMats: [tailMat], brakeHaloMeshes };
}

function buildSuperStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshToonMaterial,
  accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  // Dramatic razor-sharp synthwave wedge supercar (Valkyrie Wedge) with louvered engine cover & neon accent strips!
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

  addContactShadow(ctx, root, 2.66, 5.3);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.48,
    rearZ: -1.42,
    trackHalf: 1.18,
    radius: 0.41,
    rearRadius: 0.45,
    width: 0.38,
    rearWidth: 0.48,
    rimColor: 0x00d9ff, // Neon-accented synthwave turbofan wheels!
    spokeColor: 0x1e2230,
  });

  // Dramatic Countach/Outrun razor-wedge body profile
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

  // Ultra-low swept-back cockpit canopy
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

  // Sculpted side wedge intakes with glowing NEON ACCENT STRIPS
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.28, 0.44, 1.56), darkMat, {
      x: side * 1.16,
      y: 0.56,
      z: -0.62,
      outline: 0.04,
    });
    // Neon side accent strip
    addPart(ctx, body, new THREE.BoxGeometry(0.06, 0.07, 3.4), neonMat, {
      x: side * 1.21,
      y: 0.32,
      z: 0.0,
      outline: 0,
      crease: false,
      castShadow: false,
    });
  }

  // Dramatic LOUVERED MID-ENGINE REAR DECK with neon underglow!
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
  // Glowing neon engine bay core peeking between louvers
  addPart(ctx, body, new THREE.BoxGeometry(0.92, 0.04, 1.06), neonMat, {
    x: 0,
    y: 1.03,
    z: -1.64,
    outline: 0,
    crease: false,
    castShadow: false,
  });

  // Low integrated Countach-style V-wing
  addPart(ctx, body, new THREE.BoxGeometry(2.38, 0.09, 0.44), paintMat, {
    x: 0,
    y: 1.28,
    z: -2.36,
    outline: 0.044,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.14, 0.34, 0.38), paintMat, {
      x: side * 0.88,
      y: 1.1,
      z: -2.32,
      outline: 0.032,
    });
  }

  // Front neon splitter strip & laser headlights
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

  // Full-width glowing synthwave rear light bar!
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

  // Center triple futuristic exhausts
  for (const px of [-0.26, 0, 0.26]) {
    const pipeGeo = new THREE.BoxGeometry(0.18, 0.14, 0.32);
    addPart(ctx, body, pipeGeo, darkMat, {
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

  return { wheelRig, flameRig, taillightMats: [tailMat], brakeHaloMeshes };
}

function buildBossStyle(
  ctx: BuildContext,
  root: THREE.Group,
  body: THREE.Group,
  paintMat: THREE.MeshToonMaterial,
  _accentMat: THREE.MeshToonMaterial
): BodyBuildResult {
  // Syndicate Apex: Ultra-wide hyper-drifter with dramatic aero fins, gold rims & trim, dorsal shark fin, glowing twin exhausts!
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

  addContactShadow(ctx, root, 2.78, 5.4);

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.52,
    rearZ: -1.44,
    trackHalf: 1.22,
    radius: 0.43,
    rearRadius: 0.46,
    width: 0.42,
    rearWidth: 0.5,
    rimColor: 0xffd23f, // Signature gleaming GOLD deep-dish rims!
    spokeColor: 0xffc300,
  });

  // Ultra-wide menacing hyper-drifter core body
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

  // Extreme widebody aero fenders with gold edge trim
  for (const side of [-1, 1]) {
    // Front aero flare
    addPart(ctx, body, new THREE.BoxGeometry(0.36, 0.48, 1.26), paintMat, {
      x: side * 1.18,
      y: 0.58,
      z: 1.48,
      outline: 0.048,
    });
    // Rear mega-flare
    addPart(ctx, body, new THREE.BoxGeometry(0.42, 0.56, 1.44), paintMat, {
      x: side * 1.21,
      y: 0.64,
      z: -1.42,
      outline: 0.05,
    });
    // Gold side-skirt aero blades
    addPart(ctx, body, new THREE.BoxGeometry(0.24, 0.1, 2.2), goldMat, {
      x: side * 1.28,
      y: 0.24,
      z: 0.04,
      outline: 0.03,
    });
    // Dramatic front dive-plane aero canards in gold
    addPart(ctx, body, new THREE.BoxGeometry(0.26, 0.12, 0.42), goldMat, {
      x: side * 1.26,
      y: 0.44,
      z: 2.18,
      rz: side * -0.22,
      outline: 0.028,
    });
  }

  // Aggressive front gold-trimmed splitter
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

  // Low aggressive teardrop fighter canopy + DORSAL SHARK FIN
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

  // Dorsal LMP-style aero shark fin with gold leading crest!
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

  // Gold vented hood stripes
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

  // MASSIVE MULTI-ELEMENT SWAN-NECK BOSS GT WING with GOLD ENDPLATES!
  addPart(ctx, body, new THREE.BoxGeometry(2.68, 0.09, 0.48), carbonMat, {
    x: 0,
    y: 1.62,
    z: -2.4,
    rx: -0.12,
    outline: 0.048,
  });
  addPart(ctx, body, new THREE.BoxGeometry(2.64, 0.05, 0.16), goldMat, {
    x: 0,
    y: 1.71,
    z: -2.56,
    rx: -0.24,
    outline: 0.025,
  });
  for (const side of [-1, 1]) {
    addPart(ctx, body, new THREE.BoxGeometry(0.09, 0.66, 0.24), goldMat, {
      x: side * 0.72,
      y: 1.28,
      z: -2.26,
      rx: -0.2,
      outline: 0.03,
    });
    addPart(ctx, body, new THREE.BoxGeometry(0.08, 0.42, 0.68), goldMat, {
      x: side * 1.34,
      y: 1.6,
      z: -2.42,
      outline: 0.036,
    });
  }

  // Aggressive gold-straked rear diffuser + glowing twin amber-gold exhaust cannons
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
    // Glowing inner hot exhaust ring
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

  // Razor golden-white headlights & full aggressive crimson light blades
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

  return { wheelRig, flameRig, taillightMats: [tailMat], brakeHaloMeshes };
}

// ---------------------------------------------------------------------------
// Public API: buildPlayerCar
// ---------------------------------------------------------------------------
export function buildPlayerCar(spec: CarSpec, colorOverride?: string): PlayerCarHandle {
  const ctx: BuildContext = {
    disposableGeos: [],
    disposableMats: [],
  };

  const root = new THREE.Group();
  root.name = `player-car-${spec.id}`;

  // Suspension body group pivots cleanly for pitch & roll while wheels stay planted on road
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
  };

  const built = (builders[spec.bodyStyle] ?? buildJdmStyle)(ctx, root, body, paintMat, accentMat);

  let animTime = 0;
  let backfireTimer = 0;
  let boostVisual = 0;

  const baseTailColor = new THREE.Color(
    spec.bodyStyle === 'super' ? 0xc41a64 : 0xb81a2b
  );
  const brightTailColor = new THREE.Color(
    spec.bodyStyle === 'super' ? 0xff4da6 : 0xff2640
  );

  function updateVisuals(state: VehicleState, rawDt: number): void {
    const dt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 0, 0), 0.05);
    animTime += dt;

    // Position & heading (heading = 0 points along +Z)
    root.position.set(state.x, 0, state.z);
    root.rotation.set(0, state.heading, 0);

    // Suspension pitch (nose lifts on accel/nitro, dips on brake) & body roll into drifts
    body.rotation.set(state.pitch, 0, state.roll);
    // Tiny subtle chassis bounce vibration when boosting or high speed
    const engineVib = state.isBoosting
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

    // Brake light glow when decelerating, reversing, or throwing tail out in a drift
    const brakingBright =
      state.pitch > 0.014 || state.isDrifting || state.forwardSpeed < -0.5;
    for (let i = 0; i < built.taillightMats.length; i++) {
      built.taillightMats[i].color.copy(brakingBright ? brightTailColor : baseTailColor);
    }
    for (let i = 0; i < built.brakeHaloMeshes.length; i++) {
      built.brakeHaloMeshes[i].visible = brakingBright;
    }

    // Nitro exhaust flame cones + subtle high-multiplier drift backfire pops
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
      boostVisual > 0.06
        ? (0.75 + boostVisual * 0.85) * flicker
        : 0.42 * flicker;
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

  // Lightbar beacon materials (dynamically animated when sirenOn)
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

  const wheelRig = addWheelSet(ctx, root, {
    frontZ: 1.48,
    rearZ: -1.42,
    trackHalf: 1.1,
    radius: 0.42,
    width: 0.36,
    rimColor: 0x262b38, // Classic steelie interceptor wheels
    spokeColor: 0xc2cbd6,
  });

  // Black front & rear cruiser chassis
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

  // Classic crisp WHITE police doors (high-contrast black-and-white interceptor!)
  addPart(ctx, body, new THREE.BoxGeometry(2.24, 0.58, 1.98), whiteMat, {
    x: 0,
    y: 0.68,
    z: -0.04,
    outline: 0.044,
  });

  // Cabin greenhouse + WHITE roof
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

  // Heavy-duty front steel RAM / PUSH BUMPER!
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

  // Roof Lightbar mounting frame
  addPart(ctx, body, new THREE.BoxGeometry(1.48, 0.08, 0.34), blackMat, {
    x: 0,
    y: 1.65,
    z: -0.18,
    outline: 0.03,
  });

  // Center white housing
  addPart(ctx, body, new THREE.BoxGeometry(0.32, 0.18, 0.3), whiteMat, {
    x: 0,
    y: 1.76,
    z: -0.18,
    outline: 0.025,
  });

  // Left (+X) RED beacon & Right (-X) BLUE beacon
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

  // Additive glowing siren halos (burst vividly when flashing!)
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

  // Headlights & Taillights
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

    // Subtle body lean into turns
    const targetRoll = Math.max(-0.14, Math.min(0.14, steerAngle * Math.min(speed, 30) * 0.009));
    body.rotation.z += (targetRoll - body.rotation.z) * (1 - Math.exp(-8 * dt));

    if (sirenOn) {
      sirenTime += dt;
      // Snappy realistic double-strobe alternating pattern (red-red, blue-blue!)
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
    dispose,
  };
}
