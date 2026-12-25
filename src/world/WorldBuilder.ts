import * as THREE from 'three';
import { JumpRamp, WORLD_HALF_SIZE } from '../types';
import {
  AMALFI_PIAZZA,
  ARNO_RIVER,
  BuildingDef,
  COLOSSEUM_PIAZZA,
  COMO_PIAZZA,
  CraneDef,
  DriftZoneDef,
  FLORENCE_PIAZZA,
  HERO_ROUNDABOUT,
  LANDMARK_SPOTS,
  RoundaboutDef,
  WorldMapData,
} from './MapLayout';
import {
  createAmalfiTileDomeTexture,
  createAsphaltTexture,
  createAwningTexture,
  createClockfaceTexture,
  createCobblestoneTexture,
  createConcreteTexture,
  createContainerTexture,
  createDriftPaintTexture,
  createDuomoMarbleTexture,
  createGlossyRivieraMaterial,
  createGrassTexture,
  createHazardStripeTexture,
  createJumpRampDeckTexture,
  createLakeWaterTexture,
  createNightWindowGlowMap,
  createOceanTexture,
  createRampApproachChevronTexture,
  createRoadArrowTexture,
  createSandTexture,
  createSeawallTexture,
  createSidewalkTexture,
  createSoftGlowDiscTexture,
  createTerracottaRoofTexture,
  createToonMaterial,
  createTravertineFacadeTexture,
  createTreviInscriptionTexture,
  createTreviWaterTexture,
  createWaterfallTexture,
  createWindowFacadeTexture,
  setWorldRimStrength,
  setWorldTextureAnisotropy,
} from './ToonMaterials';

export type WorldQualityTier = 'low' | 'medium' | 'high';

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

/**
 * Solar Riviera Wave 2 3D WorldBuilder:
 * 5 Grand Italian Piazzas (Center Piazza Trevi, Rome Colosseum, Florence Duomo + Arno/Ponte Vecchio,
 * Amalfi Coast Belvedere, Lake Como Marina), warm peach drift rings, light-pink blossom trees,
 * Roman sampietrini cobblestones, and upscaled 5-band cel-shading with Fresnel rim light!
 */
export class WorldBuilder {
  public readonly root: THREE.Group;

  private oceanTexture: THREE.CanvasTexture;
  private lakeWaterTex: THREE.CanvasTexture | null = null;
  private treviWaterTex: THREE.CanvasTexture | null = null;
  private waterfallTex: THREE.CanvasTexture | null = null;
  private treviSplashMeshes: THREE.Mesh[] = [];
  private treviUplightMat: THREE.MeshBasicMaterial | null = null;
  private treviUplightMeshes: THREE.Mesh[] = [];
  private foamMeshes: THREE.Mesh[] = [];
  private petalMesh: THREE.InstancedMesh | null = null;
  private maxPetals = 140;
  private petals: PetalData[] = [];
  private readonly dummyObj = new THREE.Object3D();
  private elapsed = 0;

  private readonly nightFacadeMats: THREE.MeshToonMaterial[] = [];
  private readonly nightAccentMats: Array<{
    mat: THREE.MeshToonMaterial | THREE.MeshStandardMaterial;
    dayIntensity: number;
    nightIntensity: number;
  }> = [];
  private lampBulbMat: THREE.MeshToonMaterial | null = null;
  private lampPoolMat: THREE.MeshBasicMaterial | null = null;
  private lampPoolInst: THREE.InstancedMesh | null = null;
  private rampChevronMat: THREE.MeshBasicMaterial | null = null;
  private lighthouseBeamPivot: THREE.Group | null = null;
  private lighthouseBeamMat: THREE.MeshBasicMaterial | null = null;
  private yachtGroup: THREE.Group | null = null;
  private towerBeaconMat: THREE.MeshBasicMaterial | null = null;
  private currentDarkness = 0;

  constructor(scene: THREE.Scene, map: WorldMapData) {
    this.root = new THREE.Group();
    this.root.name = 'DriftSyndicateWorld';
    scene.add(this.root);

    this.oceanTexture = createOceanTexture();

    this.buildOceanAndWater();
    this.buildDistrictTerrain();
    this.buildArnoBridgesAndPonteVecchio();
    this.buildComoMountains();
    this.buildBoardwalkPier();
    this.buildRoadsAndPads(map);
    this.buildDriftZones(map.driftZones);
    this.buildRoadMarkings(map);
    this.buildJumpRamps(map.jumpRamps);
    this.buildAllPiazzas(map.roundabouts);
    this.buildSidewalks(map);
    this.buildBuildings(map.buildings);
    this.buildLandmarks();
    this.buildContainers(map);
    this.buildCranes(map.cranes);
    this.buildTrees(map);
    this.buildStreetLamps(map);
    this.buildCoastalRocksAndCafes();
    this.buildBougainvilleaPetals();

    this.root.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        obj.instanceMatrix.needsUpdate = true;
        obj.frustumCulled = false;
      }
    });
  }

  public setQualityTier(tier: WorldQualityTier): void {
    if (tier === 'low') {
      setWorldRimStrength(0.0);
      setWorldTextureAnisotropy(1);
      if (this.petalMesh) this.petalMesh.count = 0;
    } else if (tier === 'medium') {
      setWorldRimStrength(0.16);
      setWorldTextureAnisotropy(2);
      if (this.petalMesh) this.petalMesh.count = Math.min(70, this.maxPetals);
    } else {
      setWorldRimStrength(0.28);
      setWorldTextureAnisotropy(4);
      if (this.petalMesh) this.petalMesh.count = this.maxPetals;
    }
  }

  // ---------------------------------------------------------------------------
  // 1. SPARKLING AMALFI SEA, LAKE COMO & FLORENCE ARNO RIVER
  // ---------------------------------------------------------------------------
  private buildOceanAndWater(): void {
    this.oceanTexture.repeat.set(34, 34);
    const oceanMat = createToonMaterial(0xffffff, { map: this.oceanTexture, noRim: true });
    const oceanGeo = new THREE.PlaneGeometry(1400, 1400);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(0, -1.25, 0);
    oceanMesh.receiveShadow = true;
    this.root.add(oceanMesh);

    // Lake Como deep alpine-cobalt / turquoise shimmering water overlay (SE quadrant x >= 0, z >= 0)
    const lakeTex = createLakeWaterTexture();
    lakeTex.repeat.set(16, 16);
    this.lakeWaterTex = lakeTex;
    const lakeMat = createToonMaterial(0xffffff, { map: lakeTex, noRim: true });
    const lakeGeo = new THREE.PlaneGeometry(720, 720);
    lakeGeo.rotateX(-Math.PI / 2);
    const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
    lakeMesh.position.set(360, -1.19, 360);
    lakeMesh.receiveShadow = true;
    this.root.add(lakeMesh);

    // Florence Arno River sparkling ribbon (x = -258..-232, z = -420..0)
    const arnoTex = lakeTex.clone();
    arnoTex.repeat.set(1.5, 16);
    arnoTex.needsUpdate = true;
    const arnoW = ARNO_RIVER.maxX - ARNO_RIVER.minX;
    const arnoL = ARNO_RIVER.maxZ - ARNO_RIVER.minZ;
    const arnoGeo = new THREE.PlaneGeometry(arnoW, arnoL);
    arnoGeo.rotateX(-Math.PI / 2);
    const arnoMesh = new THREE.Mesh(arnoGeo, createToonMaterial(0xffffff, { map: arnoTex, noRim: true }));
    arnoMesh.position.set(ARNO_RIVER.centerX, -0.22, (ARNO_RIVER.minZ + ARNO_RIVER.maxZ) * 0.5);
    arnoMesh.receiveShadow = true;
    this.root.add(arnoMesh);

    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xf4fcf9,
      transparent: true,
      opacity: 0.78,
    });

    const addFoamStrip = (x: number, z: number, w: number, d: number) => {
      const geo = new THREE.PlaneGeometry(w, d);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, foamMat);
      mesh.position.set(x, -1.14, z);
      mesh.userData.baseX = x;
      mesh.userData.baseZ = z;
      mesh.userData.isHoriz = w > d;
      this.root.add(mesh);
      this.foamMeshes.push(mesh);
    };

    // Amalfi Coast cove surf foam
    addFoamStrip(-170, 316.5, 340, 4.4);
    addFoamStrip(-170, 324, 340, 2.2);
    addFoamStrip(-331.5, 160, 4.4, 320);
    addFoamStrip(-339, 160, 2.2, 320);
    // Lake Como shoreline shimmer
    addFoamStrip(337.5, 170, 2.4, 340);
    addFoamStrip(170, 337.5, 340, 2.4);
  }

  // ---------------------------------------------------------------------------
  // 2. SUNLIT ITALIAN TERRAIN (Rome/Florence, Amalfi Coast, Lake Como Villas)
  // ---------------------------------------------------------------------------
  private buildDistrictTerrain(): void {
    const grassTex = createGrassTexture();
    grassTex.repeat.set(36, 18);
    const grassMat = createToonMaterial(0xffffff, { map: grassTex, noRim: true });

    // North Half Split cleanly around the Arno River so water shines between embankments!
    const westFlW = ARNO_RIVER.minX - (-WORLD_HALF_SIZE - 50);
    const westFlGeo = new THREE.BoxGeometry(westFlW, 1.4, WORLD_HALF_SIZE + 60);
    const westFl = new THREE.Mesh(westFlGeo, grassMat);
    westFl.position.set(ARNO_RIVER.minX - westFlW * 0.5, -1.0, -(WORLD_HALF_SIZE + 60) * 0.5);
    westFl.receiveShadow = true;
    this.root.add(westFl);

    const eastNorthW = (WORLD_HALF_SIZE + 50) - ARNO_RIVER.maxX;
    const eastNorthGeo = new THREE.BoxGeometry(eastNorthW, 1.4, WORLD_HALF_SIZE + 60);
    const eastNorth = new THREE.Mesh(eastNorthGeo, grassMat);
    eastNorth.position.set(ARNO_RIVER.maxX + eastNorthW * 0.5, -1.0, -(WORLD_HALF_SIZE + 60) * 0.5);
    eastNorth.receiveShadow = true;
    this.root.add(eastNorth);

    // Warm sandstone retaining embankments along both sides of the Arno River!
    const seawallTex = createSeawallTexture();
    const seawallMat = createToonMaterial(0xffffff, { map: seawallTex, noRim: true });
    const copingMat = createToonMaterial(0xf2e4c9, { noRim: true });

    for (const bx of [ARNO_RIVER.minX, ARNO_RIVER.maxX]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 420), seawallMat);
      bank.position.set(bx, -0.35, -210);
      bank.receiveShadow = true;
      this.root.add(bank);

      const cope = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 420), copingMat);
      cope.position.set(bx, 0.02, -210);
      cope.receiveShadow = true;
      this.root.add(cope);
    }

    // Amalfi Coast: warm golden cove beach sand (x: -332..0, z: 0..316)
    const sandTex = createSandTexture();
    sandTex.repeat.set(16, 16);
    const sandMat = createToonMaterial(0xffffff, { map: sandTex, noRim: true });
    const sandGeo = new THREE.BoxGeometry(332, 1.4, 316);
    const sandMesh = new THREE.Mesh(sandGeo, sandMat);
    sandMesh.position.set(-166, -1.0, 158);
    sandMesh.receiveShadow = true;
    this.root.add(sandMesh);

    // Inland Amalfi sunlit hillside grass terrace
    const coastGrassTex = createGrassTexture().clone();
    coastGrassTex.repeat.set(14, 14);
    coastGrassTex.needsUpdate = true;
    const coastGrassMat = createToonMaterial(0xf5f0da, { map: coastGrassTex, noRim: true });
    const coastGrassGeo = new THREE.PlaneGeometry(268, 260);
    coastGrassGeo.rotateX(-Math.PI / 2);
    const coastGrass = new THREE.Mesh(coastGrassGeo, coastGrassMat);
    coastGrass.position.set(-134, -0.26, 130);
    coastGrass.receiveShadow = true;
    this.root.add(coastGrass);

    // Sandstone retaining seawall along Amalfi terrace overlooking the beach
    const southWall = new THREE.Mesh(new THREE.BoxGeometry(278, 1.15, 2.0), seawallMat);
    southWall.position.set(-139, 0.25, 279.6);
    southWall.castShadow = true;
    southWall.receiveShadow = true;
    this.root.add(southWall);

    const westWall = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.15, 278), seawallMat);
    westWall.position.set(-284.6, 0.25, 139);
    westWall.castShadow = true;
    westWall.receiveShadow = true;
    this.root.add(westWall);

    // Lake Como: Lush sunlit villa garden lawn + travertine stone promenade edge (x: 0..335, z: 0..335)
    const comoLawnTex = createGrassTexture().clone();
    comoLawnTex.repeat.set(18, 18);
    comoLawnTex.needsUpdate = true;
    const comoLawnMat = createToonMaterial(0xdbe8c4, { map: comoLawnTex, noRim: true });
    const comoSlabGeo = new THREE.BoxGeometry(335, 2.2, 335);
    const comoSlab = new THREE.Mesh(comoSlabGeo, [
      seawallMat,
      seawallMat,
      comoLawnMat,
      comoLawnMat,
      seawallMat,
      seawallMat,
    ]);
    comoSlab.position.set(167.5, -1.38, 167.5);
    comoSlab.receiveShadow = true;
    this.root.add(comoSlab);

    // Lake Como sunlit travertine promenade walkway apron bordering the east & south shores
    const promTex = createConcreteTexture();
    promTex.repeat.set(3, 18);
    const promMat = createToonMaterial(0xffffff, { map: promTex, noRim: true });
    const eastProm = new THREE.Mesh(new THREE.BoxGeometry(28, 0.08, 335), promMat);
    eastProm.position.set(321, -0.25, 167.5);
    eastProm.receiveShadow = true;
    this.root.add(eastProm);

    const southPromTex = promTex.clone();
    southPromTex.repeat.set(18, 3);
    southPromTex.needsUpdate = true;
    const southProm = new THREE.Mesh(new THREE.BoxGeometry(335, 0.08, 28), createToonMaterial(0xffffff, { map: southPromTex, noRim: true }));
    southProm.position.set(167.5, -0.25, 321);
    southProm.receiveShadow = true;
    this.root.add(southProm);

    // Warm cream travertine lakeside coping & classic brass/espresso bollards
    const eastTrim = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.36, 336), copingMat);
    eastTrim.position.set(334.2, -0.14, 168);
    eastTrim.receiveShadow = true;
    this.root.add(eastTrim);

    const southTrim = new THREE.BoxGeometry(336, 0.36, 2.4);
    const southTrimMesh = new THREE.Mesh(southTrim, copingMat);
    southTrimMesh.position.set(168, -0.14, 334.2);
    southTrimMesh.receiveShadow = true;
    this.root.add(southTrimMesh);

    const bollardGeo = new THREE.CylinderGeometry(0.5, 0.72, 1.15, 10);
    const bollardMat = createToonMaterial(0x4a3b30);
    const bollardPositions: Array<[number, number]> = [];
    for (let z = 25; z <= 320; z += 34) bollardPositions.push([331.5, z]);
    for (let x = 25; x <= 320; x += 34) bollardPositions.push([x, 331.5]);

    const bollardInst = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardPositions.length);
    bollardInst.castShadow = true;
    bollardInst.receiveShadow = true;
    bollardPositions.forEach(([bx, bz], i) => {
      this.dummyObj.position.set(bx, 0.38, bz);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      bollardInst.setMatrixAt(i, this.dummyObj.matrix);
    });
    this.root.add(bollardInst);
  }

  // ---------------------------------------------------------------------------
  // 2b. FLORENCE ARNO BRIDGES & ICONIC PONTE VECCHIO (z = -180)!
  // ---------------------------------------------------------------------------
  private buildArnoBridgesAndPonteVecchio(): void {
    const stoneMat = createToonMaterial(0xefe1c8);
    const trimMat = createToonMaterial(0xd8c39f);
    const pastelWallA = createToonMaterial(0xf5d6a6);
    const pastelWallB = createToonMaterial(0xeab598);
    const pastelWallC = createToonMaterial(0xf7ead2);
    const roofMat = createToonMaterial(0xffffff, { map: createTerracottaRoofTexture('#c65d3b') });

    // Low stone parapet walls lining flush bridges at z = -360, -270, -90, 0
    for (const bz of [-360, -270, -90, 0]) {
      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(30, 1.3, 1.4), stoneMat);
        wall.position.set(ARNO_RIVER.centerX, 0.6, bz + side * 14.5);
        wall.castShadow = true;
        wall.receiveShadow = true;
        this.root.add(wall);
      }
    }

    // ICONIC PONTE VECCHIO spanning the Arno River along z = -180 (wide clear road underneath!)
    const pv = LANDMARK_SPOTS.ponteVecchio;
    const g = new THREE.Group();
    g.position.set(pv.x, 0, pv.z);
    this.root.add(g);

    const wallMats = [pastelWallA, pastelWallB, pastelWallC];
    for (const side of [-1, 1]) {
      const sz = side * 15.8;
      // Stone deck apron flanking road
      const apron = new THREE.Mesh(new THREE.BoxGeometry(pv.spanX + 4, 1.1, 4.4), trimMat);
      apron.position.set(0, 0.0, sz);
      apron.receiveShadow = true;
      g.add(apron);

      // 3 overhanging medieval goldsmith shops along each side of Ponte Vecchio!
      for (let i = -1; i <= 1; i++) {
        const shopW = 9.0;
        const shopH = 7.4 + (i === 0 ? 1.4 : 0);
        const shop = new THREE.Mesh(
          new THREE.BoxGeometry(shopW, shopH, 4.4),
          wallMats[Math.abs(i + (side > 0 ? 1 : 0)) % wallMats.length],
        );
        shop.position.set(i * 10.2, shopH * 0.5 + 0.5, sz);
        shop.castShadow = true;
        shop.receiveShadow = true;
        g.add(shop);

        const roof = new THREE.Mesh(new THREE.ConeGeometry(6.6, 2.8, 4), roofMat);
        roof.rotation.y = Math.PI * 0.25;
        roof.scale.set(1.05, 1, 0.55);
        roof.position.set(i * 10.2, shopH + 1.8, sz);
        roof.castShadow = true;
        g.add(roof);
      }

      // Classical sunlit Vasari Corridor archway framing the entrance overhead
      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(28, 1.3, 1.6), stoneMat);
      archBeam.position.set(0, 8.8, sz - side * 2.0);
      g.add(archBeam);
    }

    // Subtle stone arch piers tucked below water level beneath the road
    for (const px of [-9, 9]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 36), trimMat);
      pier.position.set(px, -1.0, 0);
      g.add(pier);
    }
  }

  // ---------------------------------------------------------------------------
  // 2c. LAKE COMO PRE-ALPS MOUNTAIN BACKDROP (Dramatic Horizon Silhouette!)
  // ---------------------------------------------------------------------------
  private buildComoMountains(): void {
    const alpineLowerMat = createToonMaterial(0x6e8fa3, { noRim: true });
    const alpineMidMat = createToonMaterial(0x88a8ba, { noRim: true });
    const snowCapMat = createToonMaterial(0xf5f8fc, { noRim: true });

    const peaks: Array<[number, number, number, number, boolean]> = [
      // [x, z, radius, height, snowCap] framing Lake Como's east & south horizons!
      [485, 85, 76, 82, false],
      [515, 210, 92, 118, true],
      [495, 345, 88, 108, true],
      [430, 445, 84, 96, true],
      [300, 485, 96, 112, true],
      [160, 495, 82, 88, false],
      [45, 470, 68, 66, false],
      // Distant soft Riviera coastal headland hills behind Amalfi
      [-480, 40, 74, 58, false],
      [-495, 195, 82, 64, false],
    ];

    for (let i = 0; i < peaks.length; i++) {
      const [px, pz, rad, h, snow] = peaks[i];
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(rad, h, 7),
        i % 2 === 0 ? alpineLowerMat : alpineMidMat,
      );
      cone.position.set(px, h * 0.5 - 3, pz);
      cone.rotation.y = i * 0.7;
      this.root.add(cone);

      if (snow) {
        const capH = h * 0.34;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.35, capH, 7), snowCapMat);
        cap.position.set(px, h - capH * 0.5 - 2.6, pz);
        cap.rotation.y = i * 0.7;
        this.root.add(cap);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 3. AMALFI CORNICHE WOODEN BOARDWALK PIER
  // ---------------------------------------------------------------------------
  private buildBoardwalkPier(): void {
    const pierX = -180;
    const startZ = 282;
    const endZ = 374;
    const length = endZ - startZ;
    const width = 16;

    const woodMat = createToonMaterial(0xd6aa74);
    const darkWoodMat = createToonMaterial(0x8a5e39);

    const deckGeo = new THREE.BoxGeometry(width, 0.7, length);
    const deck = new THREE.Mesh(deckGeo, woodMat);
    deck.position.set(pierX, -0.05, (startZ + endZ) * 0.5);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.root.add(deck);

    const postGeo = new THREE.CylinderGeometry(0.42, 0.48, 4.2, 8);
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

    const railGeo = new THREE.BoxGeometry(0.35, 0.35, length - 4);
    for (const side of [-1, 1]) {
      const rx = pierX + side * (width * 0.5 - 0.8);
      const rail = new THREE.Mesh(railGeo, darkWoodMat);
      rail.position.set(rx, 1.35, (startZ + endZ) * 0.5);
      this.root.add(rail);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. SUN-BLEACHED WARM TAUPE ASPHALT ROADS & PORTO VECCHIO DRIFT YARDS
  // ---------------------------------------------------------------------------
  private buildRoadsAndPads(map: WorldMapData): void {
    const baseAsphalt = createAsphaltTexture();

    const makeAsphaltMat = (repeatU: number, repeatV: number): THREE.MeshToonMaterial => {
      const tex = baseAsphalt.clone();
      tex.repeat.set(Math.max(1, repeatU), Math.max(1, repeatV));
      tex.needsUpdate = true;
      return createToonMaterial(0xffffff, { map: tex, noRim: true });
    };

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

    for (const r of map.roads) {
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const len = Math.hypot(dx, dz);
      const ux = dx / (len || 1);
      const uz = dz / (len || 1);
      const isHoriz = Math.abs(dz) < 0.01;
      const isVert = Math.abs(dx) < 0.01;

      const touchesPiazza = (px: number, pz: number): boolean =>
        map.roundabouts.some((rb) => Math.hypot(px - rb.x, pz - rb.z) <= rb.outerR + 6);

      // Only extend endpoints that do NOT terminate inside a piazza roundabout!
      const extStart = touchesPiazza(r.x1, r.z1) ? 0 : r.width * 0.5;
      const extEnd = touchesPiazza(r.x2, r.z2) ? 0 : r.width * 0.5;
      const extLen = len + extStart + extEnd;
      const shift = (extEnd - extStart) * 0.5;

      const geo = new THREE.PlaneGeometry(r.width, extLen);
      geo.rotateX(-Math.PI / 2);

      const yOffset = isHoriz ? 0.0 : isVert ? 0.008 : 0.014;
      const mesh = new THREE.Mesh(geo, makeAsphaltMat(r.width / 28, extLen / 28));
      mesh.position.set((r.x1 + r.x2) * 0.5 + ux * shift, yOffset, (r.z1 + r.z2) * 0.5 + uz * shift);
      mesh.rotation.y = Math.atan2(dx, dz);
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
  }

  // ---------------------------------------------------------------------------
  // 5. WEATHERED WARM CORAL-TERRACOTTA DRIFT ZONE STRIPS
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
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          noRim: true,
        });
        const mesh = new THREE.Mesh(ringGeo, mat);
        mesh.position.set(dz.cx, 0.068, dz.cz);
        mesh.receiveShadow = true;
        mesh.renderOrder = 2;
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
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          noRim: true,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set((dz.x1 + dz.x2) * 0.5, 0.068, (dz.z1 + dz.z2) * 0.5);
        mesh.rotation.y = -Math.atan2(dzLen, dx);
        mesh.receiveShadow = true;
        mesh.renderOrder = 2;
        this.root.add(mesh);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 6. WORN CREAM ROAD MARKINGS, CROSSWALKS & ARROWS (#f5ecd9)
  // ---------------------------------------------------------------------------
  private buildRoadMarkings(map: WorldMapData): void {
    const positions: number[] = [];
    const normals: number[] = [];

    const pushQuad = (cx: number, cz: number, w: number, d: number, rotY: number, y = 0.042) => {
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
      for (const i of [0, 2, 1]) {
        positions.push(tr[i][0], y, tr[i][1]);
        normals.push(0, 1, 0);
      }
    };

    for (const r of map.roads) {
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const len = Math.hypot(dx, dz);
      const ux = dx / len;
      const uz = dz / len;
      const rotY = Math.atan2(dx, dz);
      const px = -uz;
      const pz = ux;

      const dashLen = 6.5;
      const gapLen = 7.5;
      for (let t = 14; t < len - 14; t += dashLen + gapLen) {
        const mx = r.x1 + ux * t;
        const mz = r.z1 + uz * t;
        if (Math.hypot(mx - HERO_ROUNDABOUT.x, mz - HERO_ROUNDABOUT.z) < HERO_ROUNDABOUT.outerR + 3) {
          continue;
        }
        pushQuad(mx, mz, 0.55, dashLen, rotY);
      }

      const edgeOffset = r.width * 0.5 - 1.3;
      for (let t = 16; t < len - 16; t += 21.5) {
        const mx = r.x1 + ux * t;
        const mz = r.z1 + uz * t;
        if (Math.hypot(mx - HERO_ROUNDABOUT.x, mz - HERO_ROUNDABOUT.z) < HERO_ROUNDABOUT.outerR + 5) {
          continue;
        }
        pushQuad(mx + px * edgeOffset, mz + pz * edgeOffset, 0.42, 18, rotY);
        pushQuad(mx - px * edgeOffset, mz - pz * edgeOffset, 0.42, 18, rotY);
      }
    }

    for (const rb of map.roundabouts) {
      const laneR = rb.innerR + (rb.outerR - rb.innerR) * 0.48;
      const dashCount = rb.isHero ? 30 : Math.max(18, Math.round(rb.outerR * 0.46));
      for (let i = 0; i < dashCount; i++) {
        const a = (i / dashCount) * Math.PI * 2;
        pushQuad(rb.x + Math.cos(a) * laneR, rb.z + Math.sin(a) * laneR, 0.52, 4.4, -a);
      }
      if (rb.isHero) {
        for (let i = 0; i < 64; i++) {
          const a = (i / 64) * Math.PI * 2;
          if (i % 7 === 0) continue;
          pushQuad(rb.x + Math.cos(a) * 27.6, rb.z + Math.sin(a) * 27.6, 0.36, 2.5, -a);
          pushQuad(rb.x + Math.cos(a) * 28.5, rb.z + Math.sin(a) * 28.5, 0.28, 2.3, -a);
        }
      }
    }

    for (const cw of map.crosswalks) {
      const stripes = Math.max(5, Math.floor(cw.width / 3.4));
      const spacing = cw.width / stripes;
      const c = Math.cos(cw.rotY);
      const s = Math.sin(cw.rotY);
      for (let i = 0; i < stripes; i++) {
        const lx = -cw.width * 0.5 + (i + 0.5) * spacing;
        pushQuad(cw.x + lx * c, cw.z - lx * s, spacing * 0.56, cw.depth, cw.rotY);
      }

      if (cw.hasYieldTeeth && cw.yieldOffsetZ !== undefined) {
        const teeth = 6;
        const tSpan = cw.width * 0.78;
        const tStep = tSpan / teeth;
        for (let i = 0; i < teeth; i++) {
          const lx = -tSpan * 0.5 + (i + 0.5) * tStep;
          const lz = cw.yieldOffsetZ;
          pushTriangle(cw.x + lx * c + lz * s, cw.z - lx * s + lz * c, 1.85, 2.5, cw.rotY);
        }
      }
    }

    const markGeo = new THREE.BufferGeometry();
    markGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    markGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    const markMat = createToonMaterial(0xf5ecd9, {
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const markMesh = new THREE.Mesh(markGeo, markMat);
    markMesh.receiveShadow = true;
    markMesh.renderOrder = 1;
    this.root.add(markMesh);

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
  // 7. ALL 5 GRAND ITALIAN PIAZZAS (Roman Cobblestones & Peach/Cream Apex Curbs!)
  // ---------------------------------------------------------------------------
  private buildAllPiazzas(roundabouts: RoundaboutDef[]): void {
    const cobbleTex = createCobblestoneTexture();
    const peachCurbMat = createToonMaterial(0xf0a27c); // Warm peach (#FFC8A2 family)
    const creamCurbMat = createToonMaterial(0xfaf2e3);
    const swBaseTex = createSidewalkTexture();
    const travertineRimMat = createToonMaterial(0xf3e7cf);
    const travertineStepMat = createToonMaterial(0xe6d4b3);
    const bollardStoneMat = createToonMaterial(0xede0c5);

    for (const rb of roundabouts) {
      const group = new THREE.Group();
      group.position.set(rb.x, 0, rb.z);
      this.root.add(group);

      // Textured Roman "Sampietrini" cobblestone piazza road ring!
      const cTex = cobbleTex.clone();
      const rep = Math.max(4, Math.round(rb.outerR / 10));
      cTex.repeat.set(rep, rep);
      cTex.needsUpdate = true;
      const roadRingGeo = new THREE.RingGeometry(rb.innerR - 0.8, rb.outerR + 0.8, 72);
      roadRingGeo.rotateX(-Math.PI / 2);
      const roadRing = new THREE.Mesh(
        roadRingGeo,
        createToonMaterial(0xffffff, { map: cTex, noRim: true }),
      );
      roadRing.position.y = 0.024;
      roadRing.receiveShadow = true;
      group.add(roadRing);

      // Outer sunlit travertine flagstone collar in 4 curved quarter-arcs
      const swTex = swBaseTex.clone();
      swTex.repeat.set(5, 5);
      swTex.needsUpdate = true;
      const swMat = createToonMaterial(0xffffff, { map: swTex, noRim: true });
      const halfGapRad = Math.min(0.45, Math.asin(Math.min(0.9, 14.5 / rb.outerR)) + 0.03);
      for (let q = 0; q < 4; q++) {
        const startA = q * (Math.PI * 0.5) + halfGapRad;
        const endA = (q + 1) * (Math.PI * 0.5) - halfGapRad;
        if (endA <= startA) continue;
        const arcShape = new THREE.Shape();
        arcShape.absarc(0, 0, rb.outerR + 10.5, startA, endA, false);
        arcShape.absarc(0, 0, rb.outerR, endA, startA, true);
        arcShape.closePath();

        const extrudeGeo = new THREE.ExtrudeGeometry(arcShape, {
          depth: 0.3,
          bevelEnabled: false,
          curveSegments: 20,
        });
        extrudeGeo.rotateX(Math.PI / 2);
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
      }

      // 3D Warm Peach (#f0a27c) & Cream (#faf2e3) Grand Prix Apex Curbs!
      const curbSegs = rb.isHero ? 48 : 36;
      const curbR = rb.innerR - 0.85;
      const arcStep = (Math.PI * 2) / curbSegs;
      const segLen = 2 * curbR * Math.sin(arcStep * 0.5) + 0.14;
      const curbBlockGeo = new THREE.BoxGeometry(1.85, 0.42, segLen);
      const peachInst = new THREE.InstancedMesh(curbBlockGeo, peachCurbMat, Math.ceil(curbSegs / 2));
      const creamInst = new THREE.InstancedMesh(curbBlockGeo, creamCurbMat, Math.floor(curbSegs / 2));
      peachInst.castShadow = true;
      peachInst.receiveShadow = true;
      creamInst.castShadow = true;
      creamInst.receiveShadow = true;

      let pIdx = 0;
      let wIdx = 0;
      for (let i = 0; i < curbSegs; i++) {
        const a = (i + 0.5) * arcStep;
        this.dummyObj.position.set(Math.cos(a) * curbR, 0.21, Math.sin(a) * curbR);
        this.dummyObj.rotation.set(0, -a, 0);
        this.dummyObj.scale.set(1, 1, 1);
        this.dummyObj.updateMatrix();
        if (i % 2 === 0) peachInst.setMatrixAt(pIdx++, this.dummyObj.matrix);
        else creamInst.setMatrixAt(wIdx++, this.dummyObj.matrix);
      }
      group.add(peachInst, creamInst);

      if (rb.theme === 'trevi') {
        // PIAZZA TREVI FOUNTAIN BASIN (Center (0, 0), fits cleanly inside r <= 24.1!)
        const outerRimShape = new THREE.Shape();
        outerRimShape.absarc(0, 0, 24.1, 0, Math.PI * 2, false);
        const outerRimHole = new THREE.Path();
        outerRimHole.absarc(0, 0, 22.2, 0, Math.PI * 2, true);
        outerRimShape.holes.push(outerRimHole);
        const outerRimGeo = new THREE.ExtrudeGeometry(outerRimShape, {
          depth: 0.92,
          bevelEnabled: false,
          curveSegments: 64,
        });
        outerRimGeo.rotateX(Math.PI / 2);
        const outerRimMesh = new THREE.Mesh(outerRimGeo, travertineRimMat);
        outerRimMesh.position.y = 0.92;
        outerRimMesh.castShadow = true;
        outerRimMesh.receiveShadow = true;
        group.add(outerRimMesh);

        const stepShape = new THREE.Shape();
        stepShape.absarc(0, 0, 22.35, 0, Math.PI * 2, false);
        const stepHole = new THREE.Path();
        stepHole.absarc(0, 0, 20.3, 0, Math.PI * 2, true);
        stepShape.holes.push(stepHole);
        const stepGeo = new THREE.ExtrudeGeometry(stepShape, {
          depth: 0.56,
          bevelEnabled: false,
          curveSegments: 60,
        });
        stepGeo.rotateX(Math.PI / 2);
        const stepMesh = new THREE.Mesh(stepGeo, travertineStepMat);
        stepMesh.position.y = 0.56;
        stepMesh.receiveShadow = true;
        group.add(stepMesh);

        // 24 classic short Roman travertine bollards crowning the parapet rim
        const bolGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.95, 10);
        const bolCapGeo = new THREE.SphereGeometry(0.34, 8, 6);
        const bolCount = 24;
        const bolInst = new THREE.InstancedMesh(bolGeo, bollardStoneMat, bolCount);
        const bolCapInst = new THREE.InstancedMesh(bolCapGeo, travertineRimMat, bolCount);
        bolInst.castShadow = true;
        bolInst.receiveShadow = true;
        for (let i = 0; i < bolCount; i++) {
          const a = (i / bolCount) * Math.PI * 2;
          const bx = Math.cos(a) * 23.15;
          const bz = Math.sin(a) * 23.15;
          this.dummyObj.position.set(bx, 1.38, bz);
          this.dummyObj.rotation.set(0, 0, 0);
          this.dummyObj.scale.set(1, 1, 1);
          this.dummyObj.updateMatrix();
          bolInst.setMatrixAt(i, this.dummyObj.matrix);

          this.dummyObj.position.set(bx, 1.88, bz);
          this.dummyObj.updateMatrix();
          bolCapInst.setMatrixAt(i, this.dummyObj.matrix);
        }
        group.add(bolInst, bolCapInst);

        const basinFloor = new THREE.Mesh(
          new THREE.CylinderGeometry(20.5, 20.5, 0.25, 56),
          createToonMaterial(0x88d4d9, { noRim: true }),
        );
        basinFloor.position.y = 0.14;
        basinFloor.receiveShadow = true;
        group.add(basinFloor);

        // 90 glinting golden wishing coins scattered on the southern basin floor
        const coinCount = 90;
        const coinGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.06, 8);
        const coinMat = createGlossyRivieraMaterial(0xffd24a, {
          roughness: 0.2,
          metalness: 0.75,
          emissive: 0xe6a825,
          emissiveIntensity: 0.35,
        });
        this.nightAccentMats.push({ mat: coinMat, dayIntensity: 0.3, nightIntensity: 1.1 });
        const coinInst = new THREE.InstancedMesh(coinGeo, coinMat, coinCount);
        for (let i = 0; i < coinCount; i++) {
          const a = 0.08 + ((i * 2.39996) % (Math.PI - 0.16));
          const r = 4.5 + ((i * 7.31) % 14.5);
          this.dummyObj.position.set(Math.cos(a) * r, 0.3, Math.sin(a) * r);
          this.dummyObj.rotation.set(0, i * 0.7, 0);
          this.dummyObj.scale.setScalar(0.85 + (i % 3) * 0.2);
          this.dummyObj.updateMatrix();
          coinInst.setMatrixAt(i, this.dummyObj.matrix);
        }
        group.add(coinInst);

        const treviWater = createTreviWaterTexture().clone();
        treviWater.repeat.set(2.4, 2.4);
        treviWater.needsUpdate = true;
        this.treviWaterTex = treviWater;

        const poolMat = createToonMaterial(0xffffff, {
          map: treviWater,
          emissive: 0x26b5c2,
          emissiveIntensity: 0.22,
          transparent: true,
          opacity: 0.84,
          noRim: true,
        });
        this.nightAccentMats.push({ mat: poolMat, dayIntensity: 0.2, nightIntensity: 0.85 });
        const poolGeo = new THREE.CircleGeometry(20.45, 56);
        poolGeo.rotateX(-Math.PI / 2);
        const poolMesh = new THREE.Mesh(poolGeo, poolMat);
        poolMesh.position.y = 0.44;
        poolMesh.receiveShadow = true;
        group.add(poolMesh);
      } else {
        // Warm travertine/sandstone raised center plaza plinth for all 4 quadrant piazzas
        const plinth = new THREE.Mesh(
          new THREE.CylinderGeometry(rb.innerR - 1.5, rb.innerR - 1.0, 0.38, 48),
          rb.theme === 'como'
            ? createToonMaterial(0xdbe6c8, { noRim: true })
            : travertineStepMat,
        );
        plinth.position.y = 0.19;
        plinth.receiveShadow = true;
        group.add(plinth);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 9. SUNLIT TRAVERTINE FLAGSTONE SIDEWALKS & CAFÉ PLAZAS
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
  // 10. MEDITERRANEAN STUCCO VILLAS (Terracotta Tile Roofs & Café Awnings!)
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
          emissive: 0xffd98a,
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
        const tex = createTerracottaRoofTexture(hex).clone();
        tex.repeat.set(3, 3);
        tex.needsUpdate = true;
        mat = createToonMaterial(0xffffff, { map: tex });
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

    const flatTerraceMat = createToonMaterial(0xe8d5b3);
    const parapetCapMat = createToonMaterial(0xf5ead5);

    for (const b of buildings) {
      const baseY = b.district === 'coastal' || b.district === 'docks' ? 0 : 0.28;
      const facadeMat = getFacadeMat(b);
      const roofMat = getRoofMat(b.roofColor);

      const bodyGeo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const materials = [
        facadeMat,
        facadeMat,
        b.pitchedRoof ? roofMat : flatTerraceMat,
        flatTerraceMat,
        facadeMat,
        facadeMat,
      ];
      const bodyMesh = new THREE.Mesh(bodyGeo, materials);
      const bodyCenterY = baseY + b.h * 0.5;
      bodyMesh.position.set(b.x, bodyCenterY, b.z);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      this.root.add(bodyMesh);

      const topY = baseY + b.h;

      if (b.pitchedRoof) {
        const roofH = Math.min(5.2, Math.max(2.6, Math.min(b.w, b.d) * 0.24));
        const roofAlongX = b.w >= b.d;
        const span = (roofAlongX ? b.d : b.w) + 1.4;
        const length = (roofAlongX ? b.w : b.d) + 1.4;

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
        // World-scaled UVs for crisp terracotta barrel-tile courses
        const pos = roofGeo.attributes.position;
        const uv = roofGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          uv.setXY(i, pos.getZ(i) / 7.5, Math.hypot(pos.getX(i), pos.getY(i)) / 6.5);
        }
        if (roofAlongX) {
          roofGeo.rotateY(Math.PI * 0.5);
        }
        const roofMesh = new THREE.Mesh(roofGeo, roofMat);
        roofMesh.position.set(b.x, topY, b.z);
        roofMesh.castShadow = true;
        roofMesh.receiveShadow = true;
        this.root.add(roofMesh);
      } else {
        // Warm sunlit sandstone parapet terrace rim
        const rimH = 0.9;
        const rimT = 0.72;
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
        }
      }

      // Striped Riviera café awning (espresso/cream, terracotta/cream, sage/cream!)
      if (b.awningSide && b.awningColor) {
        const awningMat = getAwningMat(b.awningColor);
        const proj = 2.6;
        const drop = 1.15;
        const awningY = baseY + Math.min(4.2, b.h * 0.58);
        const alongX = b.awningSide === 'north' || b.awningSide === 'south';
        const spanLen = (alongX ? b.w : b.d) * 0.78;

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

        const pos = awningGeo.attributes.position;
        const uv = awningGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          uv.setXY(i, (pos.getZ(i) + spanLen * 0.5) / 5.2, pos.getX(i) / proj);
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
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 11. PORTO VECCHIO HARBOR CONTAINERS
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
    }
  }

  // ---------------------------------------------------------------------------
  // 12. MEDITERRANEAN HARBOR CRANES (Porto Vecchio)
  // ---------------------------------------------------------------------------
  private buildCranes(cranes: CraneDef[]): void {
    const darkSteelMat = createToonMaterial(0x4a3b30);
    const cabGlassMat = createToonMaterial(0x529db5);

    for (const cr of cranes) {
      const g = new THREE.Group();
      g.position.set(cr.x, 0, cr.z);
      g.rotation.y = cr.rotY;
      this.root.add(g);

      const paintMat = createToonMaterial(cr.color);

      const legGeo = new THREE.BoxGeometry(1.4, 24, 1.4);
      for (const [lx, lz] of [
        [-4.5, -4.5],
        [4.5, -4.5],
        [-4.5, 4.5],
        [4.5, 4.5],
      ]) {
        const leg = new THREE.Mesh(legGeo, paintMat);
        leg.position.set(lx, 12, lz);
        leg.castShadow = true;
        leg.receiveShadow = true;
        g.add(leg);
      }

      const tieGeo = new THREE.BoxGeometry(10.5, 1.5, 10.5);
      const midTie = new THREE.Mesh(tieGeo, paintMat);
      midTie.position.set(0, 14, 0);
      g.add(midTie);

      const topTie = new THREE.Mesh(tieGeo, paintMat);
      topTie.position.set(0, 23.5, 0);
      g.add(topTie);

      const boomGeo = new THREE.BoxGeometry(4.2, 2.8, 42);
      const boom = new THREE.Mesh(boomGeo, paintMat);
      boom.position.set(0, 25.5, 9);
      boom.castShadow = true;
      g.add(boom);

      const cabGeo = new THREE.BoxGeometry(4.8, 3.4, 4.8);
      const cab = new THREE.Mesh(cabGeo, cabGlassMat);
      cab.position.set(0, 20.5, 6);
      cab.castShadow = true;
      g.add(cab);

      const cableGeo = new THREE.CylinderGeometry(0.18, 0.18, 12, 6);
      const cable = new THREE.Mesh(cableGeo, darkSteelMat);
      cable.position.set(0, 18, 22);
      g.add(cable);

      const hookGeo = new THREE.BoxGeometry(4.4, 1.2, 8.5);
      const hook = new THREE.Mesh(hookGeo, darkSteelMat);
      hook.position.set(0, 12, 22);
      g.add(hook);
    }
  }

  // ---------------------------------------------------------------------------
  // 13. RIVIERA GREENERY: MEDITERRANEAN CYPRESS, LEMON TREES, BOUGAINVILLEA & PALMS!
  // ---------------------------------------------------------------------------
  private buildTrees(map: WorldMapData): void {
    const cypressTrees = map.trees.filter((t) => t.kind === 'cypress');
    const lemonTrees = map.trees.filter((t) => t.kind === 'lemon' || t.kind === 'green');
    const bougTrees = map.trees.filter((t) => t.kind === 'sakura');
    const palmTrees = map.trees.filter((t) => t.kind === 'palm');
    const pineTrees = map.trees.filter((t) => t.kind === 'pine');

    const trunkMat = createToonMaterial(0x704e36);
    const terracottaPlanterMat = createToonMaterial(0xc65d3b);
    const planterGeo = new THREE.CylinderGeometry(1.45, 1.15, 0.72, 10);

    // 1) TALL SLENDER MEDITERRANEAN CYPRESS TREES (iconic vertical spires from mockup!)
    if (cypressTrees.length > 0) {
      const cTrunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 2.4, 7);
      const tier1Geo = new THREE.ConeGeometry(1.55, 6.2, 9);
      const tier2Geo = new THREE.ConeGeometry(1.25, 5.4, 9);
      const tier3Geo = new THREE.ConeGeometry(0.85, 4.0, 9);
      const cypressDarkMat = createToonMaterial(0x3f5e35);
      const cypressLightMat = createToonMaterial(0x527543);

      const tInst = new THREE.InstancedMesh(cTrunkGeo, trunkMat, cypressTrees.length);
      const m1 = new THREE.InstancedMesh(tier1Geo, cypressDarkMat, cypressTrees.length);
      const m2 = new THREE.InstancedMesh(tier2Geo, cypressLightMat, cypressTrees.length);
      const m3 = new THREE.InstancedMesh(tier3Geo, cypressDarkMat, cypressTrees.length);
      tInst.castShadow = true;
      m1.castShadow = true;
      m1.receiveShadow = true;
      m2.castShadow = true;
      m3.castShadow = true;

      const cPlanters = cypressTrees.filter((t) => t.inPlanter);
      const cPlanterInst =
        cPlanters.length > 0
          ? new THREE.InstancedMesh(planterGeo, terracottaPlanterMat, cPlanters.length)
          : null;
      let pi = 0;

      for (let i = 0; i < cypressTrees.length; i++) {
        const t = cypressTrees[i];
        const s = t.scale;
        const yaw = (t.seed * 1.37) % (Math.PI * 2);

        this.dummyObj.position.set(t.x, 1.2 * s, t.z);
        this.dummyObj.rotation.set(0, yaw, 0);
        this.dummyObj.scale.set(s, s, s);
        this.dummyObj.updateMatrix();
        tInst.setMatrixAt(i, this.dummyObj.matrix);

        this.dummyObj.position.set(t.x, 4.5 * s, t.z);
        this.dummyObj.updateMatrix();
        m1.setMatrixAt(i, this.dummyObj.matrix);

        this.dummyObj.position.set(t.x, 7.2 * s, t.z);
        this.dummyObj.updateMatrix();
        m2.setMatrixAt(i, this.dummyObj.matrix);

        this.dummyObj.position.set(t.x, 9.6 * s, t.z);
        this.dummyObj.updateMatrix();
        m3.setMatrixAt(i, this.dummyObj.matrix);

        if (t.inPlanter && cPlanterInst) {
          this.dummyObj.position.set(t.x, 0.58, t.z);
          this.dummyObj.rotation.set(0, 0, 0);
          this.dummyObj.scale.set(1, 1, 1);
          this.dummyObj.updateMatrix();
          cPlanterInst.setMatrixAt(pi++, this.dummyObj.matrix);
        }
      }

      this.root.add(tInst, m1, m2, m3);
      if (cPlanterInst) this.root.add(cPlanterInst);
    }

    // 2) CLUMPY SUNLIT LEMON/CITRUS TREES + MAGENTA BOUGAINVILLEA TREES
    const clumpSpec: Array<{ x: number; y: number; z: number; r: number }> = [
      { x: 0, y: 5.5, z: 0, r: 2.3 },
      { x: 1.5, y: 4.7, z: 0.7, r: 1.7 },
      { x: -1.45, y: 4.8, z: 0.85, r: 1.75 },
      { x: 0.4, y: 4.65, z: -1.6, r: 1.7 },
      { x: -1.1, y: 5.0, z: -1.05, r: 1.55 },
      { x: 1.15, y: 5.2, z: -0.85, r: 1.45 },
    ];
    const trunkGeo = new THREE.CylinderGeometry(0.34, 0.56, 4.2, 8);
    const clumpGeo = new THREE.IcosahedronGeometry(1, 2);
    const lemonFruitGeo = new THREE.SphereGeometry(0.24, 6, 5);
    const lemonFruitMat = createToonMaterial(0xf7ce42, {
      emissive: 0xe6a820,
      emissiveIntensity: 0.08,
    });

    const buildClumpyGroup = (
      list: typeof lemonTrees,
      canopyHex: number,
      withLemons: boolean,
    ) => {
      if (list.length === 0) return;

      const canopyMat = createToonMaterial(canopyHex);
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
      trunkInst.castShadow = true;
      trunkInst.receiveShadow = true;

      const planterList = list.filter((t) => t.inPlanter);
      const planterInst =
        planterList.length > 0
          ? new THREE.InstancedMesh(planterGeo, terracottaPlanterMat, planterList.length)
          : null;
      if (planterInst) {
        planterInst.castShadow = true;
        planterInst.receiveShadow = true;
      }

      const canopyInst = new THREE.InstancedMesh(clumpGeo, canopyMat, list.length * clumpSpec.length);
      canopyInst.castShadow = true;
      canopyInst.receiveShadow = true;

      const fruitOffsets: Array<[number, number, number]> = [
        [1.9, 5.1, 1.2],
        [-1.8, 5.2, 1.3],
        [0.6, 6.2, -1.7],
        [-1.3, 4.5, -1.5],
        [1.5, 4.4, -1.2],
      ];
      const lemonInst = withLemons
        ? new THREE.InstancedMesh(lemonFruitGeo, lemonFruitMat, list.length * fruitOffsets.length)
        : null;

      let cIdx = 0;
      let pIdx = 0;
      let fIdx = 0;

      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const s = t.scale;
        const yaw = (t.seed * 1.618) % (Math.PI * 2);
        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);

        this.dummyObj.position.set(t.x, 2.1 * s, t.z);
        this.dummyObj.rotation.set(0, yaw, 0);
        this.dummyObj.scale.set(s, s, s);
        this.dummyObj.updateMatrix();
        trunkInst.setMatrixAt(i, this.dummyObj.matrix);

        if (t.inPlanter && planterInst) {
          this.dummyObj.position.set(t.x, 0.58, t.z);
          this.dummyObj.rotation.set(0, 0, 0);
          this.dummyObj.scale.set(1, 1, 1);
          this.dummyObj.updateMatrix();
          planterInst.setMatrixAt(pIdx++, this.dummyObj.matrix);
        }

        for (const cl of clumpSpec) {
          const rx = cl.x * cy - cl.z * sy;
          const rz = cl.x * sy + cl.z * cy;
          const cr = cl.r * s;
          this.dummyObj.position.set(t.x + rx * s, cl.y * s, t.z + rz * s);
          this.dummyObj.rotation.set(0, yaw, 0);
          this.dummyObj.scale.set(cr, cr * 0.88, cr);
          this.dummyObj.updateMatrix();
          canopyInst.setMatrixAt(cIdx++, this.dummyObj.matrix);
        }

        if (lemonInst) {
          for (const [fx, fy, fz] of fruitOffsets) {
            const rx = fx * cy - fz * sy;
            const rz = fx * sy + fz * cy;
            this.dummyObj.position.set(t.x + rx * s, fy * s, t.z + rz * s);
            this.dummyObj.rotation.set(0, 0, 0);
            this.dummyObj.scale.setScalar(s);
            this.dummyObj.updateMatrix();
            lemonInst.setMatrixAt(fIdx++, this.dummyObj.matrix);
          }
        }
      }

      this.root.add(trunkInst, canopyInst);
      if (planterInst) this.root.add(planterInst);
      if (lemonInst) this.root.add(lemonInst);
    };

    // Sunlit Mediterranean citrus / lemon trees (lush olive-green + bright yellow lemons!)
    buildClumpyGroup(lemonTrees, 0x5d8c42, true);
    // Light-pink Italian blossom tree tops (Wave 2 user preference!)
    buildClumpyGroup(bougTrees, 0xf7bfd1, false);

    // 2b) ICONIC ROMAN UMBRELLA PINES (tall reddish-brown trunk + wide flat-domed canopy!)
    if (pineTrees.length > 0) {
      const pTrunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 8.4, 8);
      const pTrunkMat = createToonMaterial(0x8a5b3e);
      const pCrownGeo = new THREE.SphereGeometry(3.8, 12, 8);
      pCrownGeo.scale(1.25, 0.42, 1.25);
      const pCrownMat = createToonMaterial(0x4b7444);

      const ptInst = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, pineTrees.length);
      const pcInst = new THREE.InstancedMesh(pCrownGeo, pCrownMat, pineTrees.length);
      ptInst.castShadow = true;
      pcInst.castShadow = true;
      pcInst.receiveShadow = true;

      const pPlanters = pineTrees.filter((t) => t.inPlanter);
      const pPlanterInst =
        pPlanters.length > 0
          ? new THREE.InstancedMesh(planterGeo, terracottaPlanterMat, pPlanters.length)
          : null;
      let ppIdx = 0;

      for (let i = 0; i < pineTrees.length; i++) {
        const t = pineTrees[i];
        const s = t.scale;
        const yaw = (t.seed * 1.19) % (Math.PI * 2);

        this.dummyObj.position.set(t.x, 4.2 * s, t.z);
        this.dummyObj.rotation.set(0, yaw, 0);
        this.dummyObj.scale.set(s, s, s);
        this.dummyObj.updateMatrix();
        ptInst.setMatrixAt(i, this.dummyObj.matrix);

        this.dummyObj.position.set(t.x, 8.8 * s, t.z);
        this.dummyObj.updateMatrix();
        pcInst.setMatrixAt(i, this.dummyObj.matrix);

        if (t.inPlanter && pPlanterInst) {
          this.dummyObj.position.set(t.x, 0.58, t.z);
          this.dummyObj.rotation.set(0, 0, 0);
          this.dummyObj.scale.set(1, 1, 1);
          this.dummyObj.updateMatrix();
          pPlanterInst.setMatrixAt(ppIdx++, this.dummyObj.matrix);
        }
      }
      this.root.add(ptInst, pcInst);
      if (pPlanterInst) this.root.add(pPlanterInst);
    }

    // 3) COASTAL MEDITERRANEAN PALM TREES (smooth curved trunks, zero black outlines!)
    if (palmTrees.length > 0) {
      const segsPerTrunk = 4;
      const frondsPerPalm = 6;
      const palmTrunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.5, 8);
      const palmTrunkMat = createToonMaterial(0xa87d52);
      const frondGeo = new THREE.ConeGeometry(0.95, 4.6, 6);
      frondGeo.scale(1.0, 1.0, 0.28);
      frondGeo.rotateX(Math.PI * 0.5);
      frondGeo.translate(0, 0, 2.2);
      const frondMat = createToonMaterial(0x5b8f48);

      const pTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmTrees.length * segsPerTrunk);
      pTrunkInst.castShadow = true;
      const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmTrees.length * frondsPerPalm);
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
          pTrunkInst.setMatrixAt(ti++, this.dummyObj.matrix);

          cx = nx;
          cy = ny;
          cz = nz;
        }

        for (let f = 0; f < frondsPerPalm; f++) {
          const fa = (f / frondsPerPalm) * Math.PI * 2 + leanDir;
          this.dummyObj.position.set(cx, cy, cz);
          this.dummyObj.rotation.set(0.32, fa, 0);
          this.dummyObj.scale.set(s, s, s);
          this.dummyObj.updateMatrix();
          frondInst.setMatrixAt(fi++, this.dummyObj.matrix);
        }
      }
      this.root.add(pTrunkInst, frondInst);
    }
  }

  // ---------------------------------------------------------------------------
  // 14. CLASSIC RIVIERA CAST-IRON STREETLAMPS & AMBER NIGHT LIGHT POOLS
  // ---------------------------------------------------------------------------
  private buildStreetLamps(map: WorldMapData): void {
    const lamps = map.streetLamps;
    if (lamps.length === 0) return;

    const poleMat = createToonMaterial(0x3f3229); // Warm cast-iron espresso bronze
    const bulbMat = createToonMaterial(0xfff3d4, { emissive: 0xffd782, emissiveIntensity: 0.35 });
    this.lampBulbMat = bulbMat;
    const goldBannerMat = createToonMaterial(0xe6a82e, { side: THREE.DoubleSide });
    const coralBannerMat = createToonMaterial(0xd9534f, { side: THREE.DoubleSide });

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.24, 7.2, 8);
    const armGeo = new THREE.BoxGeometry(0.18, 0.18, 1.8);
    const globeGeo = new THREE.SphereGeometry(0.46, 10, 8);
    const bannerGeo = new THREE.BoxGeometry(0.1, 1.85, 0.95);

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lamps.length);
    const armInst = new THREE.InstancedMesh(armGeo, poleMat, lamps.length);
    const headInst = new THREE.InstancedMesh(globeGeo, bulbMat, lamps.length);
    poleInst.castShadow = true;

    // 64 instanced warm amber ground light pools (active at Sunset & Night, 0 PointLights!)
    const poolGeo = new THREE.PlaneGeometry(14, 14);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({
      map: createSoftGlowDiscTexture(),
      color: 0xffd584,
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

    const goldBanners = lamps.filter((l) => l.hasBanner && l.bannerColor !== '#d9534f');
    const coralBanners = lamps.filter((l) => l.hasBanner && l.bannerColor === '#d9534f');
    const goldInst =
      goldBanners.length > 0 ? new THREE.InstancedMesh(bannerGeo, goldBannerMat, goldBanners.length) : null;
    const coralInst =
      coralBanners.length > 0 ? new THREE.InstancedMesh(bannerGeo, coralBannerMat, coralBanners.length) : null;

    let gi = 0;
    let ci = 0;
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      const sinR = Math.sin(l.rotY);
      const cosR = Math.cos(l.rotY);

      this.dummyObj.position.set(l.x, 3.6, l.z);
      this.dummyObj.rotation.set(0, l.rotY, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      poleInst.setMatrixAt(i, this.dummyObj.matrix);

      this.dummyObj.position.set(l.x + sinR * 0.85, 7.15, l.z + cosR * 0.85);
      this.dummyObj.rotation.set(0, l.rotY, 0);
      this.dummyObj.updateMatrix();
      armInst.setMatrixAt(i, this.dummyObj.matrix);

      this.dummyObj.position.set(l.x + sinR * 1.65, 7.25, l.z + cosR * 1.65);
      this.dummyObj.updateMatrix();
      headInst.setMatrixAt(i, this.dummyObj.matrix);

      this.dummyObj.position.set(l.x + sinR * 2.1, 0.08, l.z + cosR * 2.1);
      this.dummyObj.rotation.set(0, 0, 0);
      this.dummyObj.scale.set(1, 1, 1);
      this.dummyObj.updateMatrix();
      poolInst.setMatrixAt(i, this.dummyObj.matrix);

      if (l.hasBanner) {
        this.dummyObj.position.set(l.x + sinR * 0.65, 5.0, l.z + cosR * 0.65);
        this.dummyObj.rotation.set(0, l.rotY, 0);
        this.dummyObj.updateMatrix();
        if (l.bannerColor === '#d9534f' && coralInst) {
          coralInst.setMatrixAt(ci++, this.dummyObj.matrix);
        } else if (goldInst) {
          goldInst.setMatrixAt(gi++, this.dummyObj.matrix);
        }
      }
    }

    this.root.add(poleInst, armInst, headInst, poolInst);
    if (goldInst) this.root.add(goldInst);
    if (coralInst) this.root.add(coralInst);
  }

  // ---------------------------------------------------------------------------
  // 15. SUNLIT COASTAL LIMESTONE BOULDERS, CAFÉ PARASOLS & BEACH UMBRELLAS!
  // ---------------------------------------------------------------------------
  private buildCoastalRocksAndCafes(): void {
    // Sunlit coastal limestone rocks nestled in the shallow turquoise coves (like mockup_solar_riviera!)
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const rockLightMat = createToonMaterial(0xdec59d);
    const rockWarmMat = createToonMaterial(0xc8aa80);
    const rockFoamMat = new THREE.MeshBasicMaterial({
      color: 0xf6fdfb,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const ringGeo = new THREE.RingGeometry(0.95, 1.38, 16);
    ringGeo.rotateX(-Math.PI / 2);

    const boulderSpots: Array<[number, number, number, number]> = [
      // South cove turquoise shallows (z = 318..342)
      [-265, 322, 5.5, 3.4],
      [-245, 330, 3.8, 2.2],
      [-224, 320, 4.8, 3.0],
      [-152, 324, 5.2, 3.2],
      [-132, 334, 3.6, 2.1],
      [-98, 321, 6.0, 3.8],
      [-74, 332, 4.2, 2.5],
      [-42, 322, 5.0, 3.0],
      [-18, 330, 3.8, 2.2],
      // West cove turquoise shallows (x = -335..-356)
      [-338, 52, 5.0, 3.0],
      [-348, 86, 4.2, 2.6],
      [-337, 134, 5.8, 3.5],
      [-346, 176, 4.0, 2.3],
      [-338, 232, 5.4, 3.2],
      [-348, 274, 4.5, 2.8],
      [-336, 304, 6.2, 3.8],
    ];

    for (let i = 0; i < boulderSpots.length; i++) {
      const [rx, rz, rad, h] = boulderSpots[i];
      const rock = new THREE.Mesh(rockGeo, i % 2 === 0 ? rockLightMat : rockWarmMat);
      rock.position.set(rx, -1.0 + h * 0.38, rz);
      rock.scale.set(rad, h, rad * (0.8 + (i % 3) * 0.14));
      rock.rotation.set(i * 0.5, i * 1.1, i * 0.3);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.root.add(rock);

      // Gentle seafoam collar around each rock in the water!
      const foam = new THREE.Mesh(ringGeo, rockFoamMat);
      foam.position.set(rx, -1.14, rz);
      foam.scale.setScalar(rad * 1.05);
      this.root.add(foam);
    }

    // Sunlit Riviera cream, apricot & aqua parasols (both on Cove Beach AND Piazza café terraces!)
    const umbrellaSpots: Array<[number, number, number, number]> = [
      // Amalfi Corniche Beach parasols
      [-232, 304, 0, 0xf7eedc],
      [-198, 303, 0, 0x45b8c4],
      [-156, 304, 0, 0xe89b68],
      [-124, 305, 0, 0xf7eedc],
      [-88, 303, 0, 0xd96148],
      [-52, 305, 0, 0x45b8c4],
      [-316, 78, 0, 0xf5c85c],
      [-317, 140, 0, 0xf7eedc],
      [-315, 200, 0, 0x45b8c4],
      [-316, 260, 0, 0xe89b68],
      // Piazza del Sole sidewalk café parasols right beside spawn boulevard!
      [34, -203, 0.28, 0xf7eedc],
      [62, -203, 0.28, 0xe89b68],
      [94, -203, 0.28, 0xf7eedc],
      [34, -157, 0.28, 0xf7eedc],
      [68, -157, 0.28, 0xe89b68],
    ];

    const poleGeo = new THREE.CylinderGeometry(0.09, 0.09, 3.2, 7);
    const poleMat = createToonMaterial(0x6e4f36);
    const canopyGeo = new THREE.ConeGeometry(2.45, 0.95, 10);

    for (const [ux, uz, baseY, col] of umbrellaSpots) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(ux, baseY + 1.5, uz);
      pole.castShadow = true;
      this.root.add(pole);

      const canopy = new THREE.Mesh(canopyGeo, createToonMaterial(col));
      canopy.position.set(ux, baseY + 3.05, uz);
      canopy.castShadow = true;
      this.root.add(canopy);

      // Add sunlit espresso café table & twin bistro chairs beneath Piazza Trevi sidewalk parasols!
      if (baseY > 0.1) {
        const tableTop = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 0.95, 0.12, 10),
          createToonMaterial(0xf7eedc),
        );
        tableTop.position.set(ux, baseY + 1.05, uz);
        tableTop.castShadow = true;
        this.root.add(tableTop);

        const chairGeo = new THREE.CylinderGeometry(0.32, 0.3, 0.65, 8);
        const chairMat = createToonMaterial(0x6e4e35);
        for (const cxOff of [-1.2, 1.2]) {
          const ch = new THREE.Mesh(chairGeo, chairMat);
          ch.position.set(ux + cxOff, baseY + 0.34, uz + 0.35);
          ch.castShadow = true;
          this.root.add(ch);
        }
      }
    }

    // Decorative vintage Italian scooters (Vespa-style!) parked on Piazza Trevi outer sidewalks!
    const rcx = HERO_ROUNDABOUT.x;
    const rcz = HERO_ROUNDABOUT.z;
    const scooterSpecs: Array<{ x: number; z: number; rotY: number; color: number }> = [
      { x: rcx - 50, z: rcz + 48, rotY: 0.7, color: 0x45b8a8 }, // Mediterranean Mint
      { x: rcx - 47, z: rcz + 51, rotY: 0.55, color: 0xd9534f }, // Italian Coral Red
      { x: rcx + 49, z: rcz + 49, rotY: -0.8, color: 0xf2c24f }, // Lemon Gelato
      { x: rcx + 51, z: rcz - 47, rotY: -2.2, color: 0x2463a8 }, // Riviera Cobalt
      { x: 52, z: -201.5, rotY: 1.4, color: 0xf7eedc }, // Cream Café Vespa
      { x: 88, z: -158.5, rotY: -1.6, color: 0xd9534f }, // Coral Café Vespa
    ];
    const seatMat = createToonMaterial(0x5a3d2b);
    const wheelMat = createToonMaterial(0x2e2824);
    const chromeMat = createGlossyRivieraMaterial(0xf0ece2, { roughness: 0.22, metalness: 0.65 });

    for (const sc of scooterSpecs) {
      const sg = new THREE.Group();
      sg.position.set(sc.x, 0.3, sc.z);
      sg.rotation.y = sc.rotY;
      this.root.add(sg);

      const paintMat = createGlossyRivieraMaterial(sc.color, { roughness: 0.28, metalness: 0.2 });
      // Rounded scooter rear cowling + foot deck + front leg shield
      const rear = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.95), paintMat);
      rear.position.set(0, 0.54, -0.35);
      rear.castShadow = true;
      sg.add(rear);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.72), paintMat);
      deck.position.set(0, 0.3, 0.22);
      sg.add(deck);

      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.85, 0.22), paintMat);
      shield.position.set(0, 0.76, 0.62);
      shield.rotation.x = -0.22;
      shield.castShadow = true;
      sg.add(shield);

      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.68), seatMat);
      seat.position.set(0, 0.86, -0.32);
      sg.add(seat);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.12), chromeMat);
      handle.position.set(0, 1.24, 0.54);
      sg.add(handle);

      const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.14, 10);
      wGeo.rotateZ(Math.PI * 0.5);
      for (const wz of [-0.55, 0.62]) {
        const w = new THREE.Mesh(wGeo, wheelMat);
        w.position.set(0, 0.24, wz);
        sg.add(w);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 16. DRIFTING BOUGAINVILLEA PETALS IN PIAZZA DEL SOLE
  // ---------------------------------------------------------------------------
  private buildBougainvilleaPetals(): void {
    const count = 140;
    this.maxPetals = count;
    const petalGeo = new THREE.PlaneGeometry(0.46, 0.32);
    const petalMat = new THREE.MeshBasicMaterial({
      color: 0xf7b8cd,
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
  // 17. GRAND PRIX STUNT JUMP RAMPS (Coral/Cream Rails & Sunlit Gold Chevrons!)
  // ---------------------------------------------------------------------------
  private buildJumpRamps(ramps: JumpRamp[]): void {
    if (ramps.length === 0) return;

    const sideMat = createToonMaterial(0xffffff, { map: createSeawallTexture() });
    const backMat = createToonMaterial(0x5e4a3a);
    const deckMat = createToonMaterial(0xffffff, {
      map: createJumpRampDeckTexture(),
      emissive: 0xf5c249,
      emissiveIntensity: 0.1,
    });
    this.nightAccentMats.push({ mat: deckMat, dayIntensity: 0.08, nightIntensity: 0.42 });

    const lipGlowMat = createToonMaterial(0xf5c249, {
      emissive: 0xf5c249,
      emissiveIntensity: 0.38,
    });
    this.nightAccentMats.push({ mat: lipGlowMat, dayIntensity: 0.32, nightIntensity: 1.25 });

    const chevronMat = new THREE.MeshBasicMaterial({
      map: createRampApproachChevronTexture(),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.rampChevronMat = chevronMat;

    for (const ramp of ramps) {
      const g = new THREE.Group();
      g.position.set(ramp.x, 0, ramp.z);
      g.rotation.y = ramp.heading;
      this.root.add(g);

      const halfLen = ramp.length * 0.5;
      const rampH = Math.min(
        2.6,
        Math.max(1.85, ramp.length * Math.tan((ramp.launchAngleDeg * Math.PI) / 180) * 0.46),
      );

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
      wedgeGeo.rotateY(-Math.PI * 0.5);

      const wedgeMesh = new THREE.Mesh(wedgeGeo, [sideMat, backMat]);
      wedgeMesh.castShadow = true;
      wedgeMesh.receiveShadow = true;
      g.add(wedgeMesh);

      const rise = rampH - 0.06;
      const slopeLen = Math.hypot(ramp.length, rise);
      const slopeAngle = Math.atan2(rise, ramp.length);
      const deckGeo = new THREE.PlaneGeometry(ramp.width - 0.14, slopeLen);
      deckGeo.rotateX(-Math.PI * 0.5);
      deckGeo.rotateY(Math.PI);
      deckGeo.rotateX(-slopeAngle);
      const deckMesh = new THREE.Mesh(deckGeo, deckMat);
      deckMesh.position.set(0, (rampH + 0.06) * 0.5 + 0.04, 0);
      deckMesh.receiveShadow = true;
      g.add(deckMesh);

      const lipGeo = new THREE.BoxGeometry(ramp.width + 0.25, 0.26, 0.42);
      const lipMesh = new THREE.Mesh(lipGeo, lipGlowMat);
      lipMesh.position.set(0, rampH - 0.05, halfLen - 0.12);
      g.add(lipMesh);

      const chevGeo = new THREE.PlaneGeometry(ramp.width * 0.86, 11.5);
      chevGeo.rotateX(-Math.PI / 2);
      chevGeo.rotateY(Math.PI);
      const chevMesh = new THREE.Mesh(chevGeo, chevronMat);
      chevMesh.position.set(0, 0.052, -halfLen - 6.8);
      chevMesh.renderOrder = 2;
      g.add(chevMesh);
    }
  }

  // ---------------------------------------------------------------------------
  // 18. 4 ICONIC SOLAR RIVIERA DISTRICT LANDMARKS (Zero Collider Changes!)
  // ---------------------------------------------------------------------------
  private buildLandmarks(): void {
    this.buildTriumphalArch();
    this.buildTreviFountain();
    this.buildRomeColosseum();
    this.buildFlorenceDuomo();
    this.buildAmalfiBelvedere();
    this.buildComoPavilionAndBoats();
    this.buildRivieraLighthouseAndPergola();
    this.buildRivieraYachtCoaster();
  }

  /**
   * Villa Quarter Landmark: Sunlit Grand Hotel Riviera & Campanile Bell Tower
   * with Terracotta Cupola & 4 Warm Glowing Golden Clockfaces at (-46.5, -134)!
   */
  private buildGrandHotelCampanile(): void {
    const st = LANDMARK_SPOTS.syndicateTower;
    const baseY = 0.28;
    const g = new THREE.Group();
    g.position.set(st.x, baseY, st.z);
    this.root.add(g);

    const facadeTex = createWindowFacadeTexture('#f5e6ca', 'townhome', 4);
    const glowMap = createNightWindowGlowMap('townhome', 4);
    const hotelWallMat = createToonMaterial(0xffffff, {
      map: facadeTex,
      emissive: 0xffd98a,
      emissiveMap: glowMap,
      emissiveIntensity: 0,
    });
    this.nightFacadeMats.push(hotelWallMat);

    const sandstoneMat = createToonMaterial(0xefdcb8);
    const corniceMat = createToonMaterial(0xf7eedc);
    const terracottaTex = createTerracottaRoofTexture('#c65d3b').clone();
    terracottaTex.repeat.set(3, 2);
    terracottaTex.needsUpdate = true;
    const terracottaMat = createToonMaterial(0xffffff, { map: terracottaTex });
    const goldMat = createGlossyRivieraMaterial(0xf0b83a, {
      roughness: 0.25,
      metalness: 0.65,
      emissive: 0xe6a022,
      emissiveIntensity: 0.25,
    });
    this.nightAccentMats.push({ mat: goldMat, dayIntensity: 0.2, nightIntensity: 0.95 });

    // Grand Hotel Mediterranean Podium (30x30, height 12)
    const podiumGeo = new THREE.BoxGeometry(30, 12, 30);
    const podium = new THREE.Mesh(podiumGeo, [
      hotelWallMat,
      hotelWallMat,
      sandstoneMat,
      sandstoneMat,
      hotelWallMat,
      hotelWallMat,
    ]);
    podium.position.y = 6;
    podium.castShadow = true;
    podium.receiveShadow = true;
    g.add(podium);

    // Terracotta hip skirt framing the hotel podium roof
    const skirtGeo = new THREE.CylinderGeometry(13.5, 22.5, 4.2, 4);
    skirtGeo.rotateY(Math.PI * 0.25);
    const skirt = new THREE.Mesh(skirtGeo, terracottaMat);
    skirt.position.y = 14.0;
    skirt.castShadow = true;
    g.add(skirt);

    // Tall Sunlit Sandstone Campanile Bell Tower shaft (14x14, y = 14..38)
    const shaftGeo = new THREE.BoxGeometry(14, 24, 14);
    const shaft = new THREE.Mesh(shaftGeo, [
      hotelWallMat,
      hotelWallMat,
      corniceMat,
      corniceMat,
      hotelWallMat,
      hotelWallMat,
    ]);
    shaft.position.y = 26;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);

    // Molded cream cornice collar beneath the clock chamber
    const collarGeo = new THREE.BoxGeometry(16, 1.4, 16);
    const collar = new THREE.Mesh(collarGeo, corniceMat);
    collar.position.y = 37.8;
    collar.castShadow = true;
    g.add(collar);

    // Belfry clock chamber (12.5x12.5, y = 38.5..46)
    const belfryGeo = new THREE.BoxGeometry(12.5, 7.5, 12.5);
    const belfry = new THREE.Mesh(belfryGeo, sandstoneMat);
    belfry.position.y = 42.2;
    belfry.castShadow = true;
    g.add(belfry);

    // 4 Warm Glowing Vintage Gold Clockfaces (N/S/E/W sides of the Bell Tower!)
    const clockMat = createToonMaterial(0xffffff, {
      map: createClockfaceTexture(),
      emissive: 0xffe4a0,
      emissiveIntensity: 0.25,
      transparent: true,
      alphaTest: 0.1,
    });
    this.nightAccentMats.push({ mat: clockMat, dayIntensity: 0.2, nightIntensity: 1.3 });
    const clockGeo = new THREE.PlaneGeometry(6.4, 6.4);
    const clockSides: Array<[number, number, number]> = [
      [0, 6.38, 0],
      [0, -6.38, Math.PI],
      [6.38, 0, Math.PI * 0.5],
      [-6.38, 0, -Math.PI * 0.5],
    ];
    for (const [cx, cz, ry] of clockSides) {
      const clock = new THREE.Mesh(clockGeo, clockMat);
      clock.position.set(cx, 42.2, cz);
      clock.rotation.y = ry;
      g.add(clock);
    }

    // Terracotta Tiled Mediterranean Cupola Dome + Golden Sun Finial!
    const cupolaGeo = new THREE.SphereGeometry(6.6, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const cupola = new THREE.Mesh(cupolaGeo, terracottaMat);
    cupola.position.y = 45.6;
    cupola.castShadow = true;
    g.add(cupola);

    const spireGeo = new THREE.CylinderGeometry(0.18, 0.55, 5.5, 8);
    const spire = new THREE.Mesh(spireGeo, goldMat);
    spire.position.y = 53.6;
    g.add(spire);

    const beaconGeo = new THREE.SphereGeometry(0.75, 10, 8);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffd25a });
    this.towerBeaconMat = beaconMat;
    const orb = new THREE.Mesh(beaconGeo, beaconMat);
    orb.position.y = 56.5;
    g.add(orb);
  }

  /**
   * Piazza del Sole Landmark #1: Classic Sunlit Sandstone Triumphal Arch spanning the
   * main boulevard at (116, -180)! Exact same sidewalk pillar footprint (z = -196.4 & -163.6).
   */
  private buildTriumphalArch(): void {
    const tg = LANDMARK_SPOTS.toriiGate;
    const g = new THREE.Group();
    g.position.set(tg.x, 0, tg.z);
    g.rotation.y = Math.PI * 0.5;
    this.root.add(g);

    const stoneMat = createToonMaterial(0xf0dfc0);
    const creamTrimMat = createToonMaterial(0xf8f0df);
    const terracottaMat = createToonMaterial(0xc65d3b);
    const goldMat = createGlossyRivieraMaterial(0xe8ad32, {
      roughness: 0.25,
      metalness: 0.65,
      emissive: 0xe6a022,
      emissiveIntensity: 0.22,
    });
    const lanternMat = createToonMaterial(0xfff0c8, {
      emissive: 0xffc864,
      emissiveIntensity: 0.55,
    });
    this.nightAccentMats.push(
      { mat: goldMat, dayIntensity: 0.18, nightIntensity: 0.9 },
      { mat: lanternMat, dayIntensity: 0.45, nightIntensity: 1.8 },
    );

    const spanZ = tg.pillarOffsetZ * 2;

    // Twin classical sandstone piers on sidewalks
    const plinthGeo = new THREE.BoxGeometry(2.6, 2.0, 2.8);
    const pierGeo = new THREE.BoxGeometry(2.1, 10.6, 2.2);
    const capGeo = new THREE.BoxGeometry(2.8, 0.9, 2.9);
    for (const side of [-1, 1]) {
      const pz = side * tg.pillarOffsetZ;
      const plinth = new THREE.Mesh(plinthGeo, creamTrimMat);
      plinth.position.set(0, 1.0, pz);
      plinth.castShadow = true;
      g.add(plinth);

      const pier = new THREE.Mesh(pierGeo, stoneMat);
      pier.position.set(0, 6.8, pz);
      pier.castShadow = true;
      g.add(pier);

      const cap = new THREE.Mesh(capGeo, creamTrimMat);
      cap.position.set(0, 12.2, pz);
      g.add(cap);
    }

    // Classical entablature architrave & attic frieze overhead at y = 11.4..14.6!
    const beamGeo = new THREE.BoxGeometry(2.4, 2.4, spanZ + 3.8);
    const beam = new THREE.Mesh(beamGeo, stoneMat);
    beam.position.set(0, 12.8, 0);
    beam.castShadow = true;
    g.add(beam);

    const corniceGeo = new THREE.BoxGeometry(3.1, 0.75, spanZ + 5.2);
    const cornice = new THREE.Mesh(corniceGeo, creamTrimMat);
    cornice.position.set(0, 14.3, 0);
    cornice.castShadow = true;
    g.add(cornice);

    // Subtle terracotta crown pediment at center top
    const pedGeo = new THREE.BoxGeometry(2.6, 1.3, 14);
    const ped = new THREE.Mesh(pedGeo, terracottaMat);
    ped.position.set(0, 15.1, 0);
    g.add(ped);

    // Burnished Gold Grand Prix Sun Medallion on center arch!
    const crestGeo = new THREE.CylinderGeometry(1.55, 1.55, 2.65, 16);
    crestGeo.rotateZ(Math.PI * 0.5);
    const crest = new THREE.Mesh(crestGeo, goldMat);
    crest.position.set(0, 12.8, 0);
    g.add(crest);

    // Warm hanging wrought-iron amber globe lanterns beneath the arch
    const globeGeo = new THREE.SphereGeometry(0.5, 10, 8);
    for (const lz of [-11, -5.5, 5.5, 11]) {
      const lant = new THREE.Mesh(globeGeo, lanternMat);
      lant.position.set(0, 10.9, lz);
      g.add(lant);
    }
  }

  /**
   * Piazza Trevi Centerpiece: Monumental Roman Baroque TREVI FOUNTAIN at (180, -180)!
   * Fits cleanly inside innerR = 26 (all structures strictly inside r <= 21.5):
   * - Grand Baroque Travertine Palazzo Poli Facade facing +Z (sunlit + camera-facing!)
   * - Tall Central Triumphal Arch Niche + 2 Flanking Side Niches w/ Marble Statues
   * - 4 Monumental Fluted Corinthian Columns + Entablature + Balustrade + "FONTANA DI TREVI" Attic + Papal Crest
   * - Sculpted Marble Oceanus in Shell-Chariot + Flanked Rearing Marble Sea-Horses & Tritons
   * - Multi-level Rough-Hewn Travertine Rock Shelves + 5 Animated Scrolling Turquoise-White Waterfalls & Splash Rings
   * - Warm Golden Architectural Night Uplighting!
   */
  private buildTreviFountain(): void {
    const ks = LANDMARK_SPOTS.koiSpire;
    const g = new THREE.Group();
    g.position.set(ks.x, 0.28, ks.z);
    this.root.add(g);

    const travTex = createTravertineFacadeTexture();
    travTex.repeat.set(3, 2);
    const travWallMat = createToonMaterial(0xffffff, {
      map: travTex,
      emissive: 0xffcc7a,
      emissiveIntensity: 0.04,
    });
    const travTrimMat = createToonMaterial(0xf6ecd8, {
      emissive: 0xffd280,
      emissiveIntensity: 0.05,
    });
    const nicheRecessMat = createToonMaterial(0xcab696, {
      emissive: 0xffc66e,
      emissiveIntensity: 0.06,
    });
    const cliffRockLightMat = createToonMaterial(0xe5d3b3);
    const cliffRockWarmMat = createToonMaterial(0xd4be98);
    const carraraMarbleMat = createGlossyRivieraMaterial(0xfbf7ee, {
      roughness: 0.34,
      metalness: 0.06,
      emissive: 0xffe4aa,
      emissiveIntensity: 0.08,
    });
    const goldMat = createGlossyRivieraMaterial(0xf0ba3c, {
      roughness: 0.22,
      metalness: 0.72,
      emissive: 0xe6a022,
      emissiveIntensity: 0.25,
    });

    // Warm golden Baroque uplighting boost at Sunset & Night!
    this.nightAccentMats.push(
      { mat: travWallMat, dayIntensity: 0.02, nightIntensity: 0.28 },
      { mat: travTrimMat, dayIntensity: 0.03, nightIntensity: 0.32 },
      { mat: nicheRecessMat, dayIntensity: 0.04, nightIntensity: 0.48 },
      { mat: carraraMarbleMat, dayIntensity: 0.06, nightIntensity: 0.45 },
      { mat: goldMat, dayIntensity: 0.22, nightIntensity: 1.15 },
    );

    // -------------------------------------------------------------------------
    // 1. GRAND BAROQUE PALAZZO POLI FACADE (z = -12.8..-7.0, x = -15.4..+15.4)
    // -------------------------------------------------------------------------
    const wallZ = -9.8;

    // Solid travertine main Palazzo backing mass
    const backMass = new THREE.Mesh(new THREE.BoxGeometry(30.6, 14.4, 5.2), travWallMat);
    backMass.position.set(0, 7.2, wallZ - 0.8);
    backMass.castShadow = true;
    backMass.receiveShadow = true;
    g.add(backMass);

    // Flanking architectural wing piers framing the central Triumphal Arch (left & right of x = ±4.2)
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(10.8, 14.2, 2.2), travWallMat);
      wing.position.set(side * 9.8, 7.1, wallZ + 2.0);
      wing.castShadow = true;
      wing.receiveShadow = true;
      g.add(wing);

      // Side Niche darkened recess + sculpted arched hood + Allegorical Marble Statue (Abundance / Salubrity!)
      const sideNiche = new THREE.Mesh(new THREE.BoxGeometry(3.4, 6.4, 0.7), nicheRecessMat);
      sideNiche.position.set(side * 9.5, 6.6, wallZ + 2.85);
      g.add(sideNiche);

      const sideArch = new THREE.Mesh(
        new THREE.TorusGeometry(1.75, 0.32, 8, 16, Math.PI),
        travTrimMat,
      );
      sideArch.position.set(side * 9.5, 9.7, wallZ + 3.15);
      g.add(sideArch);

      // Pedestal + Carrara Marble Statue inside each side niche
      const statPed = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 1.4), travTrimMat);
      statPed.position.set(side * 9.5, 3.8, wallZ + 3.15);
      g.add(statPed);

      const statBody = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 3.0, 10), carraraMarbleMat);
      statBody.position.set(side * 9.5, 6.0, wallZ + 3.25);
      statBody.castShadow = true;
      g.add(statBody);

      const statHead = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), carraraMarbleMat);
      statHead.position.set(side * 9.5, 7.85, wallZ + 3.25);
      g.add(statHead);

      // Upper sculpted bas-relief panel frame above each side niche
      const relief = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.1, 0.4), travTrimMat);
      relief.position.set(side * 9.5, 12.2, wallZ + 3.2);
      g.add(relief);
    }

    // Tall Central Triumphal Arch Coffered Niche Recess (x = -4.0..+4.0, y = 2.8..13.2)
    const archBack = new THREE.Mesh(new THREE.BoxGeometry(7.8, 10.6, 1.4), nicheRecessMat);
    archBack.position.set(0, 7.8, wallZ + 1.5);
    g.add(archBack);

    const centralArchRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.85, 0.56, 10, 24, Math.PI),
      travTrimMat,
    );
    centralArchRing.position.set(0, 9.7, wallZ + 3.0);
    centralArchRing.castShadow = true;
    g.add(centralArchRing);

    // Semicircular vaulted shell dome crowning the central niche
    const vaultDome = new THREE.Mesh(
      new THREE.SphereGeometry(3.6, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      nicheRecessMat,
    );
    vaultDome.position.set(0, 9.6, wallZ + 2.2);
    vaultDome.scale.set(1.0, 0.95, 0.55);
    g.add(vaultDome);

    // 4 MONUMENTAL FLUTED CORINTHIAN COLUMNS framing the central arch & side wings!
    const colXs = [-13.4, -4.6, 4.6, 13.4];
    const colPedGeo = new THREE.BoxGeometry(2.3, 3.2, 2.3);
    const colShaftGeo = new THREE.CylinderGeometry(0.72, 0.86, 10.2, 14);
    const colCapGeo = new THREE.CylinderGeometry(1.18, 0.78, 1.1, 10);
    for (const cx of colXs) {
      const ped = new THREE.Mesh(colPedGeo, travTrimMat);
      ped.position.set(cx, 1.6, wallZ + 3.35);
      ped.castShadow = true;
      g.add(ped);

      const shaft = new THREE.Mesh(colShaftGeo, travTrimMat);
      shaft.position.set(cx, 8.2, wallZ + 3.35);
      shaft.castShadow = true;
      g.add(shaft);

      const cap = new THREE.Mesh(colCapGeo, goldMat);
      cap.position.set(cx, 13.6, wallZ + 3.35);
      g.add(cap);
    }

    // Grand Projecting Baroque Entablature Cornice (y = 14.1..15.3)
    const entablature = new THREE.Mesh(new THREE.BoxGeometry(32.2, 1.15, 7.6), travTrimMat);
    entablature.position.set(0, 14.65, wallZ + 0.6);
    entablature.castShadow = true;
    g.add(entablature);

    const upperCornice = new THREE.Mesh(new THREE.BoxGeometry(33.2, 0.55, 8.4), travTrimMat);
    upperCornice.position.set(0, 15.4, wallZ + 0.7);
    g.add(upperCornice);

    // Classical Rooftop Attic + "FONTANA DI TREVI" Roman Carved Tablet + Sculpted Pediment & Papal Crest!
    const atticBox = new THREE.Mesh(new THREE.BoxGeometry(14.5, 3.4, 5.2), travWallMat);
    atticBox.position.set(0, 17.2, wallZ + 0.5);
    atticBox.castShadow = true;
    g.add(atticBox);

    const tabletMat = createToonMaterial(0xffffff, {
      map: createTreviInscriptionTexture(),
      emissive: 0xffd584,
      emissiveIntensity: 0.08,
    });
    this.nightAccentMats.push({ mat: tabletMat, dayIntensity: 0.05, nightIntensity: 0.48 });
    const tablet = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.7), tabletMat);
    tablet.position.set(0, 17.25, wallZ + 3.16);
    g.add(tablet);

    // Sculpted Roman Coat-of-Arms Crest + Crowning Pediment Medallion (y = 19.0..21.2)
    const crestBacking = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 1.2, 14), travTrimMat);
    crestBacking.rotation.x = Math.PI * 0.5;
    crestBacking.position.set(0, 19.8, wallZ + 2.4);
    crestBacking.castShadow = true;
    g.add(crestBacking);

    const crestGold = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 1.35, 16), goldMat);
    crestGold.rotation.x = Math.PI * 0.5;
    crestGold.position.set(0, 19.8, wallZ + 2.48);
    g.add(crestGold);

    // Rooftop Stone Balustrade & 4 Standing Classical Cornice Statues (Four Seasons!)
    for (const side of [-1, 1]) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.2, 1.0), travTrimMat);
      bal.position.set(side * 11.4, 16.25, wallZ + 3.2);
      g.add(bal);
    }
    for (const sx of [-13.4, -7.8, 7.8, 13.4]) {
      const sBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 1.4), travTrimMat);
      sBase.position.set(sx, 16.1, wallZ + 3.35);
      g.add(sBase);

      const statue = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.5, 2.3, 9), carraraMarbleMat);
      statue.position.set(sx, 17.7, wallZ + 3.35);
      statue.castShadow = true;
      g.add(statue);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), carraraMarbleMat);
      head.position.set(sx, 19.1, wallZ + 3.35);
      g.add(head);
    }

    // -------------------------------------------------------------------------
    // 2. OCEANUS (NEPTUNE) IN SHELL-CHARIOT + FLANKING TRITONS & SEA-HORSES!
    // -------------------------------------------------------------------------
    // Sculpted Fluted Marble Shell-Chariot directly beneath the Triumphal Arch
    const shellChariot = new THREE.Mesh(
      new THREE.CylinderGeometry(2.8, 1.6, 1.4, 14, 1, false, -Math.PI * 0.5, Math.PI),
      carraraMarbleMat,
    );
    shellChariot.position.set(0, 4.1, wallZ + 4.4);
    shellChariot.castShadow = true;
    g.add(shellChariot);

    // Oceanus Hero Marble Statue standing tall on his Shell-Chariot!
    const oceanusPed = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.4, 1.6, 10), travTrimMat);
    oceanusPed.position.set(0, 4.9, wallZ + 4.3);
    g.add(oceanusPed);

    const oceanusTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.92, 2.9, 10), carraraMarbleMat);
    oceanusTorso.position.set(0, 7.0, wallZ + 4.3);
    oceanusTorso.castShadow = true;
    g.add(oceanusTorso);

    const oceanusMantle = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.2, 9), carraraMarbleMat);
    oceanusMantle.position.set(-0.35, 6.4, wallZ + 4.0);
    oceanusMantle.rotation.z = 0.25;
    g.add(oceanusMantle);

    const oceanusHead = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), carraraMarbleMat);
    oceanusHead.position.set(0, 8.9, wallZ + 4.35);
    g.add(oceanusHead);

    // Golden Trident raised beside Oceanus!
    const tridentStaff = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 6), goldMat);
    tridentStaff.position.set(1.15, 7.8, wallZ + 4.55);
    tridentStaff.rotation.z = -0.18;
    g.add(tridentStaff);

    const tridentCrown = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.14), goldMat);
    tridentCrown.position.set(1.48, 9.7, wallZ + 4.55);
    tridentCrown.rotation.z = -0.18;
    g.add(tridentCrown);

    // Left & Right Sculpted Marble Tritons + Rearing & Striding Sea-Horses!
    for (const side of [-1, 1]) {
      const hx = side * 5.8;
      const hz = wallZ + 6.9;
      const rearing = side === -1;

      const horseGroup = new THREE.Group();
      horseGroup.position.set(hx, rearing ? 3.5 : 3.0, hz);
      horseGroup.rotation.y = side * 0.36;
      g.add(horseGroup);

      // Sea-horse arched barrel body
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.85, 2.8, 10), carraraMarbleMat);
      body.rotation.x = rearing ? Math.PI * 0.32 : Math.PI * 0.48;
      body.castShadow = true;
      horseGroup.add(body);

      // Arched neck & horse head
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 1.85, 9), carraraMarbleMat);
      neck.position.set(0, rearing ? 1.55 : 1.05, 1.1);
      neck.rotation.x = rearing ? -0.3 : 0.12;
      neck.castShadow = true;
      horseGroup.add(neck);

      const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 1.25), carraraMarbleMat);
      muzzle.position.set(0, rearing ? 2.25 : 1.75, 1.55);
      muzzle.rotation.x = 0.28;
      horseGroup.add(muzzle);

      // Triton figure guiding the sea-horse beside it
      const triton = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 2.3, 8), carraraMarbleMat);
      triton.position.set(-side * 1.55, 0.4, 0.4);
      triton.castShadow = true;
      horseGroup.add(triton);

      const tritonHead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6), carraraMarbleMat);
      tritonHead.position.set(-side * 1.55, 1.8, 0.45);
      horseGroup.add(tritonHead);
    }

    // -------------------------------------------------------------------------
    // 3. ROUGH-HEWN TRAVERTINE CLIFF SHELVES & 5 ANIMATED WATERFALLS!
    // -------------------------------------------------------------------------
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const rockShelves: Array<[number, number, number, number, number, number]> = [
      // [x, y, z, scaleX, scaleY, scaleZ] — terraced rock reef spilling into the pool!
      [0, 1.8, wallZ + 4.8, 4.4, 2.1, 3.0],
      [-5.5, 1.6, wallZ + 5.6, 3.8, 1.9, 3.2],
      [5.5, 1.6, wallZ + 5.6, 3.8, 1.9, 3.2],
      [-10.4, 1.7, wallZ + 5.0, 3.6, 2.0, 3.1],
      [10.4, 1.7, wallZ + 5.0, 3.6, 2.0, 3.1],
      [-13.8, 1.3, wallZ + 6.4, 2.8, 1.4, 2.6],
      [13.8, 1.3, wallZ + 6.4, 2.8, 1.4, 2.6],
      // Lower cascading rock ledges stepping out toward +Z reflecting pool!
      [0, 1.0, wallZ + 8.0, 3.8, 1.2, 2.4],
      [-4.2, 0.9, wallZ + 8.6, 3.0, 1.1, 2.2],
      [4.2, 0.9, wallZ + 8.6, 3.0, 1.1, 2.2],
      [-8.6, 0.95, wallZ + 7.8, 3.2, 1.2, 2.5],
      [8.6, 0.95, wallZ + 7.8, 3.2, 1.2, 2.5],
      [-12.2, 0.85, wallZ + 8.4, 2.5, 1.0, 2.2],
      [12.2, 0.85, wallZ + 8.4, 2.5, 1.0, 2.2],
      [-2.1, 0.65, wallZ + 10.2, 2.2, 0.8, 1.8],
      [2.1, 0.65, wallZ + 10.2, 2.2, 0.8, 1.8],
      [-6.8, 0.65, wallZ + 10.0, 2.4, 0.8, 1.9],
      [6.8, 0.65, wallZ + 10.0, 2.4, 0.8, 1.9],
    ];

    for (let i = 0; i < rockShelves.length; i++) {
      const [rx, ry, rz, sx, sy, sz] = rockShelves[i];
      const rock = new THREE.Mesh(rockGeo, i % 2 === 0 ? cliffRockLightMat : cliffRockWarmMat);
      rock.position.set(rx, ry, rz);
      rock.scale.set(sx, sy, sz);
      rock.rotation.set(i * 0.4, i * 0.9, i * 0.25);
      rock.castShadow = true;
      rock.receiveShadow = true;
      g.add(rock);
    }

    // 5 Animated Scrolling Turquoise-White Waterfall Cascades + Pulsing Foaming Splash Rings!
    const wfTex = createWaterfallTexture().clone();
    wfTex.repeat.set(1, 2);
    wfTex.needsUpdate = true;
    this.waterfallTex = wfTex;

    const wfMat = new THREE.MeshBasicMaterial({
      map: wfTex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const splashMat = new THREE.MeshBasicMaterial({
      color: 0xf4ffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const splashGeo = new THREE.RingGeometry(0.65, 2.25, 18);
    splashGeo.rotateX(-Math.PI / 2);

    const cascades: Array<{ x: number; y: number; z: number; w: number; h: number; tilt: number }> = [
      { x: 0, y: 2.35, z: wallZ + 8.3, w: 3.4, h: 4.1, tilt: -0.58 },
      { x: -4.4, y: 1.95, z: wallZ + 9.2, w: 2.4, h: 3.3, tilt: -0.52 },
      { x: 4.4, y: 1.95, z: wallZ + 9.2, w: 2.4, h: 3.3, tilt: -0.52 },
      { x: -9.4, y: 1.85, z: wallZ + 8.6, w: 2.6, h: 3.2, tilt: -0.54 },
      { x: 9.4, y: 1.85, z: wallZ + 8.6, w: 2.6, h: 3.2, tilt: -0.54 },
    ];

    for (let i = 0; i < cascades.length; i++) {
      const c = cascades[i];
      const sheetGeo = new THREE.PlaneGeometry(c.w, c.h);
      const sheet = new THREE.Mesh(sheetGeo, wfMat);
      sheet.position.set(c.x, c.y, c.z);
      sheet.rotation.x = c.tilt;
      sheet.renderOrder = 3;
      g.add(sheet);

      // Animated foaming splash ring where the waterfall meets the reflecting pool!
      const splash = new THREE.Mesh(splashGeo, splashMat);
      splash.position.set(c.x, 0.24, c.z + 1.85);
      splash.userData.phase = i * 1.3;
      splash.renderOrder = 3;
      g.add(splash);
      this.treviSplashMeshes.push(splash);
    }

    // -------------------------------------------------------------------------
    // 4. WARM GOLDEN ARCHITECTURAL NIGHT UPLIGHTS (Zero PointLight Cost!)
    // -------------------------------------------------------------------------
    const uplightMat = new THREE.MeshBasicMaterial({
      map: createSoftGlowDiscTexture(),
      color: 0xffd57a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.treviUplightMat = uplightMat;

    // Glowing golden washes ascending the central Triumphal Arch & flanking niches at night
    const washSpecs: Array<[number, number, number, number, number]> = [
      [0, 8.2, wallZ + 3.45, 9.5, 11.5],
      [-9.5, 7.2, wallZ + 3.45, 5.5, 8.5],
      [9.5, 7.2, wallZ + 3.45, 5.5, 8.5],
    ];
    for (const [ux, uy, uz, uw, uh] of washSpecs) {
      const wash = new THREE.Mesh(new THREE.PlaneGeometry(uw, uh), uplightMat);
      wash.position.set(ux, uy, uz);
      wash.visible = false;
      wash.renderOrder = 2;
      g.add(wash);
      this.treviUplightMeshes.push(wash);
    }
  }

  /**
   * Amalfi Corniche Landmarks:
   * 1) Cream-and-Coral Mediterranean Lighthouse at (-298, 294) with sweeping golden beacon!
   * 2) Wooden Boardwalk Pergola draped with Bougainvillea at (-180, 284)!
   */
  private buildRivieraLighthouseAndPergola(): void {
    const lh = LANDMARK_SPOTS.coastalLighthouse;
    const g = new THREE.Group();
    g.position.set(lh.x, 0, lh.z);
    this.root.add(g);

    const coralMat = createToonMaterial(0xd9534f);
    const creamMat = createToonMaterial(0xf7eedc);
    const espressoMat = createToonMaterial(0x4a3525);
    const lanternGlassMat = createToonMaterial(0xfff5c2, {
      emissive: 0xffd966,
      emissiveIntensity: 0.78,
    });
    this.nightAccentMats.push({ mat: lanternGlassMat, dayIntensity: 0.65, nightIntensity: 2.0 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.6, 2.2, 14), createToonMaterial(0xe3cea9));
    base.position.y = 1.1;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const segs = 6;
    const segH = 3.7;
    for (let i = 0; i < segs; i++) {
      const rBot = 4.6 - (i / segs) * 2.0;
      const rTop = 4.6 - ((i + 1) / segs) * 2.0;
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, segH, 16),
        i % 2 === 0 ? creamMat : coralMat,
      );
      drum.position.y = 2.2 + i * segH + segH * 0.5;
      drum.castShadow = true;
      drum.receiveShadow = true;
      g.add(drum);
    }

    const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.1, 0.9, 16), espressoMat);
    deck.position.y = 24.85;
    deck.castShadow = true;
    g.add(deck);

    const glass = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 3.1, 14), lanternGlassMat);
    glass.position.y = 26.8;
    g.add(glass);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.45, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), coralMat);
    dome.position.y = 28.2;
    dome.castShadow = true;
    g.add(dome);

    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, 26.8, 0);
    g.add(beamPivot);
    this.lighthouseBeamPivot = beamPivot;

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe48a,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.lighthouseBeamMat = beamMat;

    const beamLen = 58;
    const beamGeo = new THREE.ConeGeometry(10.5, beamLen, 12, 1, true);
    beamGeo.rotateX(-Math.PI * 0.5);
    beamGeo.translate(0, 0, beamLen * 0.5 + 1.8);

    const beamA = new THREE.Mesh(beamGeo, beamMat);
    beamA.rotation.x = 0.24;
    beamPivot.add(beamA);

    const beamB = new THREE.Mesh(beamGeo, beamMat);
    beamB.rotation.y = Math.PI;
    beamB.rotation.x = 0.24;
    beamPivot.add(beamB);

    const ba = LANDMARK_SPOTS.boardwalkArch;
    const archG = new THREE.Group();
    archG.position.set(ba.x, 0, ba.z);
    this.root.add(archG);

    const cedarMat = createToonMaterial(0x9c6b42);
    const bougMat = createToonMaterial(0xde4e8c);
    const bulbMat = createToonMaterial(0xfff2c6, {
      emissive: 0xffd166,
      emissiveIntensity: 0.4,
    });
    this.nightAccentMats.push({ mat: bulbMat, dayIntensity: 0.35, nightIntensity: 1.7 });

    const postGeo = new THREE.CylinderGeometry(0.52, 0.65, 9.0, 10);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, cedarMat);
      post.position.set(side * ba.halfSpanX, 4.5, 0);
      post.castShadow = true;
      archG.add(post);
    }

    const mainBeam = new THREE.Mesh(new THREE.BoxGeometry(ba.halfSpanX * 2 + 3.2, 0.72, 1.8), cedarMat);
    mainBeam.position.set(0, 9.1, 0);
    mainBeam.castShadow = true;
    archG.add(mainBeam);

    const blossomGeo = new THREE.IcosahedronGeometry(1.15, 1);
    const stringBulbGeo = new THREE.SphereGeometry(0.28, 8, 6);
    for (let x = -7.2; x <= 7.2; x += 2.4) {
      const fl = new THREE.Mesh(blossomGeo, bougMat);
      fl.position.set(x, 9.8 + (Math.abs(x) % 2) * 0.25, (x % 3) * 0.25);
      fl.scale.set(1.1, 0.75, 1.0);
      archG.add(fl);

      const sb = new THREE.Mesh(stringBulbGeo, bulbMat);
      sb.position.set(x, 8.5, 0);
      archG.add(sb);
    }
  }

  /**
   * Porto Vecchio Landmark: Sleek Mediterranean Riviera Yacht & Coastal Cargo Coaster
   * moored along the sandstone harbor quay at (364, 148)!
   */
  private buildRivieraYachtCoaster(): void {
    const cs = LANDMARK_SPOTS.cargoShip;
    const ship = new THREE.Group();
    ship.position.set(cs.x, -0.45, cs.z);
    this.root.add(ship);
    this.yachtGroup = ship;

    const ivoryHullMat = createGlossyRivieraMaterial(0xf7f1e3, { roughness: 0.26, metalness: 0.16 });
    const navyStripeMat = createGlossyRivieraMaterial(0x1f497a, { roughness: 0.26, metalness: 0.25 });
    const teakDeckMat = createToonMaterial(0xc9965c);
    const goldRailMat = createGlossyRivieraMaterial(0xe6ac36, { roughness: 0.22, metalness: 0.7 });
    const glassMat = createGlossyRivieraMaterial(0x3a6f8c, {
      roughness: 0.15,
      metalness: 0.35,
      emissive: 0xffe296,
      emissiveIntensity: 0.25,
    });
    this.nightAccentMats.push({ mat: glassMat, dayIntensity: 0.2, nightIntensity: 1.5 });

    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(cs.width - 2, 3.0, cs.length - 20), navyStripeMat);
    lowerHull.position.y = 0.7;
    lowerHull.castShadow = true;
    ship.add(lowerHull);

    const upperHull = new THREE.Mesh(new THREE.BoxGeometry(cs.width, 4.8, cs.length - 18), ivoryHullMat);
    upperHull.position.y = 4.3;
    upperHull.castShadow = true;
    upperHull.receiveShadow = true;
    ship.add(upperHull);

    const bowGeo = new THREE.CylinderGeometry(1.2, cs.width * 0.54, 24, 6);
    bowGeo.rotateY(Math.PI * 0.25);
    bowGeo.rotateX(-Math.PI * 0.5);
    const bow = new THREE.Mesh(bowGeo, ivoryHullMat);
    bow.position.set(0, 4.3, -(cs.length * 0.5 - 1));
    bow.scale.set(1.0, 0.34, 1.0);
    bow.castShadow = true;
    ship.add(bow);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(cs.width - 2.2, 0.5, cs.length - 22), teakDeckMat);
    deck.position.y = 6.9;
    deck.receiveShadow = true;
    ship.add(deck);

    const cargoColors = ['#c9563c', '#e6b245', '#2e8d9c', '#346496'];
    const cargoMats = cargoColors.map((hex, idx) =>
      createToonMaterial(0xffffff, { map: createContainerTexture(hex, `RIV-${idx + 1}`) }),
    );
    const cGeo = new THREE.BoxGeometry(9.6, 4.0, 18);
    const bayZs = [-28, -6];
    const colXs = [-6.8, 6.8];
    let cIdx = 0;
    for (const bz of bayZs) {
      for (const cx of colXs) {
        const m = new THREE.Mesh(cGeo, cargoMats[cIdx % cargoMats.length]);
        m.position.set(cx, 9.1, bz);
        m.castShadow = true;
        m.receiveShadow = true;
        ship.add(m);
        cIdx++;
      }
    }

    const saloon1 = new THREE.Mesh(new THREE.BoxGeometry(25, 7.2, 34), ivoryHullMat);
    saloon1.position.set(0, 10.6, 28);
    saloon1.castShadow = true;
    ship.add(saloon1);

    const saloonWin1 = new THREE.Mesh(new THREE.BoxGeometry(25.6, 2.2, 29), glassMat);
    saloonWin1.position.set(0, 11.4, 27);
    ship.add(saloonWin1);

    const bridge2 = new THREE.Mesh(new THREE.BoxGeometry(21, 5.4, 20), ivoryHullMat);
    bridge2.position.set(0, 16.8, 31);
    bridge2.castShadow = true;
    ship.add(bridge2);

    const bridgeWin2 = new THREE.Mesh(new THREE.BoxGeometry(21.6, 2.0, 16), glassMat);
    bridgeWin2.position.set(0, 17.2, 30);
    ship.add(bridgeWin2);

    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.2, 6.5, 12), navyStripeMat);
    funnel.position.set(0, 22.2, 36);
    funnel.castShadow = true;
    ship.add(funnel);

    const funnelBand = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.85, 1.3, 12), goldRailMat);
    funnelBand.position.set(0, 23.6, 36);
    ship.add(funnelBand);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.45, 9.5, 8), ivoryHullMat);
    mast.position.set(0, 24.0, 25);
    ship.add(mast);
  }

  // ---------------------------------------------------------------------------
  // ROME QUADRANT LANDMARK: TIERED ARCHED TRAVERTINE COLOSSEUM (180, -180)!
  // ---------------------------------------------------------------------------
  private buildRomeColosseum(): void {
    const cp = COLOSSEUM_PIAZZA;
    const g = new THREE.Group();
    g.position.set(cp.x, 0.38, cp.z);
    this.root.add(g);

    const travMat = createToonMaterial(0xeedab7, { emissive: 0xffc66e, emissiveIntensity: 0.04 });
    const travDarkMat = createToonMaterial(0xcab087);
    const archRecessMat = createToonMaterial(0x5a4332, { emissive: 0xffb85c, emissiveIntensity: 0.08 });
    const sandArenaMat = createToonMaterial(0xe8cf9c, { noRim: true });

    this.nightAccentMats.push(
      { mat: travMat, dayIntensity: 0.03, nightIntensity: 0.32 },
      { mat: archRecessMat, dayIntensity: 0.06, nightIntensity: 0.55 },
    );

    // Oval inner arena sand floor
    const arena = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 16.5, 0.3, 32), sandArenaMat);
    arena.scale.set(1.12, 1, 0.92);
    arena.position.y = 0.15;
    arena.receiveShadow = true;
    g.add(arena);

    // 3 Iconic Stacked Tiered Travertine Oval Arcade Rings (with signature higher rear wall!)
    const tiers = 3;
    const segs = 28;
    const rx = 21.2;
    const rz = 17.6;
    const tierH = 4.2;

    const pierGeo = new THREE.BoxGeometry(2.1, tierH, 2.8);
    const archVoidGeo = new THREE.BoxGeometry(2.1, tierH * 0.68, 1.8);
    const corniceGeo = new THREE.BoxGeometry(4.4, 0.55, 3.2);

    for (let t = 0; t < tiers; t++) {
      const yCenter = t * tierH + tierH * 0.5;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        // Authentic ruined stepped rim on the south-west front side on top tier!
        if (t === 2 && a > Math.PI * 0.15 && a < Math.PI * 0.85) continue;

        const px = Math.cos(a) * rx;
        const pz = Math.sin(a) * rz;
        const tangentY = -Math.atan2(rz * Math.cos(a), -rx * Math.sin(a));

        const pier = new THREE.Mesh(pierGeo, t % 2 === 0 ? travMat : travDarkMat);
        pier.position.set(px, yCenter, pz);
        pier.rotation.y = tangentY;
        pier.castShadow = true;
        pier.receiveShadow = true;
        g.add(pier);

        // Dark recessed Roman arch void between piers
        const aVoid = ((i + 0.5) / segs) * Math.PI * 2;
        if (!(t === 2 && aVoid > Math.PI * 0.15 && aVoid < Math.PI * 0.85)) {
          const vx = Math.cos(aVoid) * (rx - 0.55);
          const vz = Math.sin(aVoid) * (rz - 0.55);
          const vYaw = -Math.atan2(rz * Math.cos(aVoid), -rx * Math.sin(aVoid));
          const voidMesh = new THREE.Mesh(archVoidGeo, archRecessMat);
          voidMesh.position.set(vx, yCenter - 0.35, vz);
          voidMesh.rotation.y = vYaw;
          g.add(voidMesh);

          const cornice = new THREE.Mesh(corniceGeo, travMat);
          cornice.position.set(
            Math.cos(aVoid) * rx,
            yCenter + tierH * 0.48,
            Math.sin(aVoid) * rz,
          );
          cornice.rotation.y = vYaw;
          g.add(cornice);
        }
      }
    }

    // Solid upper attic crown on the iconic intact north-back arc
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      if (a > Math.PI * 0.1 && a < Math.PI * 0.9) continue;
      const attic = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 2.6), travMat);
      attic.position.set(Math.cos(a) * rx, tiers * tierH + 1.4, Math.sin(a) * rz);
      attic.rotation.y = -Math.atan2(rz * Math.cos(a), -rx * Math.sin(a));
      attic.castShadow = true;
      g.add(attic);
    }
  }

  // ---------------------------------------------------------------------------
  // FLORENCE QUADRANT LANDMARK: BRUNELLESCHI'S DUOMO & CAMPANILE (-180, -180)!
  // ---------------------------------------------------------------------------
  private buildFlorenceDuomo(): void {
    const fp = FLORENCE_PIAZZA;
    const g = new THREE.Group();
    g.position.set(fp.x, 0.38, fp.z);
    this.root.add(g);

    const duomoTex = createDuomoMarbleTexture();
    duomoTex.repeat.set(2, 1);
    const marbleWallMat = createToonMaterial(0xffffff, {
      map: duomoTex,
      emissive: 0xffdf9e,
      emissiveIntensity: 0.04,
    });
    const creamMarbleMat = createToonMaterial(0xf7f1e5);
    const terracottaDomeMat = createToonMaterial(0xffffff, {
      map: createTerracottaRoofTexture('#c65d3b'),
    });
    const goldMat = createGlossyRivieraMaterial(0xf2ba38, {
      roughness: 0.22,
      metalness: 0.72,
      emissive: 0xe6a022,
      emissiveIntensity: 0.28,
    });
    this.nightAccentMats.push(
      { mat: marbleWallMat, dayIntensity: 0.04, nightIntensity: 0.28 },
      { mat: goldMat, dayIntensity: 0.25, nightIntensity: 1.15 },
    );

    // Polychrome octagonal Basilica Drum base (y = 0..10.5)
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(11.6, 12.2, 10.5, 8), marbleWallMat);
    drum.position.set(-2.5, 5.25, 0);
    drum.castShadow = true;
    drum.receiveShadow = true;
    g.add(drum);

    // White Carrara marble cornice ring
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 11.9, 1.1, 8), creamMarbleMat);
    ring.position.set(-2.5, 10.6, 0);
    g.add(ring);

    // Iconic Terracotta Octagonal Brunelleschi Dome (Cupola!)
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(11.2, 8, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      terracottaDomeMat,
    );
    dome.position.set(-2.5, 10.8, 0);
    dome.scale.set(1, 1.24, 1);
    dome.castShadow = true;
    g.add(dome);

    // 8 crisp white marble structural ribs ascending the dome!
    const ribGeo = new THREE.BoxGeometry(0.65, 14.5, 0.75);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const rib = new THREE.Mesh(ribGeo, creamMarbleMat);
      rib.position.set(-2.5 + Math.cos(a) * 8.1, 16.5, Math.sin(a) * 8.1);
      rib.rotation.y = -a;
      rib.rotation.z = 0.58;
      g.add(rib);
    }

    // White Marble Lantern + Golden Orb Finial crowning the Dome!
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 4.6, 8), creamMarbleMat);
    lantern.position.set(-2.5, 25.8, 0);
    lantern.castShadow = true;
    g.add(lantern);

    const lanternSpire = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.6, 8), creamMarbleMat);
    lanternSpire.position.set(-2.5, 29.8, 0);
    g.add(lanternSpire);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), goldMat);
    orb.position.set(-2.5, 32.1, 0);
    g.add(orb);

    // Giotto's tall polychrome Campanile Bell Tower right beside the Duomo!
    const camp = new THREE.Mesh(new THREE.BoxGeometry(5.6, 28, 5.6), marbleWallMat);
    camp.position.set(12.2, 14, 4.5);
    camp.castShadow = true;
    camp.receiveShadow = true;
    g.add(camp);

    const campCrown = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.8, 6.6), creamMarbleMat);
    campCrown.position.set(12.2, 28.4, 4.5);
    g.add(campCrown);
  }

  // ---------------------------------------------------------------------------
  // AMALFI COAST QUADRANT LANDMARK: MAJOLICA CUPOLA & BELVEDERE (-180, 180)!
  // ---------------------------------------------------------------------------
  private buildAmalfiBelvedere(): void {
    const ap = AMALFI_PIAZZA;
    const g = new THREE.Group();
    g.position.set(ap.x, 0.38, ap.z);
    this.root.add(g);

    const stuccoCream = createToonMaterial(0xf8eedb);
    const stuccoCoral = createToonMaterial(0xf4b6a4);
    const stuccoLemon = createToonMaterial(0xf8e296);
    const majolicaMat = createToonMaterial(0xffffff, {
      map: createAmalfiTileDomeTexture(),
    });
    const terracottaMat = createToonMaterial(0xffffff, {
      map: createTerracottaRoofTexture('#c65d3b'),
    });

    // Tiered pastel Amalfi cliffside houses clustered around a sunny church cupola!
    const churchBase = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.6, 9.5, 12), stuccoCream);
    churchBase.position.set(0, 4.75, 0);
    churchBase.castShadow = true;
    churchBase.receiveShadow = true;
    g.add(churchBase);

    // Iconic glittering yellow-and-turquoise Amalfi Majolica Dome!
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(6.8, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      majolicaMat,
    );
    dome.position.set(0, 9.4, 0);
    dome.scale.set(1, 1.16, 1);
    dome.castShadow = true;
    g.add(dome);

    const houses: Array<[number, number, number, number, number, THREE.MeshToonMaterial]> = [
      [-9.5, 4.0, 5.2, 8.0, 6.2, stuccoCoral],
      [9.5, 3.6, 4.8, 7.2, 5.8, stuccoLemon],
      [-5.2, 3.1, -9.8, 6.2, 6.2, stuccoLemon],
      [6.2, 3.3, -9.2, 6.6, 6.6, stuccoCoral],
    ];
    for (const [hx, hy, hz, hw, hh, mat] of houses) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hw * 0.85), mat);
      box.position.set(hx, hy, hz);
      box.castShadow = true;
      g.add(box);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(hw * 0.72, 2.4, 4), terracottaMat);
      roof.position.set(hx, hy + hh * 0.5 + 1.1, hz);
      roof.rotation.y = Math.PI * 0.25;
      g.add(roof);
    }
  }

  // ---------------------------------------------------------------------------
  // LAKE COMO QUADRANT LANDMARK: VILLA PAVILION & RIVA SPEEDBOATS (180, 180)!
  // ---------------------------------------------------------------------------
  private buildComoPavilionAndBoats(): void {
    const cp = COMO_PIAZZA;
    const g = new THREE.Group();
    g.position.set(cp.x, 0.38, cp.z);
    this.root.add(g);

    const ivoryMat = createToonMaterial(0xf7f0e2);
    const terracottaMat = createToonMaterial(0xffffff, {
      map: createTerracottaRoofTexture('#c65d3b'),
    });
    const waterMat = createToonMaterial(0x2d9cb5, {
      emissive: 0x2088a4,
      emissiveIntensity: 0.22,
      noRim: true,
    });
    this.nightAccentMats.push({ mat: waterMat, dayIntensity: 0.2, nightIntensity: 0.8 });

    // Reflecting pool moat framing the neoclassical Bellagio pavilion
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.5, 0.22, 32), waterMat);
    pool.position.y = 0.11;
    pool.receiveShadow = true;
    g.add(pool);

    // Cream marble octagonal Villa Pavilion & 8 Tuscan columns
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.0, 0.7, 16), ivoryMat);
    floor.position.y = 0.5;
    g.add(floor);

    const colGeo = new THREE.CylinderGeometry(0.42, 0.52, 6.2, 10);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const col = new THREE.Mesh(colGeo, ivoryMat);
      col.position.set(Math.cos(a) * 7.2, 3.8, Math.sin(a) * 7.2);
      col.castShadow = true;
      g.add(col);
    }

    const entab = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.2, 0.9, 16), ivoryMat);
    entab.position.y = 7.2;
    g.add(entab);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(9.4, 4.2, 8), terracottaMat);
    roof.position.y = 9.7;
    roof.castShadow = true;
    g.add(roof);

    // 4 Glossy Mahogany-and-Cream Riva Speedboats moored on Lake Como!
    const woodMat = createGlossyRivieraMaterial(0x8e4b28, { roughness: 0.24, metalness: 0.18 });
    const deckCreamMat = createGlossyRivieraMaterial(0xf7efe0, { roughness: 0.28, metalness: 0.1 });
    const boatSpots: Array<[number, number, number]> = [
      [352, 65, 0.2],
      [358, 255, -0.35],
      [110, 354, Math.PI * 0.5],
      [255, 356, Math.PI * 0.45],
    ];
    for (const [bx, bz, rot] of boatSpots) {
      const boat = new THREE.Group();
      boat.position.set(bx, -0.85, bz);
      boat.rotation.y = rot;
      this.root.add(boat);

      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.3, 11.5), woodMat);
      hull.castShadow = true;
      boat.add(hull);
      const bow = new THREE.Mesh(new THREE.ConeGeometry(2.6, 4.6, 4), woodMat);
      bow.rotation.x = Math.PI * 0.5;
      bow.rotation.z = Math.PI * 0.25;
      bow.scale.set(1, 1, 0.4);
      bow.position.set(0, 0.05, 7.6);
      boat.add(bow);
      const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.5, 5.2), deckCreamMat);
      cockpit.position.set(0, 0.72, -0.8);
      boat.add(cockpit);
    }
  }

  // ---------------------------------------------------------------------------
  // NIGHT / SUNSET MODE EMISSIVE SYNC
  // ---------------------------------------------------------------------------
  public setNightMode(darkness: number): void {
    const d = Math.max(0, Math.min(1, darkness));
    this.currentDarkness = d;
    const nightBoost = Math.max(0, (d - 0.18) / 0.82);

    const winIntensity = nightBoost * 0.95;
    for (let i = 0; i < this.nightFacadeMats.length; i++) {
      this.nightFacadeMats[i].emissiveIntensity = winIntensity;
    }

    for (let i = 0; i < this.nightAccentMats.length; i++) {
      const entry = this.nightAccentMats[i];
      entry.mat.emissiveIntensity =
        entry.dayIntensity + (entry.nightIntensity - entry.dayIntensity) * nightBoost;
    }

    if (this.lampBulbMat) {
      this.lampBulbMat.emissiveIntensity = 0.35 + nightBoost * 1.55;
    }
    if (this.lampPoolMat && this.lampPoolInst) {
      const poolOpacity = nightBoost * 0.54;
      this.lampPoolMat.opacity = poolOpacity;
      this.lampPoolInst.visible = poolOpacity > 0.02;
    }

    if (this.treviUplightMat) {
      const upOp = nightBoost * 0.58;
      this.treviUplightMat.opacity = upOp;
      const showUp = upOp > 0.02;
      for (let i = 0; i < this.treviUplightMeshes.length; i++) {
        this.treviUplightMeshes[i].visible = showUp;
      }
    }

    if (this.lighthouseBeamMat) {
      this.lighthouseBeamMat.opacity = 0.08 + nightBoost * 0.4;
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;

    this.oceanTexture.offset.x = (this.elapsed * 0.045) % 1;
    this.oceanTexture.offset.y = (this.elapsed * 0.025) % 1;

    if (this.lakeWaterTex) {
      this.lakeWaterTex.offset.x = (this.elapsed * 0.028) % 1;
      this.lakeWaterTex.offset.y = (this.elapsed * 0.018) % 1;
    }

    // Animated shimmering Trevi Fountain pool caustics + scrolling cascading waterfalls!
    if (this.treviWaterTex) {
      this.treviWaterTex.offset.x = (this.elapsed * 0.03) % 1;
      this.treviWaterTex.offset.y = (this.elapsed * 0.04) % 1;
    }
    if (this.waterfallTex) {
      this.waterfallTex.offset.y = (this.elapsed * 1.35) % 1;
    }
    for (let i = 0; i < this.treviSplashMeshes.length; i++) {
      const sp = this.treviSplashMeshes[i];
      const pulse = 0.85 + 0.28 * Math.sin(this.elapsed * 4.8 + (sp.userData.phase as number));
      sp.scale.setScalar(pulse);
    }

    for (let i = 0; i < this.foamMeshes.length; i++) {
      const fm = this.foamMeshes[i];
      const wave = Math.sin(this.elapsed * 1.8 + i * 1.4) * 1.1;
      if (fm.userData.isHoriz) {
        fm.position.z = fm.userData.baseZ + wave;
      } else {
        fm.position.x = fm.userData.baseX + wave;
      }
    }

    if (this.lighthouseBeamPivot) {
      this.lighthouseBeamPivot.rotation.y = this.elapsed * 0.85;
    }

    if (this.yachtGroup) {
      this.yachtGroup.position.y = -0.45 + Math.sin(this.elapsed * 0.9) * 0.26;
      this.yachtGroup.rotation.z = Math.sin(this.elapsed * 0.7) * 0.013;
    }

    if (this.towerBeaconMat) {
      const blink = 0.65 + 0.35 * Math.sin(this.elapsed * 3.2);
      this.towerBeaconMat.color.setRGB(1.0 * blink, 0.84 * blink, 0.35 * blink);
    }
    if (this.rampChevronMat) {
      const baseOp = 0.82 + this.currentDarkness * 0.14;
      this.rampChevronMat.opacity = Math.min(1, baseOp + Math.sin(this.elapsed * 4.5) * 0.08);
    }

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

    positions.push(cos * innerR, 0, sin * innerR);
    normals.push(0, 1, 0);
    uvs.push(t * uRepeats, 0);

    positions.push(cos * outerR, 0, sin * outerR);
    normals.push(0, 1, 0);
    uvs.push(t * uRepeats, 1);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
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
