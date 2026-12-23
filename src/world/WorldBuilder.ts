import * as THREE from 'three';
import { JumpRamp, WORLD_HALF_SIZE } from '../types';
import {
  BuildingDef,
  CraneDef,
  DOCKS_DRIFT_DONUT,
  DriftZoneDef,
  HERO_ROUNDABOUT,
  LANDMARK_SPOTS,
  RoadSegment,
  WorldMapData,
} from './MapLayout';
import {
  INK_COLOR,
  addInkEdges,
  addInvertedOutline,
  createAsphaltTexture,
  createAwningTexture,
  createConcreteTexture,
  createContainerTexture,
  createDriftPaintTexture,
  createGrassTexture,
  createHazardStripeTexture,
  createHelipadTexture,
  createJumpRampDeckTexture,
  createNightWindowGlowMap,
  createOceanTexture,
  createRampApproachChevronTexture,
  createRoadArrowTexture,
  createSandTexture,
  createSidewalkTexture,
  createSoftGlowDiscTexture,
  createTealTileTexture,
  createToonMaterial,
  createWindowFacadeTexture,
  getInkLineMaterial,
  getOutlineMaterial,
} from './ToonMaterials';

interface PetalData {
  x: number;
  y: number;
  z: number;
  speedY: number;
  driftX: number;
  driftZ: number;
  phase: number;
  rotSpeed: number;
  scale: number;
}

export class WorldBuilder {
  public readonly root: THREE.Group;

  private oceanTexture: THREE.CanvasTexture;
  private foamMeshes: THREE.Mesh[] = [];
  private petalMesh: THREE.InstancedMesh | null = null;
  private petals: PetalData[] = [];
  private readonly dummyObj = new THREE.Object3D();
  private elapsed = 0;

  // V2 Night-mode reactive materials & animated landmarks (zero extra PointLights!)
  private readonly nightFacadeMats: THREE.MeshToonMaterial[] = [];
  private readonly nightAccentMats: Array<{
    mat: THREE.MeshToonMaterial;
    dayIntensity: number;
    nightIntensity: number;
  }> = [];
  private lampBulbMat: THREE.MeshToonMaterial | null = null;
  private lampPoolMat: THREE.MeshBasicMaterial | null = null;
  private lampPoolInst: THREE.InstancedMesh | null = null;
  private rampChevronMat: THREE.MeshBasicMaterial | null = null;
  private lighthouseBeamPivot: THREE.Group | null = null;
  private lighthouseBeamMat: THREE.MeshBasicMaterial | null = null;
  private koiSpireFinial: THREE.Object3D | null = null;
  private cargoShipGroup: THREE.Group | null = null;
  private towerBeaconMat: THREE.MeshBasicMaterial | null = null;
  private currentDarkness = 0;

  // Collector for merging all static architectural ink lines into a single draw call!
  private inkPositions: number[] = [];

  constructor(scene: THREE.Scene, map: WorldMapData) {
    this.root = new THREE.Group();
    this.root.name = 'DriftSyndicateWorld';
    scene.add(this.root);

    this.oceanTexture = createOceanTexture();

    this.buildOceanAndWater(map);
    this.buildDistrictTerrain();
    this.buildBoardwalkPier();
    this.buildRoadsAndPads(map);
    this.buildDriftZones(map.driftZones);
    this.buildRoadMarkings(map);
    this.buildJumpRamps(map.jumpRamps);
    this.buildHeroRoundabout();
    this.buildDocksDonutCenter();
    this.buildSidewalks(map);
    this.buildBuildings(map.buildings);
    this.buildLandmarks();
    this.buildContainers(map);
    this.buildCranes(map.cranes);
    this.buildTrees(map);
    this.buildStreetLamps(map);
    this.buildCoastalProps();
    this.buildSakuraPetals();
    this.flushMergedInkLines();

    // Ensure every InstancedMesh across the 840x840 world uploads matrices & never frustum-culls around (0,0,0)
    this.root.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        obj.instanceMatrix.needsUpdate = true;
        obj.frustumCulled = false;
      }
    });
  }

  /**
   * Appends transformed EdgesGeometry vertices for a Box/Cylinder/Cone/etc.
   * into the global static ink line buffer (1 draw call for the whole city!).
   */
  private pushInkEdges(
    geometry: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    thresholdAngle = 22,
  ): void {
    const edges = new THREE.EdgesGeometry(geometry, thresholdAngle);
    const pos = edges.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      this.inkPositions.push(v.x, v.y, v.z);
    }
    edges.dispose();
  }

  private flushMergedInkLines(): void {
    if (this.inkPositions.length === 0) return;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.inkPositions, 3));
    const lines = new THREE.LineSegments(geom, getInkLineMaterial(INK_COLOR, 0.92));
    lines.renderOrder = 2;
    lines.frustumCulled = false;
    this.root.add(lines);
    this.inkPositions = [];
  }

  // ---------------------------------------------------------------------------
  // 1. TURQUOISE OCEAN & SHORELINE FOAM
  // ---------------------------------------------------------------------------
  private buildOceanAndWater(_map: WorldMapData): void {
    this.oceanTexture.repeat.set(34, 34);
    const oceanMat = createToonMaterial(0xffffff, { map: this.oceanTexture });
    const oceanGeo = new THREE.PlaneGeometry(1400, 1400);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(0, -1.25, 0);
    oceanMesh.receiveShadow = true;
    this.root.add(oceanMesh);

    // Shimmering white/aqua coastal shoreline foam ribbons
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.78,
    });

    const addFoamStrip = (x: number, z: number, w: number, d: number) => {
      const geo = new THREE.PlaneGeometry(w, d);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, foamMat);
      mesh.position.set(x, -1.16, z);
      mesh.userData.baseX = x;
      mesh.userData.baseZ = z;
      mesh.userData.isHoriz = w > d;
      this.root.add(mesh);
      this.foamMeshes.push(mesh);
    };

    // South beach surf foam (z = 316 & z = 322)
    addFoamStrip(-170, 316.5, 340, 4.2);
    addFoamStrip(-170, 323.5, 340, 2.2);
    // West beach surf foam (x = -331 & x = -338)
    addFoamStrip(-331.5, 160, 4.2, 320);
    addFoamStrip(-338.5, 160, 2.2, 320);
    // Docks quay waterline foam
    addFoamStrip(338, 170, 2.4, 340);
    addFoamStrip(170, 338, 340, 2.4);
  }

  // ---------------------------------------------------------------------------
  // 2. DISTRICT BASE TERRAIN (Grass, Golden Sand, Concrete Quay Walls)
  // ---------------------------------------------------------------------------
  private buildDistrictTerrain(): void {
    const grassTex = createGrassTexture();
    grassTex.repeat.set(36, 18);
    const grassMat = createToonMaterial(0xffffff, { map: grassTex });

    // North Half (Downtown + Cherry Blossom Plaza): lush grass base
    const northTerrainGeo = new THREE.BoxGeometry(WORLD_HALF_SIZE * 2 + 100, 1.4, WORLD_HALF_SIZE + 60);
    const northTerrain = new THREE.Mesh(northTerrainGeo, grassMat);
    northTerrain.position.set(0, -1.0, -(WORLD_HALF_SIZE + 60) * 0.5);
    northTerrain.receiveShadow = true;
    this.root.add(northTerrain);

    // Coastal District: Golden Sand Beach slab (x: -332..0, z: 0..316)
    const sandTex = createSandTexture();
    sandTex.repeat.set(16, 16);
    const sandMat = createToonMaterial(0xffffff, { map: sandTex });
    const sandGeo = new THREE.BoxGeometry(332, 1.4, 316);
    const sandMesh = new THREE.Mesh(sandGeo, sandMat);
    sandMesh.position.set(-166, -1.0, 158);
    sandMesh.receiveShadow = true;
    this.root.add(sandMesh);

    // Inland Coastal Lush Grass Lawn (so hills/villas sit on green grass grading into golden sand!)
    const coastGrassTex = createGrassTexture().clone();
    coastGrassTex.repeat.set(14, 14);
    coastGrassTex.needsUpdate = true;
    const coastGrassMat = createToonMaterial(0xeaf5d0, { map: coastGrassTex });
    const coastGrassGeo = new THREE.PlaneGeometry(268, 260);
    coastGrassGeo.rotateX(-Math.PI / 2);
    const coastGrass = new THREE.Mesh(coastGrassGeo, coastGrassMat);
    coastGrass.position.set(-134, -0.26, 130);
    coastGrass.receiveShadow = true;
    this.root.add(coastGrass);

    // Industrial Docks Concrete Apron + Steep Harbor Quay Wall (x: 0..335, z: 0..335)
    const concreteTex = createConcreteTexture();
    concreteTex.repeat.set(22, 22);
    const concreteMat = createToonMaterial(0xffffff, { map: concreteTex });
    const dockSlabGeo = new THREE.BoxGeometry(335, 2.2, 335);
    const dockSlab = new THREE.Mesh(dockSlabGeo, concreteMat);
    dockSlab.position.set(167.5, -1.38, 167.5);
    dockSlab.receiveShadow = true;
    this.root.add(dockSlab);

    // Quay edge dark ink & yellow/black hazard safety trim along harbor dropoff
    const hazardTex = createHazardStripeTexture();
    hazardTex.repeat.set(42, 1);
    const hazardMat = createToonMaterial(0xffffff, { map: hazardTex });

    const eastTrimGeo = new THREE.BoxGeometry(2.2, 0.32, 336);
    const eastTrim = new THREE.Mesh(eastTrimGeo, hazardMat);
    eastTrim.position.set(334.2, -0.18, 168);
    eastTrim.receiveShadow = true;
    this.root.add(eastTrim);
    this.pushInkEdges(eastTrimGeo, new THREE.Matrix4().makeTranslation(334.2, -0.18, 168));

    const southTrimGeo = new THREE.BoxGeometry(336, 0.32, 2.2);
    const southTrim = new THREE.Mesh(southTrimGeo, hazardMat);
    southTrim.position.set(168, -0.18, 334.2);
    southTrim.receiveShadow = true;
    this.root.add(southTrim);
    this.pushInkEdges(southTrimGeo, new THREE.Matrix4().makeTranslation(168, -0.18, 334.2));

    // Harbor mooring bollards along quay edges
    const bollardGeo = new THREE.CylinderGeometry(0.65, 0.85, 1.3, 8);
    const bollardMat = createToonMaterial(0x3a404d);
    const bollardPositions: Array<[number, number]> = [];
    for (let z = 25; z <= 320; z += 34) bollardPositions.push([331.5, z]);
    for (let x = 25; x <= 320; x += 34) bollardPositions.push([x, 331.5]);

    const bollardInst = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardPositions.length);
    const bollardOutline = new THREE.InstancedMesh(bollardGeo, getOutlineMaterial(), bollardPositions.length);
    bollardInst.castShadow = true;
    bollardInst.receiveShadow = true;
    bollardPositions.forEach(([bx, bz], i) => {
      this.dummyObj.position.set(bx, 0.4, bz);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      bollardInst.setMatrixAt(i, this.dummyObj.matrix);
      this.dummyObj.scale.set(1.12, 1.06, 1.12);
      this.dummyObj.updateMatrix();
      bollardOutline.setMatrixAt(i, this.dummyObj.matrix);
    });
    this.root.add(bollardInst, bollardOutline);
  }

  // ---------------------------------------------------------------------------
  // 3. COASTAL WOODEN BOARDWALK PIER (jutting into south turquoise ocean!)
  // ---------------------------------------------------------------------------
  private buildBoardwalkPier(): void {
    const pierX = -180;
    const startZ = 282;
    const endZ = 374;
    const length = endZ - startZ;
    const width = 16;

    const woodMat = createToonMaterial(0xc8955c);
    const darkWoodMat = createToonMaterial(0x7c5531);

    const deckGeo = new THREE.BoxGeometry(width, 0.7, length);
    const deck = new THREE.Mesh(deckGeo, woodMat);
    deck.position.set(pierX, -0.05, (startZ + endZ) * 0.5);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.root.add(deck);
    this.pushInkEdges(deckGeo, new THREE.Matrix4().makeTranslation(pierX, -0.05, (startZ + endZ) * 0.5));

    // Wooden pilings & side railing posts
    const postGeo = new THREE.CylinderGeometry(0.45, 0.5, 4.2, 7);
    const posts: Array<[number, number]> = [];
    for (let z = startZ + 6; z <= endZ - 2; z += 12) {
      posts.push([pierX - width * 0.5 + 0.8, z]);
      posts.push([pierX + width * 0.5 - 0.8, z]);
    }
    const postInst = new THREE.InstancedMesh(postGeo, darkWoodMat, posts.length);
    postInst.castShadow = true;
    posts.forEach(([px, pz], i) => {
      this.dummyObj.position.set(px, -0.4, pz);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      postInst.setMatrixAt(i, this.dummyObj.matrix);
    });
    this.root.add(postInst);

    // Side rails along pier
    const railGeo = new THREE.BoxGeometry(0.35, 0.35, length - 4);
    for (const side of [-1, 1]) {
      const rx = pierX + side * (width * 0.5 - 0.8);
      const rail = new THREE.Mesh(railGeo, darkWoodMat);
      rail.position.set(rx, 1.35, (startZ + endZ) * 0.5);
      this.root.add(rail);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. ASPHALT ROADS & DOCK DRIFT YARDS
  // ---------------------------------------------------------------------------
  private buildRoadsAndPads(map: WorldMapData): void {
    const baseAsphalt = createAsphaltTexture();

    const makeAsphaltMat = (repeatU: number, repeatV: number): THREE.MeshToonMaterial => {
      const tex = baseAsphalt.clone();
      tex.repeat.set(Math.max(1, repeatU), Math.max(1, repeatV));
      tex.needsUpdate = true;
      return createToonMaterial(0xffffff, { map: tex });
    };

    // Open industrial asphalt drift pads in Docks (y = -0.02 so roads layer cleanly above)
    for (const pad of map.asphaltPads) {
      const w = pad.maxX - pad.minX;
      const d = pad.maxZ - pad.minZ;
      const geo = new THREE.PlaneGeometry(w, d);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, makeAsphaltMat(w / 32, d / 32));
      mesh.position.set((pad.minX + pad.maxX) * 0.5, -0.02, (pad.minZ + pad.maxZ) * 0.5);
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }

    // Road segments with subtle Y stratification to completely eliminate z-fighting
    for (const r of map.roads) {
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const len = Math.hypot(dx, dz);
      const isHoriz = Math.abs(dz) < 0.01;
      const isVert = Math.abs(dx) < 0.01;

      // Extend endpoints by width/2 so L-corners & T-junctions connect seamlessly
      const extLen = len + r.width;
      const geo = new THREE.PlaneGeometry(r.width, extLen);
      geo.rotateX(-Math.PI / 2);

      const yOffset = isHoriz ? 0.0 : isVert ? 0.008 : 0.014;
      const mesh = new THREE.Mesh(geo, makeAsphaltMat(r.width / 28, extLen / 28));
      mesh.position.set((r.x1 + r.x2) * 0.5, yOffset, (r.z1 + r.z2) * 0.5);
      mesh.rotation.y = Math.atan2(dx, dz);
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
  }

  // ---------------------------------------------------------------------------
  // 5. PAINTED MAGENTA WEATHERED DRIFT ZONES (exact match to photo-2 & photo-3!)
  // ---------------------------------------------------------------------------
  private buildDriftZones(driftZones: DriftZoneDef[]): void {
    const baseDriftTex = createDriftPaintTexture();

    for (const dz of driftZones) {
      if (dz.kind === 'ring') {
        const ringGeo = createRadialUVRingGeometry(dz.innerR, dz.outerR, 96, 8);
        const tex = baseDriftTex.clone();
        tex.repeat.set(1, 1);
        tex.needsUpdate = true;
        const mat = createToonMaterial(0xffffff, {
          map: tex,
          transparent: true,
          alphaTest: 0.08,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(ringGeo, mat);
        mesh.position.set(dz.cx, 0.032, dz.cz);
        mesh.receiveShadow = true;
        mesh.renderOrder = 1;
        this.root.add(mesh);
      } else {
        const dx = dz.x2 - dz.x1;
        const dzLen = dz.z2 - dz.z1;
        const len = Math.hypot(dx, dzLen);
        const geo = new THREE.PlaneGeometry(len, dz.width);
        geo.rotateX(-Math.PI / 2);

        const tex = baseDriftTex.clone();
        tex.repeat.set(Math.max(2, Math.round(len / 36)), 1);
        tex.needsUpdate = true;
        const mat = createToonMaterial(0xffffff, {
          map: tex,
          transparent: true,
          alphaTest: 0.08,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set((dz.x1 + dz.x2) * 0.5, 0.032, (dz.z1 + dz.z2) * 0.5);
        mesh.rotation.y = -Math.atan2(dzLen, dx);
        mesh.receiveShadow = true;
        mesh.renderOrder = 1;
        this.root.add(mesh);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 6. ROAD MARKINGS (Dashed Lines, Edge Lines, Crosswalks, Yield Teeth, Arrows)
  // ---------------------------------------------------------------------------
  private buildRoadMarkings(map: WorldMapData): void {
    // Batch all white road paint quads & triangles into ONE merged geometry!
    const positions: number[] = [];
    const normals: number[] = [];

    const pushQuad = (
      cx: number,
      cz: number,
      w: number,
      d: number,
      rotY: number,
      y = 0.042,
    ) => {
      const hw = w * 0.5;
      const hd = d * 0.5;
      const c = Math.cos(rotY);
      const s = Math.sin(rotY);
      const pts: Array<[number, number]> = [
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd],
      ];
      const tr = pts.map(([lx, lz]) => [cx + lx * c + lz * s, cz - lx * s + lz * c]);
      const idx = [0, 2, 1, 0, 3, 2];
      for (const i of idx) {
        positions.push(tr[i][0], y, tr[i][1]);
        normals.push(0, 1, 0);
      }
    };

    const pushTriangle = (
      cx: number,
      cz: number,
      baseW: number,
      heightD: number,
      rotY: number,
      y = 0.042,
    ) => {
      const hw = baseW * 0.5;
      const hh = heightD * 0.5;
      const c = Math.cos(rotY);
      const s = Math.sin(rotY);
      const pts: Array<[number, number]> = [
        [-hw, -hh],
        [hw, -hh],
        [0, hh],
      ];
      const tr = pts.map(([lx, lz]) => [cx + lx * c + lz * s, cz - lx * s + lz * c]);
      // CCW upward normal in XZ: (0, 2, 1)
      for (const i of [0, 2, 1]) {
        positions.push(tr[i][0], y, tr[i][1]);
        normals.push(0, 1, 0);
      }
    };

    // Dashed center lines & worn white shoulder lines on every road
    for (const r of map.roads) {
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const len = Math.hypot(dx, dz);
      const ux = dx / len;
      const uz = dz / len;
      const rotY = Math.atan2(dx, dz);
      const px = -uz; // perpendicular right
      const pz = ux;

      // Dashed centerline (start/end inset slightly from junctions)
      const dashLen = 6.5;
      const gapLen = 7.5;
      const step = dashLen + gapLen;
      for (let t = 14; t < len - 14; t += step) {
        const mx = r.x1 + ux * t;
        const mz = r.z1 + uz * t;
        // Skip inside roundabout interior
        if (Math.hypot(mx - HERO_ROUNDABOUT.x, mz - HERO_ROUNDABOUT.z) < HERO_ROUNDABOUT.outerR + 3) {
          continue;
        }
        pushQuad(mx, mz, 0.55, dashLen, rotY);
      }

      // Worn white shoulder edge lines (slightly broken for weathered look like photo-1!)
      const edgeOffset = r.width * 0.5 - 1.3;
      const edgeDash = 18;
      const edgeGap = 3.5;
      for (let t = 16; t < len - 16; t += edgeDash + edgeGap) {
        const mx = r.x1 + ux * t;
        const mz = r.z1 + uz * t;
        if (Math.hypot(mx - HERO_ROUNDABOUT.x, mz - HERO_ROUNDABOUT.z) < HERO_ROUNDABOUT.outerR + 5) {
          continue;
        }
        pushQuad(mx + px * edgeOffset, mz + pz * edgeOffset, 0.42, edgeDash, rotY);
        pushQuad(mx - px * edgeOffset, mz - pz * edgeOffset, 0.42, edgeDash, rotY);
      }
    }

    // Roundabout circular dashed lane ring (r = 42.5) + inner worn white double line (r = 27.7)
    const rcx = HERO_ROUNDABOUT.x;
    const rcz = HERO_ROUNDABOUT.z;
    const dashCount = 30;
    for (let i = 0; i < dashCount; i++) {
      const a = (i / dashCount) * Math.PI * 2;
      const x = rcx + Math.cos(a) * 42.5;
      const z = rcz + Math.sin(a) * 42.5;
      pushQuad(x, z, 0.55, 4.6, -a);
    }
    const innerLineSegs = 64;
    for (let i = 0; i < innerLineSegs; i++) {
      const a = (i / innerLineSegs) * Math.PI * 2;
      if (i % 7 === 0) continue; // subtle worn paint gaps matching photo-3!
      const x = rcx + Math.cos(a) * 27.6;
      const z = rcz + Math.sin(a) * 27.6;
      pushQuad(x, z, 0.36, 2.5, -a);
      const x2 = rcx + Math.cos(a) * 28.5;
      const z2 = rcz + Math.sin(a) * 28.5;
      pushQuad(x2, z2, 0.28, 2.3, -a);
    }

    // Docks Drift Donut dashed guide circle (r = 22.5)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const x = DOCKS_DRIFT_DONUT.x + Math.cos(a) * 22.5;
      const z = DOCKS_DRIFT_DONUT.z + Math.sin(a) * 22.5;
      pushQuad(x, z, 0.5, 4.0, -a);
    }

    // Crosswalks + Yield Shark-Teeth Triangles (matches photo-2 & photo-3!)
    for (const cw of map.crosswalks) {
      const stripes = Math.max(5, Math.floor(cw.width / 3.4));
      const spacing = cw.width / stripes;
      const c = Math.cos(cw.rotY);
      const s = Math.sin(cw.rotY);
      for (let i = 0; i < stripes; i++) {
        const lx = -cw.width * 0.5 + (i + 0.5) * spacing;
        const sx = cw.x + lx * c;
        const sz = cw.z - lx * s;
        pushQuad(sx, sz, spacing * 0.56, cw.depth, cw.rotY);
      }

      if (cw.hasYieldTeeth && cw.yieldOffsetZ !== undefined) {
        const teeth = 6;
        const tSpan = cw.width * 0.78;
        const tStep = tSpan / teeth;
        for (let i = 0; i < teeth; i++) {
          const lx = -tSpan * 0.5 + (i + 0.5) * tStep;
          const lz = cw.yieldOffsetZ;
          const tx = cw.x + lx * c + lz * s;
          const tz = cw.z - lx * s + lz * c;
          pushTriangle(tx, tz, 1.85, 2.5, cw.rotY);
        }
      }
    }

    const markGeo = new THREE.BufferGeometry();
    markGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    markGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    const markMat = createToonMaterial(0xeae6de, {
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const markMesh = new THREE.Mesh(markGeo, markMat);
    markMesh.receiveShadow = true;
    markMesh.renderOrder = 1;
    this.root.add(markMesh);

    // Painted Road Lane Arrows (using worn arrow canvas texture)
    const arrowTex = createRoadArrowTexture();
    const arrowMat = createToonMaterial(0xffffff, {
      map: arrowTex,
      transparent: true,
      alphaTest: 0.1,
      depthWrite: false,
    });
    const arrowGeo = new THREE.PlaneGeometry(3.8, 7.6);
    arrowGeo.rotateX(-Math.PI / 2);
    for (const ar of map.arrows) {
      const m = new THREE.Mesh(arrowGeo, arrowMat);
      m.position.set(ar.x, 0.045, ar.z);
      m.rotation.y = ar.rotY;
      m.receiveShadow = true;
      m.renderOrder = 1;
      this.root.add(m);
    }
  }

  // ---------------------------------------------------------------------------
  // 7. SIGNATURE HERO ROUNDABOUT (CHERRY BLOSSOM PLAZA at (180, -180))
  // ---------------------------------------------------------------------------
  private buildHeroRoundabout(): void {
    const cx = HERO_ROUNDABOUT.x;
    const cz = HERO_ROUNDABOUT.z;
    const group = new THREE.Group();
    group.position.set(cx, 0, cz);
    this.root.add(group);

    // Smooth circular asphalt deck (r = 25..62.5)
    const asphaltTex = createAsphaltTexture().clone();
    asphaltTex.repeat.set(5, 5);
    asphaltTex.needsUpdate = true;
    const roadRingGeo = new THREE.RingGeometry(24.8, 62.6, 72);
    roadRingGeo.rotateX(-Math.PI / 2);
    const roadRing = new THREE.Mesh(roadRingGeo, createToonMaterial(0xffffff, { map: asphaltTex }));
    roadRing.position.y = 0.018;
    roadRing.receiveShadow = true;
    group.add(roadRing);

    // Outer tiled stone sidewalk collar in 4 curved quarter-arcs (leaving clean openings for N/S/E/W roads!)
    const swTex = createSidewalkTexture().clone();
    swTex.repeat.set(6, 6);
    swTex.needsUpdate = true;
    const swMat = createToonMaterial(0xffffff, { map: swTex });
    const halfGapRad = Math.asin(14.5 / 62) + 0.03;
    for (let q = 0; q < 4; q++) {
      const startA = q * (Math.PI * 0.5) + halfGapRad;
      const endA = (q + 1) * (Math.PI * 0.5) - halfGapRad;
      const arcShape = new THREE.Shape();
      arcShape.absarc(0, 0, 74, startA, endA, false);
      arcShape.absarc(0, 0, 62, endA, startA, true);
      arcShape.closePath();

      const extrudeGeo = new THREE.ExtrudeGeometry(arcShape, {
        depth: 0.3,
        bevelEnabled: false,
        curveSegments: 22,
      });
      extrudeGeo.rotateX(Math.PI / 2);
      // World-space UVs for uniform stone tile sizing
      const uvAttr = extrudeGeo.attributes.uv;
      const posAttr = extrudeGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        uvAttr.setXY(i, posAttr.getX(i) / 20, posAttr.getZ(i) / 20);
      }
      const swMesh = new THREE.Mesh(extrudeGeo, swMat);
      swMesh.position.y = 0.3;
      swMesh.receiveShadow = true;
      swMesh.castShadow = true;
      group.add(swMesh);
      this.pushInkEdges(extrudeGeo, new THREE.Matrix4().makeTranslation(cx, 0.3, cz), 30);
    }

    // 3D Red-and-White Alternating Apex Curb (48 beveled segments around r = 24.1..26.0!)
    const curbSegs = 48;
    const redCurbMat = createToonMaterial(0xd83539);
    const whiteCurbMat = createToonMaterial(0xf3efe8);
    const arcStep = (Math.PI * 2) / curbSegs;
    const segLen = 2 * 25.05 * Math.sin(arcStep * 0.5) + 0.14;
    const curbBlockGeo = new THREE.BoxGeometry(1.9, 0.42, segLen);
    const redInst = new THREE.InstancedMesh(curbBlockGeo, redCurbMat, curbSegs / 2);
    const whiteInst = new THREE.InstancedMesh(curbBlockGeo, whiteCurbMat, curbSegs / 2);
    redInst.castShadow = true;
    redInst.receiveShadow = true;
    whiteInst.castShadow = true;
    whiteInst.receiveShadow = true;

    let rIdx = 0;
    let wIdx = 0;
    const worldMat = new THREE.Matrix4();
    for (let i = 0; i < curbSegs; i++) {
      const a = (i + 0.5) * arcStep;
      const bx = Math.cos(a) * 25.05;
      const bz = Math.sin(a) * 25.05;
      this.dummyObj.position.set(bx, 0.21, bz);
      this.dummyObj.rotation.set(0, -a, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();

      if (i % 2 === 0) {
        redInst.setMatrixAt(rIdx++, this.dummyObj.matrix);
      } else {
        whiteInst.setMatrixAt(wIdx++, this.dummyObj.matrix);
      }
      worldMat.copy(this.dummyObj.matrix);
      worldMat.elements[12] += cx;
      worldMat.elements[14] += cz;
      this.pushInkEdges(curbBlockGeo, worldMat, 35);
    }
    group.add(redInst, whiteInst);

    // Vibrant Teal Tiled Fountain Border Ring (r = 18.2..24.15, matching photo-2 & photo-3!)
    const tealGeo = createRadialUVRingGeometry(18.2, 24.2, 72, 10);
    const tealMat = createToonMaterial(0xffffff, { map: createTealTileTexture() });
    const tealRing = new THREE.Mesh(tealGeo, tealMat);
    tealRing.position.y = 0.22;
    tealRing.receiveShadow = true;
    group.add(tealRing);

    // Raised pale stone rim separating grass island from teal fountain border (r = 17.1..18.3)
    const rimShape = new THREE.Shape();
    rimShape.absarc(0, 0, 18.3, 0, Math.PI * 2, false);
    const rimHole = new THREE.Path();
    rimHole.absarc(0, 0, 17.0, 0, Math.PI * 2, true);
    rimShape.holes.push(rimHole);
    const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
      depth: 0.36,
      bevelEnabled: false,
      curveSegments: 56,
    });
    rimGeo.rotateX(Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimGeo, createToonMaterial(0xdcd6cb));
    rimMesh.position.y = 0.36;
    rimMesh.castShadow = true;
    rimMesh.receiveShadow = true;
    group.add(rimMesh);
    this.pushInkEdges(rimGeo, new THREE.Matrix4().makeTranslation(cx, 0.36, cz), 30);

    // Center lush chartreuse grass island (r = 17.1)
    const islandGrassTex = createGrassTexture().clone();
    islandGrassTex.repeat.set(2.2, 2.2);
    islandGrassTex.needsUpdate = true;
    const islandGeo = new THREE.CylinderGeometry(17.1, 17.1, 0.32, 48);
    const islandMesh = new THREE.Mesh(islandGeo, createToonMaterial(0xffffff, { map: islandGrassTex }));
    islandMesh.position.y = 0.16;
    islandMesh.receiveShadow = true;
    group.add(islandMesh);

    // Charming stylized stone plaza lantern/fountain centerpiece
    const baseGeo = new THREE.CylinderGeometry(3.2, 3.8, 0.8, 12);
    const baseMesh = new THREE.Mesh(baseGeo, createToonMaterial(0xd7d1c6));
    baseMesh.position.y = 0.72;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);
    this.pushInkEdges(baseGeo, new THREE.Matrix4().makeTranslation(cx, 0.72, cz), 25);

    const waterDiskGeo = new THREE.CylinderGeometry(2.6, 2.6, 0.2, 16);
    const waterDisk = new THREE.Mesh(waterDiskGeo, createToonMaterial(0x3ab8cf));
    waterDisk.position.y = 1.1;
    group.add(waterDisk);
  }

  // ---------------------------------------------------------------------------
  // 8. DOCKS DRIFT DONUT CENTER ISLAND DECOR
  // ---------------------------------------------------------------------------
  private buildDocksDonutCenter(): void {
    const cx = DOCKS_DRIFT_DONUT.x;
    const cz = DOCKS_DRIFT_DONUT.z;

    const curbMat = createToonMaterial(0xffffff, { map: createHazardStripeTexture() });
    const islandPadGeo = new THREE.BoxGeometry(26, 0.45, 26);
    const islandPad = new THREE.Mesh(islandPadGeo, curbMat);
    islandPad.position.set(cx, 0.22, cz);
    islandPad.receiveShadow = true;
    islandPad.castShadow = true;
    this.root.add(islandPad);
    this.pushInkEdges(islandPadGeo, new THREE.Matrix4().makeTranslation(cx, 0.22, cz));

    // Tall industrial floodlight tower rising from the Drift Donut center!
    const mastGeo = new THREE.CylinderGeometry(0.45, 0.85, 19, 8);
    const mast = new THREE.Mesh(mastGeo, createToonMaterial(0x3c4352));
    mast.position.set(cx, 9.5, cz);
    mast.castShadow = true;
    this.root.add(mast);
    this.pushInkEdges(mastGeo, new THREE.Matrix4().makeTranslation(cx, 9.5, cz), 30);

    const headGeo = new THREE.BoxGeometry(5.6, 1.4, 1.4);
    const head = new THREE.Mesh(
      headGeo,
      createToonMaterial(0xfff1c2, { emissive: 0xffdf8e, emissiveIntensity: 0.45 }),
    );
    head.position.set(cx, 19.2, cz);
    this.root.add(head);
    this.pushInkEdges(headGeo, new THREE.Matrix4().makeTranslation(cx, 19.2, cz));
  }

  // ---------------------------------------------------------------------------
  // 9. TILED STONE SIDEWALKS
  // ---------------------------------------------------------------------------
  private buildSidewalks(map: WorldMapData): void {
    const baseSwTex = createSidewalkTexture();
    const grassTex = createGrassTexture().clone();
    grassTex.repeat.set(4, 4);
    grassTex.needsUpdate = true;
    const innerGrassMat = createToonMaterial(0xffffff, { map: grassTex });

    for (const sw of map.sidewalks) {
      const w = sw.maxX - sw.minX;
      const d = sw.maxZ - sw.minZ;
      const cx = (sw.minX + sw.maxX) * 0.5;
      const cz = (sw.minZ + sw.maxZ) * 0.5;

      const tex = baseSwTex.clone();
      tex.repeat.set(Math.max(1, w / 22), Math.max(1, d / 22));
      tex.needsUpdate = true;
      const mat = createToonMaterial(0xffffff, { map: tex });

      const geo = new THREE.BoxGeometry(w, 0.28, d);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, 0.14, cz);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      this.root.add(mesh);
      this.pushInkEdges(geo, new THREE.Matrix4().makeTranslation(cx, 0.14, cz));

      // Cozy green yard strip inside city blocks (visible between buildings like photo-1!)
      if (sw.hasGrassInner && w > 24 && d > 24) {
        const iw = w - 13;
        const id = d - 13;
        const gGeo = new THREE.PlaneGeometry(iw, id);
        gGeo.rotateX(-Math.PI / 2);
        const gMesh = new THREE.Mesh(gGeo, innerGrassMat);
        gMesh.position.set(cx, 0.295, cz);
        gMesh.receiveShadow = true;
        this.root.add(gMesh);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 10. STYLIZED BUILDINGS (Inset Windows, Awnings, Pitched/Parapet Roofs, AC Boxes)
  // ---------------------------------------------------------------------------
  private buildBuildings(buildings: BuildingDef[]): void {
    const facadeMatCache = new Map<string, THREE.MeshToonMaterial>();
    const roofMatCache = new Map<string, THREE.MeshToonMaterial>();
    const awningMatCache = new Map<string, THREE.MeshToonMaterial>();

    const getFacadeMat = (b: BuildingDef): THREE.MeshToonMaterial => {
      const style = b.kind === 'beach_hut' ? 'shop' : b.kind;
      const key = `${b.wallColor}_${style}_${b.floors}`;
      let mat = facadeMatCache.get(key);
      if (!mat) {
        const tex = createWindowFacadeTexture(b.wallColor, style, b.floors);
        const glowMap = createNightWindowGlowMap(style, b.floors);
        mat = createToonMaterial(0xffffff, {
          map: tex,
          emissive: 0xffe4a8,
          emissiveMap: glowMap,
          emissiveIntensity: 0,
        });
        facadeMatCache.set(key, mat);
        this.nightFacadeMats.push(mat);
      }
      return mat;
    };

    const getRoofMat = (hex: string): THREE.MeshToonMaterial => {
      let mat = roofMatCache.get(hex);
      if (!mat) {
        mat = createToonMaterial(hex);
        roofMatCache.set(hex, mat);
      }
      return mat;
    };

    const getAwningMat = (hex: string): THREE.MeshToonMaterial => {
      let mat = awningMatCache.get(hex);
      if (!mat) {
        mat = createToonMaterial(0xffffff, { map: createAwningTexture(hex) });
        awningMatCache.set(hex, mat);
      }
      return mat;
    };

    const acBodyMat = createToonMaterial(0xd2cfc7);
    const acFanMat = createToonMaterial(0x282d38);
    const parapetCapMat = createToonMaterial(0xded8cc);

    for (const b of buildings) {
      const baseY = b.district === 'coastal' || b.district === 'docks' ? 0 : 0.28;
      const facadeMat = getFacadeMat(b);
      const roofMat = getRoofMat(b.roofColor);

      // Main building mass (BoxGeometry with facade texture on 4 walls, roof material on top)
      const bodyGeo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const materials = [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat];
      const bodyMesh = new THREE.Mesh(bodyGeo, materials);
      const bodyCenterY = baseY + b.h * 0.5;
      bodyMesh.position.set(b.x, bodyCenterY, b.z);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      this.root.add(bodyMesh);
      this.pushInkEdges(bodyGeo, new THREE.Matrix4().makeTranslation(b.x, bodyCenterY, b.z));

      const topY = baseY + b.h;

      // Pitched Roof OR Parapet Flat Roof
      if (b.pitchedRoof) {
        const roofH = Math.min(5.2, Math.max(2.6, Math.min(b.w, b.d) * 0.22));
        // Extruded hipped/prism roof matching building footprint cleanly
        const ridgeLen = Math.max(0.5, Math.abs(b.w - b.d));
        const roofAlongX = b.w >= b.d;
        const span = (roofAlongX ? b.d : b.w) + 1.0;
        const length = (roofAlongX ? b.w : b.d) + 1.0;

        const tri = new THREE.Shape();
        tri.moveTo(-span * 0.5, 0);
        tri.lineTo(span * 0.5, 0);
        tri.lineTo(0, roofH);
        tri.closePath();

        const roofGeo = new THREE.ExtrudeGeometry(tri, {
          depth: length,
          bevelEnabled: false,
        });
        roofGeo.translate(0, 0, -length * 0.5);
        if (roofAlongX) {
          roofGeo.rotateY(Math.PI * 0.5);
        }
        const roofMesh = new THREE.Mesh(roofGeo, roofMat);
        roofMesh.position.set(b.x, topY, b.z);
        roofMesh.castShadow = true;
        roofMesh.receiveShadow = true;
        this.root.add(roofMesh);
        this.pushInkEdges(roofGeo, new THREE.Matrix4().makeTranslation(b.x, topY, b.z), 20);
        void ridgeLen;
      } else {
        // Parapet roof rim walls (iconic flat roof look from photo-1 bottom-left!)
        const rimH = 0.85;
        const rimT = 0.7;
        const rims: Array<[number, number, number, number]> = [
          [b.x, b.z - b.d * 0.5 + rimT * 0.5, b.w, rimT],
          [b.x, b.z + b.d * 0.5 - rimT * 0.5, b.w, rimT],
          [b.x - b.w * 0.5 + rimT * 0.5, b.z, rimT, b.d - rimT * 2],
          [b.x + b.w * 0.5 - rimT * 0.5, b.z, rimT, b.d - rimT * 2],
        ];
        for (const [rx, rz, rw, rd] of rims) {
          const rGeo = new THREE.BoxGeometry(rw, rimH, rd);
          const rMesh = new THREE.Mesh(rGeo, parapetCapMat);
          rMesh.position.set(rx, topY + rimH * 0.5, rz);
          rMesh.castShadow = true;
          rMesh.receiveShadow = true;
          this.root.add(rMesh);
          this.pushInkEdges(rGeo, new THREE.Matrix4().makeTranslation(rx, topY + rimH * 0.5, rz));
        }

        // Rooftop AC Unit (box + twin dark circular fans, exact match to photo-1!)
        if (b.hasACUnit && b.w > 12 && b.d > 12) {
          const acX = b.x - b.w * 0.2;
          const acZ = b.z - b.d * 0.15;
          const acW = 4.2;
          const acH = 1.65;
          const acD = 2.4;
          const acGeo = new THREE.BoxGeometry(acW, acH, acD);
          const acMesh = new THREE.Mesh(acGeo, acBodyMat);
          acMesh.position.set(acX, topY + acH * 0.5, acZ);
          acMesh.castShadow = true;
          acMesh.receiveShadow = true;
          this.root.add(acMesh);
          this.pushInkEdges(acGeo, new THREE.Matrix4().makeTranslation(acX, topY + acH * 0.5, acZ));

          // Twin dark circular fan vents on top
          const fanGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.18, 12);
          for (const fx of [-1.0, 1.0]) {
            const fan = new THREE.Mesh(fanGeo, acFanMat);
            fan.position.set(acX + fx, topY + acH + 0.08, acZ);
            this.root.add(fan);
          }

          // Little rooftop vent cylinder beside AC
          const ventGeo = new THREE.CylinderGeometry(0.45, 0.5, 1.3, 8);
          const vent = new THREE.Mesh(ventGeo, acBodyMat);
          vent.position.set(acX + 3.2, topY + 0.65, acZ + 0.3);
          vent.castShadow = true;
          this.root.add(vent);
        }
      }

      // Striped Storefront Awning (crimson/white or teal/white, matching photo-1!)
      if (b.awningSide && b.awningColor) {
        const awningMat = getAwningMat(b.awningColor);
        const proj = 2.5;
        const drop = 1.15;
        const awningY = baseY + Math.min(4.2, b.h * 0.58);
        const alongX = b.awningSide === 'north' || b.awningSide === 'south';
        const spanLen = (alongX ? b.w : b.d) * 0.78;

        // Sloped wedge awning shape
        const wedge = new THREE.Shape();
        wedge.moveTo(0, 0);
        wedge.lineTo(proj, -drop);
        wedge.lineTo(0, -drop);
        wedge.closePath();

        const awningGeo = new THREE.ExtrudeGeometry(wedge, {
          depth: spanLen,
          bevelEnabled: false,
        });
        awningGeo.translate(0, 0, -spanLen * 0.5);

        // Fix UVs on sloped awning top so stripes run cleanly perpendicular to storefront!
        const pos = awningGeo.attributes.position;
        const uv = awningGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          uv.setXY(i, (pos.getZ(i) + spanLen * 0.5) / 5.5, pos.getX(i) / proj);
        }

        const awningMesh = new THREE.Mesh(awningGeo, awningMat);
        let ax = b.x;
        let az = b.z;
        let rotY = 0;
        if (b.awningSide === 'east') {
          ax = b.x + b.w * 0.5;
          rotY = 0;
        } else if (b.awningSide === 'west') {
          ax = b.x - b.w * 0.5;
          rotY = Math.PI;
        } else if (b.awningSide === 'south') {
          az = b.z + b.d * 0.5;
          rotY = -Math.PI * 0.5;
        } else {
          az = b.z - b.d * 0.5;
          rotY = Math.PI * 0.5;
        }
        awningMesh.position.set(ax, awningY, az);
        awningMesh.rotation.y = rotY;
        awningMesh.castShadow = true;
        awningMesh.receiveShadow = true;
        this.root.add(awningMesh);

        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(ax, awningY, az),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
          new THREE.Vector3(1, 1, 1),
        );
        this.pushInkEdges(awningGeo, m, 24);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 11. SHIPPING CONTAINERS (Industrial Docks)
  // ---------------------------------------------------------------------------
  private buildContainers(map: WorldMapData): void {
    const matCache = new Map<string, THREE.MeshToonMaterial>();
    for (const c of map.containers) {
      const key = `${c.color}_${c.code}`;
      let mat = matCache.get(key);
      if (!mat) {
        mat = createToonMaterial(0xffffff, { map: createContainerTexture(c.color, c.code) });
        matCache.set(key, mat);
      }
      const geo = new THREE.BoxGeometry(c.w, c.h, c.d);
      const mesh = new THREE.Mesh(geo, mat);
      const cy = c.yBase + c.h * 0.5;
      mesh.position.set(c.x, cy, c.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.pushInkEdges(geo, new THREE.Matrix4().makeTranslation(c.x, cy, c.z));
    }
  }

  // ---------------------------------------------------------------------------
  // 12. TOWERING STYLIZED DOCK GANTRY CRANES
  // ---------------------------------------------------------------------------
  private buildCranes(cranes: CraneDef[]): void {
    const darkSteelMat = createToonMaterial(0x2c3340);
    const cabGlassMat = createToonMaterial(0x5288a8);

    for (const cr of cranes) {
      const g = new THREE.Group();
      g.position.set(cr.x, 0, cr.z);
      g.rotation.y = cr.rotY;
      this.root.add(g);

      const paintMat = createToonMaterial(cr.color);

      // 4 sturdy A-frame portal legs
      const legGeo = new THREE.BoxGeometry(1.4, 24, 1.4);
      const legOffsets: Array<[number, number]> = [
        [-4.5, -4.5],
        [4.5, -4.5],
        [-4.5, 4.5],
        [4.5, 4.5],
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(legGeo, paintMat);
        leg.position.set(lx, 12, lz);
        leg.castShadow = true;
        leg.receiveShadow = true;
        addInkEdges(leg, 25);
        g.add(leg);
      }

      // Cross-tie beams
      const tieGeo = new THREE.BoxGeometry(10.5, 1.5, 10.5);
      const midTie = new THREE.Mesh(tieGeo, paintMat);
      midTie.position.set(0, 14, 0);
      addInkEdges(midTie, 25);
      g.add(midTie);

      const topTie = new THREE.Mesh(tieGeo, paintMat);
      topTie.position.set(0, 23.5, 0);
      addInkEdges(topTie, 25);
      g.add(topTie);

      // Long overhanging horizontal gantry boom (+Z points out over harbor water!)
      const boomGeo = new THREE.BoxGeometry(4.2, 2.8, 42);
      const boom = new THREE.Mesh(boomGeo, paintMat);
      boom.position.set(0, 25.5, 9);
      boom.castShadow = true;
      addInkEdges(boom, 25);
      g.add(boom);

      // Operator cabin slung beneath boom
      const cabGeo = new THREE.BoxGeometry(4.8, 3.4, 4.8);
      const cab = new THREE.Mesh(cabGeo, cabGlassMat);
      cab.position.set(0, 20.5, 6);
      cab.castShadow = true;
      addInkEdges(cab, 25);
      g.add(cab);

      // Hanging steel cable & container spreader hook over the harbor
      const cableGeo = new THREE.CylinderGeometry(0.18, 0.18, 12, 6);
      const cable = new THREE.Mesh(cableGeo, darkSteelMat);
      cable.position.set(0, 18, 22);
      g.add(cable);

      const hookGeo = new THREE.BoxGeometry(4.4, 1.2, 8.5);
      const hook = new THREE.Mesh(hookGeo, darkSteelMat);
      hook.position.set(0, 12, 22);
      addInkEdges(hook, 25);
      g.add(hook);
    }
  }

  // ---------------------------------------------------------------------------
  // 13. STYLIZED CLUMPY TREES (Sakura, Vibrant Green, Coastal Palms) — INSTANCED!
  // ---------------------------------------------------------------------------
  private buildTrees(map: WorldMapData): void {
    const greenTrees = map.trees.filter((t) => t.kind === 'green');
    const sakuraTrees = map.trees.filter((t) => t.kind === 'sakura');
    const palmTrees = map.trees.filter((t) => t.kind === 'palm');

    // Shared clump offsets creating that chunky stylized anime canopy silhouette from photo-1..2!
    const clumpSpec: Array<{ x: number; y: number; z: number; r: number }> = [
      { x: 0, y: 5.7, z: 0, r: 2.35 },
      { x: 1.55, y: 4.8, z: 0.75, r: 1.75 },
      { x: -1.5, y: 4.9, z: 0.9, r: 1.8 },
      { x: 0.45, y: 4.75, z: -1.65, r: 1.75 },
      { x: -1.15, y: 5.1, z: -1.1, r: 1.6 },
      { x: 1.2, y: 5.3, z: -0.9, r: 1.5 },
    ];

    const trunkGeo = new THREE.CylinderGeometry(0.36, 0.62, 4.4, 7);
    const trunkMat = createToonMaterial(0x5f4232);
    const planterGeo = new THREE.BoxGeometry(3.4, 0.2, 3.4);
    const planterMat = createToonMaterial(0x523b2c);
    const clumpGeo = new THREE.IcosahedronGeometry(1, 2);

    const outlineMat = getOutlineMaterial(INK_COLOR);

    const buildClumpyGroup = (
      list: typeof greenTrees,
      canopyHex: number,
      emissiveHex: number,
    ) => {
      if (list.length === 0) return;

      const canopyMat = createToonMaterial(canopyHex, {
        emissive: emissiveHex,
        emissiveIntensity: 0.08,
      });

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
      const trunkOut = new THREE.InstancedMesh(trunkGeo, outlineMat, list.length);
      trunkInst.castShadow = true;
      trunkInst.receiveShadow = true;

      const planterList = list.filter((t) => t.inPlanter);
      const planterInst =
        planterList.length > 0
          ? new THREE.InstancedMesh(planterGeo, planterMat, planterList.length)
          : null;
      if (planterInst) planterInst.receiveShadow = true;

      const totalClumps = list.length * clumpSpec.length;
      const canopyInst = new THREE.InstancedMesh(canopyGeoOrDefault(clumpGeo), canopyMat, totalClumps);
      const canopyOut = new THREE.InstancedMesh(canopyGeoOrDefault(clumpGeo), outlineMat, totalClumps);
      canopyInst.castShadow = true;
      canopyInst.receiveShadow = true;

      let cIdx = 0;
      let pIdx = 0;

      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const s = t.scale;
        const yaw = (t.seed * 1.618) % (Math.PI * 2);
        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);

        // Trunk
        this.dummyObj.position.set(t.x, 2.2 * s, t.z);
        this.dummyObj.rotation.set(0, yaw, 0);
        this.dummyObj.scale.set(s, s, s);
        this.dummyObj.updateMatrix();
        trunkInst.setMatrixAt(i, this.dummyObj.matrix);

        this.dummyObj.scale.set(s * 1.15, s * 1.02, s * 1.15);
        this.dummyObj.updateMatrix();
        trunkOut.setMatrixAt(i, this.dummyObj.matrix);

        // Optional sidewalk mulch square planter (photo-1 & photo-2!)
        if (t.inPlanter && planterInst) {
          this.dummyObj.position.set(t.x, 0.25, t.z);
          this.dummyObj.rotation.set(0, 0, 0);
          this.dummyObj.scale.set(1, 1, 1);
          this.dummyObj.updateMatrix();
          planterInst.setMatrixAt(pIdx++, this.dummyObj.matrix);
        }

        // Canopy clumps + inverted-hull ink outlines
        for (const cl of clumpSpec) {
          const rx = cl.x * cy - cl.z * sy;
          const rz = cl.x * sy + cl.z * cy;
          const cr = cl.r * s;
          this.dummyObj.position.set(t.x + rx * s, cl.y * s, t.z + rz * s);
          this.dummyObj.rotation.set(0, yaw, 0);
          this.dummyObj.scale.set(cr, cr * 0.88, cr);
          this.dummyObj.updateMatrix();
          canopyInst.setMatrixAt(cIdx, this.dummyObj.matrix);

          this.dummyObj.scale.set(cr * 1.08, cr * 0.88 * 1.08, cr * 1.08);
          this.dummyObj.updateMatrix();
          canopyOut.setMatrixAt(cIdx, this.dummyObj.matrix);
          cIdx++;
        }
      }

      this.root.add(trunkInst, trunkOut, canopyInst, canopyOut);
      if (planterInst) this.root.add(planterInst);
    };

    // Vibrant sunlit chartreuse-green trees (photo-1 & photo-2!)
    buildClumpyGroup(greenTrees, 0x99cc38, 0x3b5910);
    // Signature dreamy peach-pink Cherry Blossom trees (photo-2!)
    buildClumpyGroup(sakuraTrees, 0xffb3c4, 0x702d45);

    // Coastal Stylized Palm Trees (curved segmented trunks + radiating arched fronds!)
    if (palmTrees.length > 0) {
      const segsPerTrunk = 4;
      const frondsPerPalm = 6;
      const palmTrunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.5, 7);
      const palmTrunkMat = createToonMaterial(0x9c7248);
      const frondGeo = new THREE.ConeGeometry(0.95, 4.6, 5);
      frondGeo.scale(1.0, 1.0, 0.28);
      frondGeo.rotateX(Math.PI * 0.5);
      frondGeo.translate(0, 0, 2.2);
      const frondMat = createToonMaterial(0x5eb846);

      const pTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmTrees.length * segsPerTrunk);
      const pTrunkOut = new THREE.InstancedMesh(palmTrunkGeo, outlineMat, palmTrees.length * segsPerTrunk);
      pTrunkInst.castShadow = true;

      const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmTrees.length * frondsPerPalm);
      const frondOut = new THREE.InstancedMesh(frondGeo, outlineMat, palmTrees.length * frondsPerPalm);
      frondInst.castShadow = true;

      let ti = 0;
      let fi = 0;
      for (const p of palmTrees) {
        const s = p.scale;
        const leanDir = (p.seed * 2.31) % (Math.PI * 2);
        const leanCos = Math.cos(leanDir);
        const leanSin = Math.sin(leanDir);
        let cx = p.x;
        let cy = 0;
        let cz = p.z;

        for (let k = 0; k < segsPerTrunk; k++) {
          const tilt = (k + 0.5) * 0.085;
          const segH = 2.3 * s;
          const nx = cx + leanCos * Math.sin(tilt) * segH;
          const ny = cy + Math.cos(tilt) * segH;
          const nz = cz + leanSin * Math.sin(tilt) * segH;

          this.dummyObj.position.set((cx + nx) * 0.5, (cy + ny) * 0.5, (cz + nz) * 0.5);
          this.dummyObj.rotation.set(leanSin * tilt, 0, -leanCos * tilt);
          const taper = 1 - k * 0.14;
          this.dummyObj.scale.set(s * taper, s, s * taper);
          this.dummyObj.updateMatrix();
          pTrunkInst.setMatrixAt(ti, this.dummyObj.matrix);

          this.dummyObj.scale.set(s * taper * 1.15, s, s * taper * 1.15);
          this.dummyObj.updateMatrix();
          pTrunkOut.setMatrixAt(ti, this.dummyObj.matrix);
          ti++;

          cx = nx;
          cy = ny;
          cz = nz;
        }

        // Radiating arched fronds at top of curved trunk
        for (let f = 0; f < frondsPerPalm; f++) {
          const fa = (f / frondsPerPalm) * Math.PI * 2 + leanDir;
          this.dummyObj.position.set(cx, cy, cz);
          this.dummyObj.rotation.set(0.32, fa, 0);
          this.dummyObj.scale.set(s, s, s);
          this.dummyObj.updateMatrix();
          frondInst.setMatrixAt(fi, this.dummyObj.matrix);

          this.dummyObj.scale.set(s * 1.09, s * 1.09, s * 1.06);
          this.dummyObj.updateMatrix();
          frondOut.setMatrixAt(fi, this.dummyObj.matrix);
          fi++;
        }
      }
      this.root.add(pTrunkInst, pTrunkOut, frondInst, frondOut);
    }
  }

  // ---------------------------------------------------------------------------
  // 14. STREETLAMPS WITH RED HANGING BANNERS (photo-1..3!) — INSTANCED!
  // ---------------------------------------------------------------------------
  private buildStreetLamps(map: WorldMapData): void {
    const lamps = map.streetLamps;
    if (lamps.length === 0) return;

    const poleMat = createToonMaterial(0x2d323e);
    const bulbMat = createToonMaterial(0xfff4cf, { emissive: 0xffe08a, emissiveIntensity: 0.35 });
    this.lampBulbMat = bulbMat;
    const redBannerMat = createToonMaterial(0xd1343a, { side: THREE.DoubleSide });
    const cyanBannerMat = createToonMaterial(0x20a8b8, { side: THREE.DoubleSide });

    const poleGeo = new THREE.CylinderGeometry(0.16, 0.24, 7.6, 6);
    const armGeo = new THREE.BoxGeometry(0.22, 0.22, 2.2);
    const headGeo = new THREE.BoxGeometry(0.75, 0.36, 1.1);
    const bannerGeo = new THREE.BoxGeometry(0.12, 2.1, 1.15);

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lamps.length);
    const armInst = new THREE.InstancedMesh(armGeo, poleMat, lamps.length);
    const headInst = new THREE.InstancedMesh(headGeo, bulbMat, lamps.length);
    poleInst.castShadow = true;

    // Instanced warm additive ground light-pools beneath every streetlamp (active at Sunset/Night!)
    const poolGeo = new THREE.PlaneGeometry(14, 14);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({
      map: createSoftGlowDiscTexture(),
      color: 0xffd98c,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.lampPoolMat = poolMat;
    const poolInst = new THREE.InstancedMesh(poolGeo, poolMat, lamps.length);
    poolInst.visible = false;
    poolInst.renderOrder = 2;
    this.lampPoolInst = poolInst;

    const redBanners = lamps.filter((l) => l.hasBanner && l.bannerColor !== '#20a8b8');
    const cyanBanners = lamps.filter((l) => l.hasBanner && l.bannerColor === '#20a8b8');
    const redInst =
      redBanners.length > 0 ? new THREE.InstancedMesh(bannerGeo, redBannerMat, redBanners.length) : null;
    const cyanInst =
      cyanBanners.length > 0 ? new THREE.InstancedMesh(bannerGeo, cyanBannerMat, cyanBanners.length) : null;

    let ri = 0;
    let ci = 0;
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      const sinR = Math.sin(l.rotY);
      const cosR = Math.cos(l.rotY);

      // Vertical post
      this.dummyObj.position.set(l.x, 3.8, l.z);
      this.dummyObj.rotation.set(0, l.rotY, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      poleInst.setMatrixAt(i, this.dummyObj.matrix);

      // Extending lantern arm toward street (+Z in lamp local space)
      this.dummyObj.position.set(l.x + sinR * 1.0, 7.55, l.z + cosR * 1.0);
      this.dummyObj.rotation.set(0, l.rotY, 0);
      this.dummyObj.updateMatrix();
      armInst.setMatrixAt(i, this.dummyObj.matrix);

      // Lantern head
      this.dummyObj.position.set(l.x + sinR * 2.0, 7.45, l.z + cosR * 2.0);
      this.dummyObj.updateMatrix();
      headInst.setMatrixAt(i, this.dummyObj.matrix);

      // Warm ground light pool under lantern head
      this.dummyObj.position.set(l.x + sinR * 2.4, 0.08, l.z + cosR * 2.4);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      poolInst.setMatrixAt(i, this.dummyObj.matrix);

      // Hanging banner (matching photo-1..3 red vertical banners!)
      if (l.hasBanner) {
        this.dummyObj.position.set(l.x + sinR * 0.72, 5.1, l.z + cosR * 0.72);
        this.dummyObj.rotation.set(0, l.rotY, 0);
        this.dummyObj.updateMatrix();
        if (l.bannerColor === '#20a8b8' && cyanInst) {
          cyanInst.setMatrixAt(ci++, this.dummyObj.matrix);
        } else if (redInst) {
          redInst.setMatrixAt(ri++, this.dummyObj.matrix);
        }
      }
    }

    this.root.add(poleInst, armInst, headInst, poolInst);
    if (redInst) this.root.add(redInst);
    if (cyanInst) this.root.add(cyanInst);
  }

  // ---------------------------------------------------------------------------
  // 15. BEACH UMBRELLAS & COASTAL EYE-CANDY
  // ---------------------------------------------------------------------------
  private buildCoastalProps(): void {
    const umbrellaSpots: Array<[number, number, number]> = [
      [-232, 304, 0xff5e7e],
      [-198, 303, 0x2ec4b6],
      [-156, 304, 0xffca3a],
      [-124, 305, 0x4cc9f0],
      [-88, 303, 0xff6b6b],
      [-52, 305, 0x2ec4b6],
      [-316, 78, 0xffca3a],
      [-317, 140, 0xff5e7e],
      [-315, 200, 0x4cc9f0],
      [-316, 260, 0xff6b6b],
    ];

    const poleGeo = new THREE.CylinderGeometry(0.1, 0.1, 3.4, 6);
    const poleMat = createToonMaterial(0xeae6dc);
    const canopyGeo = new THREE.ConeGeometry(2.7, 1.1, 8);

    for (const [ux, uz, col] of umbrellaSpots) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(ux, 1.4, uz);
      pole.castShadow = true;
      this.root.add(pole);

      const canopy = new THREE.Mesh(canopyGeo, createToonMaterial(col));
      canopy.position.set(ux, 3.1, uz);
      canopy.castShadow = true;
      const out = new THREE.Mesh(canopyGeo, getOutlineMaterial());
      out.scale.setScalar(1.06);
      canopy.add(out);
      this.root.add(canopy);
    }
  }

  // ---------------------------------------------------------------------------
  // 16. AMBIENT DRIFTING CHERRY BLOSSOM PETALS (Sakura Plaza!)
  // ---------------------------------------------------------------------------
  private buildSakuraPetals(): void {
    const count = 160;
    const petalGeo = new THREE.PlaneGeometry(0.46, 0.32);
    const petalMat = new THREE.MeshBasicMaterial({
      color: 0xffb8cf,
      side: THREE.DoubleSide,
    });
    const inst = new THREE.InstancedMesh(petalGeo, petalMat, count);
    inst.frustumCulled = false;

    const cx = HERO_ROUNDABOUT.x;
    const cz = HERO_ROUNDABOUT.z;
    for (let i = 0; i < count; i++) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const r = 6 + ((i * 37.3) % 108);
      this.petals.push({
        x: cx + Math.cos(a) * r,
        y: 0.4 + ((i * 1.73) % 14),
        z: cz + Math.sin(a) * r,
        speedY: 0.55 + (i % 5) * 0.16,
        driftX: 1.4 + (i % 4) * 0.45,
        driftZ: 0.7 + (i % 3) * 0.35,
        phase: i * 0.7,
        rotSpeed: 1.4 + (i % 5) * 0.5,
        scale: 0.75 + (i % 4) * 0.22,
      });
    }
    this.petalMesh = inst;
    this.root.add(inst);
  }

  // ---------------------------------------------------------------------------
  // 17. BIG-AIR STUNT JUMP RAMPS (8 Ramps with Hazard Decks & Approach Chevrons!)
  // ---------------------------------------------------------------------------
  private buildJumpRamps(ramps: JumpRamp[]): void {
    if (ramps.length === 0) return;

    const sideMat = createToonMaterial(0xffffff, { map: createHazardStripeTexture() });
    const backMat = createToonMaterial(0x283040);
    const deckMat = createToonMaterial(0xffffff, {
      map: createJumpRampDeckTexture(),
      emissive: 0x00d9ff,
      emissiveIntensity: 0.14,
    });
    this.nightAccentMats.push({ mat: deckMat, dayIntensity: 0.12, nightIntensity: 0.42 });

    const lipGlowMat = createToonMaterial(0x00e5ff, {
      emissive: 0x00f0ff,
      emissiveIntensity: 0.5,
    });
    this.nightAccentMats.push({ mat: lipGlowMat, dayIntensity: 0.4, nightIntensity: 1.35 });

    const chevronMat = new THREE.MeshBasicMaterial({
      map: createRampApproachChevronTexture(),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.rampChevronMat = chevronMat;

    for (const ramp of ramps) {
      const g = new THREE.Group();
      g.position.set(ramp.x, 0, ramp.z);
      g.rotation.y = ramp.heading; // +Z in local space points in ramp launch direction!
      this.root.add(g);

      const halfLen = ramp.length * 0.5;
      const rampH = Math.min(2.6, Math.max(1.85, ramp.length * Math.tan((ramp.launchAngleDeg * Math.PI) / 180) * 0.46));

      // Extruded wedge body: low approach at z = -halfLen, high launch lip at z = +halfLen
      const wedge = new THREE.Shape();
      wedge.moveTo(-halfLen, 0);
      wedge.lineTo(halfLen, 0);
      wedge.lineTo(halfLen, rampH);
      wedge.lineTo(-halfLen, 0.06);
      wedge.closePath();

      const wedgeGeo = new THREE.ExtrudeGeometry(wedge, {
        depth: ramp.width,
        bevelEnabled: false,
      });
      wedgeGeo.translate(0, 0, -ramp.width * 0.5);
      // Rotate so shape +X -> +Z (launch dir) and extrusion Z -> X (width)
      wedgeGeo.rotateY(-Math.PI * 0.5);

      const wedgeMesh = new THREE.Mesh(wedgeGeo, [sideMat, backMat]);
      wedgeMesh.castShadow = true;
      wedgeMesh.receiveShadow = true;
      g.add(wedgeMesh);

      const rampWorldMat = new THREE.Matrix4().compose(
        new THREE.Vector3(ramp.x, 0, ramp.z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ramp.heading),
        new THREE.Vector3(1, 1, 1),
      );
      this.pushInkEdges(wedgeGeo, rampWorldMat, 22);

      // Sloped textured launch deck flush atop the wedge hypotenuse
      const rise = rampH - 0.06;
      const slopeLen = Math.hypot(ramp.length, rise);
      const slopeAngle = Math.atan2(rise, ramp.length);
      const deckGeo = new THREE.PlaneGeometry(ramp.width - 0.14, slopeLen);
      deckGeo.rotateX(-Math.PI * 0.5);
      deckGeo.rotateY(Math.PI); // Top of canvas (cyan lip) points toward +Z!
      deckGeo.rotateX(-slopeAngle); // Lift +Z edge up to rampH!
      const deckMesh = new THREE.Mesh(deckGeo, deckMat);
      deckMesh.position.set(0, (rampH + 0.06) * 0.5 + 0.04, 0);
      deckMesh.receiveShadow = true;
      g.add(deckMesh);

      // Glowing cyan launch lip bar at top edge (+Z)
      const lipGeo = new THREE.BoxGeometry(ramp.width + 0.25, 0.26, 0.42);
      const lipMesh = new THREE.Mesh(lipGeo, lipGlowMat);
      lipMesh.position.set(0, rampH - 0.05, halfLen - 0.12);
      g.add(lipMesh);

      // Glowing road approach chevrons on asphalt leading into ramp (-Z)
      const chevGeo = new THREE.PlaneGeometry(ramp.width * 0.86, 11.5);
      chevGeo.rotateX(-Math.PI * 0.5);
      chevGeo.rotateY(Math.PI); // Chevrons point toward +Z (straight up the ramp!)
      const chevMesh = new THREE.Mesh(chevGeo, chevronMat);
      chevMesh.position.set(0, 0.052, -halfLen - 6.8);
      chevMesh.renderOrder = 2;
      g.add(chevMesh);
    }
  }

  // ---------------------------------------------------------------------------
  // 18. ICONIC DISTRICT LANDMARKS (V2 Pillar 1 — 1 Signature Focal Point / District!)
  // ---------------------------------------------------------------------------
  private buildLandmarks(): void {
    this.buildSyndicateTower();
    this.buildToriiGate();
    this.buildKoiFountainSpire();
    this.buildCoastalLighthouseAndBoardwalkArch();
    this.buildMooredCargoShip();
  }

  /**
   * Downtown Landmark: Towering Cel-Shaded Syndicate Tower with Rooftop "H" Helipad
   * & Glowing Neon Accent Strips at (-46.5, -134).
   */
  private buildSyndicateTower(): void {
    const st = LANDMARK_SPOTS.syndicateTower;
    const baseY = 0.28;
    const g = new THREE.Group();
    g.position.set(st.x, baseY, st.z);
    this.root.add(g);

    const towerFacadeTex = createWindowFacadeTexture('#34425c', 'modern', 5);
    const towerGlowMap = createNightWindowGlowMap('modern', 5);
    const towerMat = createToonMaterial(0xffffff, {
      map: towerFacadeTex,
      emissive: 0x9be8ff,
      emissiveMap: towerGlowMap,
      emissiveIntensity: 0.08,
    });
    this.nightFacadeMats.push(towerMat);

    const trimMat = createToonMaterial(0x23293a);
    const magentaNeon = createToonMaterial(0xff2e97, {
      emissive: 0xff2e97,
      emissiveIntensity: 0.55,
    });
    const cyanNeon = createToonMaterial(0x00e5ff, {
      emissive: 0x00e5ff,
      emissiveIntensity: 0.55,
    });
    this.nightAccentMats.push(
      { mat: magentaNeon, dayIntensity: 0.45, nightIntensity: 1.65 },
      { mat: cyanNeon, dayIntensity: 0.45, nightIntensity: 1.65 },
    );

    // Podium base (30x30, height 10)
    const podiumGeo = new THREE.BoxGeometry(30, 10, 30);
    const podium = new THREE.Mesh(podiumGeo, [towerMat, towerMat, trimMat, trimMat, towerMat, towerMat]);
    podium.position.y = 5;
    podium.castShadow = true;
    podium.receiveShadow = true;
    g.add(podium);
    this.pushInkEdges(podiumGeo, new THREE.Matrix4().makeTranslation(st.x, baseY + 5, st.z));

    // Mid skyscraper shaft (24x24, height 26)
    const shaftGeo = new THREE.BoxGeometry(24, 26, 24);
    const shaft = new THREE.Mesh(shaftGeo, [towerMat, towerMat, trimMat, trimMat, towerMat, towerMat]);
    shaft.position.y = 10 + 13;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);
    this.pushInkEdges(shaftGeo, new THREE.Matrix4().makeTranslation(st.x, baseY + 23, st.z));

    // Upper crown setback (19x19, height 12)
    const crownGeo = new THREE.BoxGeometry(19, 12, 19);
    const crown = new THREE.Mesh(crownGeo, [towerMat, towerMat, trimMat, trimMat, towerMat, towerMat]);
    crown.position.y = 36 + 6;
    crown.castShadow = true;
    crown.receiveShadow = true;
    g.add(crown);
    this.pushInkEdges(crownGeo, new THREE.Matrix4().makeTranslation(st.x, baseY + 42, st.z));

    // 4 Vertical glowing corner neon stripes racing up the shaft
    const stripGeo = new THREE.BoxGeometry(0.65, 36, 0.65);
    const cornerOffsets: Array<[number, number]> = [
      [-12.1, -12.1],
      [12.1, -12.1],
      [-12.1, 12.1],
      [12.1, 12.1],
    ];
    for (let i = 0; i < cornerOffsets.length; i++) {
      const [cx, cz] = cornerOffsets[i];
      const strip = new THREE.Mesh(stripGeo, i % 2 === 0 ? cyanNeon : magentaNeon);
      strip.position.set(cx, 28, cz);
      g.add(strip);
    }

    // Glowing roof neon crown ring marquee
    const marqueeGeo = new THREE.BoxGeometry(20.2, 1.35, 20.2);
    const marquee = new THREE.Mesh(marqueeGeo, magentaNeon);
    marquee.position.y = 47.4;
    g.add(marquee);
    this.pushInkEdges(marqueeGeo, new THREE.Matrix4().makeTranslation(st.x, baseY + 47.4, st.z));

    // Rooftop "H" Helipad (y = 48.2)
    const helipadGeo = new THREE.PlaneGeometry(16, 16);
    helipadGeo.rotateX(-Math.PI / 2);
    const helipadMat = createToonMaterial(0xffffff, {
      map: createHelipadTexture(),
      emissive: 0xffe48a,
      emissiveIntensity: 0.12,
    });
    this.nightAccentMats.push({ mat: helipadMat, dayIntensity: 0.08, nightIntensity: 0.45 });
    const helipad = new THREE.Mesh(helipadGeo, helipadMat);
    helipad.position.y = 48.12;
    g.add(helipad);

    // 4 pulsing corner aviation beacons on the helipad roof
    const beaconGeo = new THREE.SphereGeometry(0.55, 8, 6);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff335c });
    this.towerBeaconMat = beaconMat;
    for (const [bx, bz] of [
      [-8.4, -8.4],
      [8.4, -8.4],
      [-8.4, 8.4],
      [8.4, 8.4],
    ]) {
      const b = new THREE.Mesh(beaconGeo, beaconMat);
      b.position.set(bx, 48.65, bz);
      g.add(b);
    }

    // Communications spire on corner of roof
    const spireGeo = new THREE.CylinderGeometry(0.16, 0.5, 9, 6);
    const spire = new THREE.Mesh(spireGeo, trimMat);
    spire.position.set(-7.5, 52.5, -7.5);
    g.add(spire);
  }

  /**
   * Cherry Blossom Plaza Landmark #1: Towering Scarlet Cel-Shaded Torii Arch Gate
   * spanning the main Sakura Boulevard right at the Hero Roundabout entrance (116, -180)!
   * Pillars stand cleanly on the sidewalks outside the road (z = -196.4 & -163.6), overhead arch at y = 10.5..13!
   */
  private buildToriiGate(): void {
    const tg = LANDMARK_SPOTS.toriiGate;
    const g = new THREE.Group();
    g.position.set(tg.x, 0, tg.z);
    this.root.add(g);

    const vermilionMat = createToonMaterial(0xe03232);
    const blackCapMat = createToonMaterial(0x1f2430);
    const goldMat = createToonMaterial(0xffd23f, {
      emissive: 0xffc633,
      emissiveIntensity: 0.28,
    });
    const lanternMat = createToonMaterial(0xffe7b8, {
      emissive: 0xff9b54,
      emissiveIntensity: 0.55,
    });
    this.nightAccentMats.push(
      { mat: goldMat, dayIntensity: 0.2, nightIntensity: 0.85 },
      { mat: lanternMat, dayIntensity: 0.45, nightIntensity: 1.75 },
    );

    const spanZ = tg.pillarOffsetZ * 2; // 32.8u spanning full 28u road + sidewalks!

    // Twin scarlet pillars with dark stone plinth bases
    const plinthGeo = new THREE.CylinderGeometry(1.15, 1.35, 1.5, 10);
    const pillarGeo = new THREE.CylinderGeometry(0.82, 0.98, 12.2, 10);
    for (const side of [-1, 1]) {
      const pz = side * tg.pillarOffsetZ;
      const plinth = new THREE.Mesh(plinthGeo, blackCapMat);
      plinth.position.set(0, 0.75, pz);
      plinth.castShadow = true;
      addInvertedOutline(plinth, 1.08, INK_COLOR);
      g.add(plinth);

      const pillar = new THREE.Mesh(pillarGeo, vermilionMat);
      pillar.position.set(0, 6.8, pz);
      pillar.castShadow = true;
      addInvertedOutline(pillar, 1.07, INK_COLOR);
      g.add(pillar);
    }

    // Lower tie beam (Nuki) at y = 10.6
    const nukiGeo = new THREE.BoxGeometry(1.1, 1.05, spanZ + 5.5);
    const nuki = new THREE.Mesh(nukiGeo, vermilionMat);
    nuki.position.set(0, 10.6, 0);
    nuki.castShadow = true;
    addInkEdges(nuki, 24);
    g.add(nuki);

    // Upper grand lintel (Kasagi) at y = 12.6 with upturned wing tips + black top cap
    const kasagiGeo = new THREE.BoxGeometry(1.75, 1.25, spanZ + 8.5);
    const kasagi = new THREE.Mesh(kasagiGeo, vermilionMat);
    kasagi.position.set(0, 12.6, 0);
    kasagi.castShadow = true;
    addInkEdges(kasagi, 24);
    g.add(kasagi);

    const capGeo = new THREE.BoxGeometry(2.1, 0.52, spanZ + 9.4);
    const cap = new THREE.Mesh(capGeo, blackCapMat);
    cap.position.set(0, 13.45, 0);
    addInkEdges(cap, 24);
    g.add(cap);

    // Upturned end-cap wings
    const wingGeo = new THREE.BoxGeometry(2.0, 0.9, 2.8);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, blackCapMat);
      wing.position.set(0, 13.85, side * (spanZ * 0.5 + 4.4));
      wing.rotation.x = side * 0.28;
      addInkEdges(wing, 24);
      g.add(wing);
    }

    // Center golden crest plaque (Gakuzuka)
    const plaqueGeo = new THREE.BoxGeometry(1.4, 1.8, 1.6);
    const plaque = new THREE.Mesh(plaqueGeo, goldMat);
    plaque.position.set(0, 11.6, 0);
    addInkEdges(plaque, 24);
    g.add(plaque);

    // Hanging glowing paper lanterns beneath the Nuki beam (4 lanterns!)
    const lanternGeo = new THREE.CylinderGeometry(0.42, 0.36, 1.15, 8);
    for (const lz of [-11, -5.5, 5.5, 11]) {
      const lant = new THREE.Mesh(lanternGeo, lanternMat);
      lanternGeo.computeBoundingBox();
      lant.position.set(0, 9.4, lz);
      addInvertedOutline(lant, 1.1, INK_COLOR);
      g.add(lant);
    }
  }

  /**
   * Cherry Blossom Plaza Landmark #2: Glowing Koi Fountain Spire at exact center (180, -180)
   * of the Hero Roundabout island!
   */
  private buildKoiFountainSpire(): void {
    const ks = LANDMARK_SPOTS.koiSpire;
    const g = new THREE.Group();
    g.position.set(ks.x, 1.15, ks.z);
    this.root.add(g);

    const stoneMat = createToonMaterial(0xe3ddd1);
    const waterGlowMat = createToonMaterial(0x3be2f5, {
      emissive: 0x00e5ff,
      emissiveIntensity: 0.45,
    });
    const koiGoldMat = createToonMaterial(0xff9a3d, {
      emissive: 0xff8024,
      emissiveIntensity: 0.3,
    });
    const sakuraCrystalMat = createToonMaterial(0xff79b0, {
      emissive: 0xff3b94,
      emissiveIntensity: 0.5,
    });
    this.nightAccentMats.push(
      { mat: waterGlowMat, dayIntensity: 0.38, nightIntensity: 1.55 },
      { mat: koiGoldMat, dayIntensity: 0.25, nightIntensity: 1.15 },
      { mat: sakuraCrystalMat, dayIntensity: 0.45, nightIntensity: 1.65 },
    );

    // Tiered stone fountain pedestal
    const tier1Geo = new THREE.CylinderGeometry(1.75, 2.2, 1.1, 10);
    const tier1 = new THREE.Mesh(tier1Geo, stoneMat);
    tier1.position.y = 0.55;
    tier1.castShadow = true;
    addInkEdges(tier1, 24);
    g.add(tier1);

    // Rising glowing turquoise water column spire
    const spireGeo = new THREE.CylinderGeometry(0.42, 1.05, 5.6, 10);
    const spire = new THREE.Mesh(spireGeo, waterGlowMat);
    spire.position.y = 3.8;
    addInvertedOutline(spire, 1.08, INK_COLOR);
    g.add(spire);

    // Twin stylized leaping golden Koi arcs spiraling around the fountain spire!
    const koiBodyGeo = new THREE.TorusGeometry(2.15, 0.36, 8, 18, Math.PI * 0.85);
    for (let i = 0; i < 2; i++) {
      const koi = new THREE.Mesh(koiBodyGeo, koiGoldMat);
      koi.position.y = 2.6 + i * 1.1;
      koi.rotation.y = i * Math.PI;
      koi.rotation.z = 0.42;
      koi.castShadow = true;
      addInvertedOutline(koi, 1.1, INK_COLOR);
      g.add(koi);
    }

    // Rotating glowing sakura lotus crystal finial at peak!
    const finialGeo = new THREE.OctahedronGeometry(1.15, 0);
    const finial = new THREE.Mesh(finialGeo, sakuraCrystalMat);
    finial.position.y = 7.6;
    finial.castShadow = true;
    addInkEdges(finial, 20);
    g.add(finial);
    this.koiSpireFinial = finial;
  }

  /**
   * Coastal Highway Landmarks:
   * 1) Tall Red-and-White Striped Coastal Lighthouse at (-298, 294) with Rotating Translucent Beacon Beam!
   * 2) Stylized Palm Boardwalk Arch at (-180, 284) framing the Wooden Ocean Pier!
   */
  private buildCoastalLighthouseAndBoardwalkArch(): void {
    const lh = LANDMARK_SPOTS.coastalLighthouse;
    const g = new THREE.Group();
    g.position.set(lh.x, 0, lh.z);
    this.root.add(g);

    const redMat = createToonMaterial(0xdc363a);
    const whiteMat = createToonMaterial(0xf5f2ea);
    const darkMat = createToonMaterial(0x232836);
    const lanternGlassMat = createToonMaterial(0xfff5c2, {
      emissive: 0xffdf78,
      emissiveIntensity: 0.75,
    });
    this.nightAccentMats.push({ mat: lanternGlassMat, dayIntensity: 0.65, nightIntensity: 2.0 });

    // Stone coastal plinth
    const baseGeo = new THREE.CylinderGeometry(5.1, 5.6, 2.2, 12);
    const base = new THREE.Mesh(baseGeo, createToonMaterial(0xc8c0b4));
    base.position.y = 1.1;
    base.castShadow = true;
    base.receiveShadow = true;
    addInkEdges(base, 24);
    g.add(base);

    // 6 alternating red-and-white tapered lighthouse drums (y = 2.2..24.4)
    const segs = 6;
    const segH = 3.7;
    for (let i = 0; i < segs; i++) {
      const rBot = 4.6 - (i / segs) * 2.0;
      const rTop = 4.6 - ((i + 1) / segs) * 2.0;
      const drumGeo = new THREE.CylinderGeometry(rTop, rBot, segH, 14);
      const drum = new THREE.Mesh(drumGeo, i % 2 === 0 ? whiteMat : redMat);
      drum.position.y = 2.2 + i * segH + segH * 0.5;
      drum.castShadow = true;
      drum.receiveShadow = true;
      addInvertedOutline(drum, [1.05, 1.0, 1.05], INK_COLOR);
      g.add(drum);
    }

    // Black lookout gallery deck
    const deckGeo = new THREE.CylinderGeometry(3.45, 3.1, 0.9, 14);
    const deck = new THREE.Mesh(deckGeo, darkMat);
    deck.position.y = 24.85;
    deck.castShadow = true;
    addInkEdges(deck, 24);
    g.add(deck);

    // Glowing lantern glass room
    const glassGeo = new THREE.CylinderGeometry(2.15, 2.15, 3.1, 12);
    const glass = new THREE.Mesh(glassGeo, lanternGlassMat);
    glass.position.y = 26.8;
    g.add(glass);

    // Red domed cupola roof + spire
    const domeGeo = new THREE.ConeGeometry(2.7, 3.2, 12);
    const dome = new THREE.Mesh(domeGeo, redMat);
    dome.position.y = 29.9;
    dome.castShadow = true;
    addInvertedOutline(dome, 1.06, INK_COLOR);
    g.add(dome);

    // Rotating glowing translucent dual-sided lighthouse beacon beam!
    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, 26.8, 0);
    g.add(beamPivot);
    this.lighthouseBeamPivot = beamPivot;

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe896,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.lighthouseBeamMat = beamMat;

    const beamLen = 58;
    const beamGeo = new THREE.ConeGeometry(10.5, beamLen, 12, 1, true);
    // Point cone tip at origin, flare outward along +Z
    beamGeo.rotateX(-Math.PI * 0.5);
    beamGeo.translate(0, 0, beamLen * 0.5 + 1.8);

    const beamA = new THREE.Mesh(beamGeo, beamMat);
    beamA.rotation.x = 0.24; // Angled gently down toward ocean & beach!
    beamPivot.add(beamA);

    const beamB = new THREE.Mesh(beamGeo, beamMat);
    beamB.rotation.y = Math.PI;
    beamB.rotation.x = 0.24;
    beamPivot.add(beamB);

    // Coastal Boardwalk Palm Arch at pier entrance (-180, 284)
    const ba = LANDMARK_SPOTS.boardwalkArch;
    const archG = new THREE.Group();
    archG.position.set(ba.x, 0, ba.z);
    this.root.add(archG);

    const postMat = createToonMaterial(0x8c5e35);
    const tealSignMat = createToonMaterial(0x20b8c9, {
      emissive: 0x00d9ff,
      emissiveIntensity: 0.22,
    });
    const coralSignMat = createToonMaterial(0xff6b7a, {
      emissive: 0xff4d6d,
      emissiveIntensity: 0.28,
    });
    this.nightAccentMats.push(
      { mat: tealSignMat, dayIntensity: 0.18, nightIntensity: 1.05 },
      { mat: coralSignMat, dayIntensity: 0.22, nightIntensity: 1.15 },
    );

    const postGeo = new THREE.CylinderGeometry(0.55, 0.72, 9.2, 8);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(side * ba.halfSpanX, 4.6, 0);
      post.castShadow = true;
      addInvertedOutline(post, 1.08, INK_COLOR);
      archG.add(post);
    }

    // Curved surf-arch top beam + glowing warm string bulbs
    const archGeo = new THREE.TorusGeometry(ba.halfSpanX, 0.55, 8, 20, Math.PI);
    const arch = new THREE.Mesh(archGeo, tealSignMat);
    arch.position.set(0, 8.6, 0);
    arch.castShadow = true;
    addInvertedOutline(arch, 1.08, INK_COLOR);
    archG.add(arch);

    const boardSignGeo = new THREE.BoxGeometry(10.5, 1.65, 0.65);
    const boardSign = new THREE.Mesh(boardSignGeo, coralSignMat);
    boardSign.position.set(0, 9.5, 0);
    addInkEdges(boardSign, 24);
    archG.add(boardSign);
  }

  /**
   * Industrial Docks Landmark: Large Moored Container Cargo Ship floating in the
   * East Harbor water at (364, 148) with stacked colorful deck containers & lit bridge!
   */
  private buildMooredCargoShip(): void {
    const cs = LANDMARK_SPOTS.cargoShip;
    const ship = new THREE.Group();
    ship.position.set(cs.x, -0.45, cs.z);
    this.root.add(ship);
    this.cargoShipGroup = ship;

    const hullNavyMat = createToonMaterial(0x28364d);
    const hullRedMat = createToonMaterial(0xb83539);
    const deckMat = createToonMaterial(0x5b6472);
    const bridgeWhiteMat = createToonMaterial(0xedeae2);
    const bridgeWinMat = createToonMaterial(0x5cc2e8, {
      emissive: 0xffe49c,
      emissiveIntensity: 0.3,
    });
    this.nightAccentMats.push({ mat: bridgeWinMat, dayIntensity: 0.22, nightIntensity: 1.45 });

    // Lower crimson waterline hull
    const lowerHullGeo = new THREE.BoxGeometry(cs.width, 3.4, cs.length - 18);
    const lowerHull = new THREE.Mesh(lowerHullGeo, hullRedMat);
    lowerHull.position.y = 0.8;
    lowerHull.castShadow = true;
    addInkEdges(lowerHull, 24);
    ship.add(lowerHull);

    // Upper navy freeboard hull
    const upperHullGeo = new THREE.BoxGeometry(cs.width + 1.2, 5.2, cs.length - 16);
    const upperHull = new THREE.Mesh(upperHullGeo, hullNavyMat);
    upperHull.position.y = 4.6;
    upperHull.castShadow = true;
    upperHull.receiveShadow = true;
    addInkEdges(upperHull, 24);
    ship.add(upperHull);

    // Pointed cel-shaded bow prow (-Z north end!)
    const bowGeo = new THREE.CylinderGeometry(1.5, cs.width * 0.56, 20, 4);
    bowGeo.rotateY(Math.PI * 0.25);
    bowGeo.rotateX(-Math.PI * 0.5);
    const bow = new THREE.Mesh(bowGeo, hullNavyMat);
    bow.position.set(0, 4.4, -(cs.length * 0.5 - 2));
    bow.scale.set(1.0, 0.36, 1.0);
    bow.castShadow = true;
    addInkEdges(bow, 24);
    ship.add(bow);

    // Main cargo deck surface
    const deckGeo = new THREE.BoxGeometry(cs.width - 1.5, 0.5, cs.length - 20);
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = 7.35;
    deck.receiveShadow = true;
    ship.add(deck);

    // Stacked colorful shipping containers on the ship deck (3 bays x 2 cols x 2-3 high!)
    const shipColors = ['#d93e3c', '#f0b832', '#2b8da3', '#e8782e', '#496a8a'];
    const shipCodes = ['SYN-1', 'DRF-8', 'KTS-4', 'VEX-2', 'JPN-9'];
    const contMats = shipColors.map((hex, idx) =>
      createToonMaterial(0xffffff, { map: createContainerTexture(hex, shipCodes[idx]) }),
    );
    const cGeo = new THREE.BoxGeometry(10.5, 4.4, 21);
    const bayZs = [-30, -6, 18];
    const colXs = [-7.2, 7.2];
    let cIdx = 0;
    for (let b = 0; b < bayZs.length; b++) {
      for (let c = 0; c < colXs.length; c++) {
        const tiers = (b + c) % 2 === 0 ? 3 : 2;
        for (let t = 0; t < tiers; t++) {
          const m = new THREE.Mesh(cGeo, contMats[cIdx % contMats.length]);
          m.position.set(colXs[c], 7.6 + t * 4.4 + 2.2, bayZs[b]);
          m.castShadow = true;
          m.receiveShadow = true;
          addInkEdges(m, 25);
          ship.add(m);
          cIdx++;
        }
      }
    }

    // White multi-deck aft Bridge Superstructure (+Z stern end!)
    const bridgeBaseGeo = new THREE.BoxGeometry(24, 11, 15);
    const bridgeBase = new THREE.Mesh(bridgeBaseGeo, bridgeWhiteMat);
    bridgeBase.position.set(0, 12.8, 41);
    bridgeBase.castShadow = true;
    addInkEdges(bridgeBase, 24);
    ship.add(bridgeBase);

    const bridgeWingsGeo = new THREE.BoxGeometry(34, 3.6, 6.2);
    const bridgeWings = new THREE.Mesh(bridgeWingsGeo, bridgeWhiteMat);
    bridgeWings.position.set(0, 19.6, 39.5);
    bridgeWings.castShadow = true;
    addInkEdges(bridgeWings, 24);
    ship.add(bridgeWings);

    // Panoramic bridge windows band (glows warmly at night!)
    const bridgeWinGeo = new THREE.BoxGeometry(31, 1.8, 6.45);
    const bridgeWin = new THREE.Mesh(bridgeWinGeo, bridgeWinMat);
    bridgeWin.position.set(0, 19.8, 39.5);
    ship.add(bridgeWin);

    // Iconic red/black smokestack funnel + radar mast
    const funnelGeo = new THREE.BoxGeometry(5.5, 7.2, 6.5);
    const funnel = new THREE.Mesh(funnelGeo, hullRedMat);
    funnel.position.set(0, 22.8, 46.2);
    funnel.castShadow = true;
    addInkEdges(funnel, 24);
    ship.add(funnel);
  }

  /**
   * Smoothly adjusts emissive city lights, night window glow maps, streetlamp ground pools,
   * neon landmarks, and lighthouse beacon intensity as darkness transitions 0 (Day) -> 1 (Night).
   */
  public setNightMode(darkness: number): void {
    const d = Math.max(0, Math.min(1, darkness));
    this.currentDarkness = d;
    const nightBoost = Math.max(0, (d - 0.18) / 0.82);

    // Selective building window glow (black walls stay dark, lit windows glow warm!)
    const winIntensity = nightBoost * 0.95;
    for (let i = 0; i < this.nightFacadeMats.length; i++) {
      this.nightFacadeMats[i].emissiveIntensity = winIntensity;
    }

    // Neon landmarks, Torii lanterns, Koi spire, bridge windows, stunt ramp decks
    for (let i = 0; i < this.nightAccentMats.length; i++) {
      const entry = this.nightAccentMats[i];
      entry.mat.emissiveIntensity =
        entry.dayIntensity + (entry.nightIntensity - entry.dayIntensity) * nightBoost;
    }

    // Streetlamp bulbs + 64 instanced warm ground light pools
    if (this.lampBulbMat) {
      this.lampBulbMat.emissiveIntensity = 0.35 + nightBoost * 1.55;
    }
    if (this.lampPoolMat && this.lampPoolInst) {
      const poolOpacity = nightBoost * 0.52;
      this.lampPoolMat.opacity = poolOpacity;
      this.lampPoolInst.visible = poolOpacity > 0.02;
    }

    // Lighthouse rotating beam pops dramatically at Sunset & Night
    if (this.lighthouseBeamMat) {
      this.lighthouseBeamMat.opacity = 0.08 + nightBoost * 0.38;
    }
  }

  /**
   * Per-frame lightweight ambient updates: drifting sakura petals, ocean wave shimmer,
   * rotating Coastal Lighthouse beacon, Koi Spire finial spin, and Cargo Ship harbor bob.
   * Zero per-frame heap allocations!
   */
  public update(dt: number): void {
    this.elapsed += dt;

    // Gentle turquoise ocean texture flow
    this.oceanTexture.offset.x = (this.elapsed * 0.045) % 1;
    this.oceanTexture.offset.y = (this.elapsed * 0.025) % 1;

    // Subtle shoreline foam breathing in & out
    for (let i = 0; i < this.foamMeshes.length; i++) {
      const fm = this.foamMeshes[i];
      const wave = Math.sin(this.elapsed * 1.8 + i * 1.4) * 1.1;
      if (fm.userData.isHoriz) {
        fm.position.z = fm.userData.baseZ + wave;
      } else {
        fm.position.x = fm.userData.baseX + wave;
      }
    }

    // Rotating Coastal Lighthouse Beacon Beam
    if (this.lighthouseBeamPivot) {
      this.lighthouseBeamPivot.rotation.y = this.elapsed * 0.85;
    }

    // Spinning & gently hovering Sakura Koi Fountain Spire finial
    if (this.koiSpireFinial) {
      this.koiSpireFinial.rotation.y = this.elapsed * 1.3;
      this.koiSpireFinial.position.y = 7.6 + Math.sin(this.elapsed * 2.4) * 0.32;
    }

    // Gentle harbor swell bobbing on the moored Container Cargo Ship
    if (this.cargoShipGroup) {
      this.cargoShipGroup.position.y = -0.45 + Math.sin(this.elapsed * 0.9) * 0.28;
      this.cargoShipGroup.rotation.z = Math.sin(this.elapsed * 0.7) * 0.014;
    }

    // Subtle pulse on Syndicate Tower aviation beacons & ramp approach chevrons
    if (this.towerBeaconMat) {
      const blink = 0.55 + 0.45 * Math.sin(this.elapsed * 4.2);
      this.towerBeaconMat.color.setRGB(1.0 * blink, 0.16 * blink, 0.32 * blink);
    }
    if (this.rampChevronMat) {
      const baseOp = 0.82 + this.currentDarkness * 0.14;
      this.rampChevronMat.opacity = Math.min(1, baseOp + Math.sin(this.elapsed * 4.5) * 0.08);
    }

    // Floating Cherry Blossom petals around Sakura Plaza
    if (this.petalMesh) {
      const cx = HERO_ROUNDABOUT.x;
      const cz = HERO_ROUNDABOUT.z;
      for (let i = 0; i < this.petals.length; i++) {
        const p = this.petals[i];
        p.y -= p.speedY * dt;
        p.x += (p.driftX + Math.sin(this.elapsed * 1.3 + p.phase) * 0.8) * dt;
        p.z += (p.driftZ + Math.cos(this.elapsed * 1.1 + p.phase) * 0.6) * dt;

        if (p.y < 0.18) {
          p.y = 13.5 + (i % 4);
        }
        if (p.x - cx > 115) p.x -= 225;
        if (p.z - cz > 115) p.z -= 225;

        this.dummyObj.position.set(p.x, p.y, p.z);
        this.dummyObj.rotation.set(
          this.elapsed * p.rotSpeed + p.phase,
          this.elapsed * p.rotSpeed * 0.7,
          Math.sin(this.elapsed * 2 + p.phase) * 0.8,
        );
        this.dummyObj.scale.setScalar(p.scale);
        this.dummyObj.updateMatrix();
        this.petalMesh.setMatrixAt(i, this.dummyObj.matrix);
      }
      this.petalMesh.instanceMatrix.needsUpdate = true;
    }
  }
}

function canopyGeoOrDefault(g: THREE.BufferGeometry): THREE.BufferGeometry {
  return g;
}

/**
 * Creates a flat XZ annular ring with clean cylindrical/radial UVs:
 * U wraps smoothly around the circumference [0..uRepeats], V spans [0..1] from innerR to outerR.
 * Essential for crisp weathered magenta drift rings & concentric teal fountain tiles!
 */
function createRadialUVRingGeometry(
  innerR: number,
  outerR: number,
  segments: number,
  uRepeats: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // Inner vertex
    positions.push(cos * innerR, 0, sin * innerR);
    normals.push(0, 1, 0);
    uvs.push(t * uRepeats, 0);

    // Outer vertex
    positions.push(cos * outerR, 0, sin * outerR);
    normals.push(0, 1, 0);
    uvs.push(t * uRepeats, 1);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // CCW facing +Y
    indices.push(a, c, b);
    indices.push(b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}
