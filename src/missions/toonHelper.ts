import * as THREE from 'three';

let cachedGradientMap: THREE.DataTexture | null = null;

/**
 * 4-step nearest-neighbor toon gradient texture matching Drift Syndicate's
 * crisp cel-shaded art direction.
 */
export function getMissionToonGradient(): THREE.DataTexture {
  if (cachedGradientMap) return cachedGradientMap;
  const bands = new Uint8Array([
    92, 92, 92, 255,
    158, 158, 158, 255,
    218, 218, 218, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(bands, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGradientMap = tex;
  return tex;
}

export function createMissionToonMaterial(
  color: THREE.ColorRepresentation,
  opts?: {
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    depthWrite?: boolean;
  }
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getMissionToonGradient(),
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    side: opts?.side ?? THREE.FrontSide,
    depthWrite: opts?.depthWrite ?? true,
  });
}

const INK_COLOR = 0x141824;

/**
 * Adds crisp dark comic ink edge lines to a mesh.
 */
export function addInkOutline(
  mesh: THREE.Mesh,
  thresholdAngle = 24,
  color = INK_COLOR
): THREE.LineSegments {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const lineMat = new THREE.LineBasicMaterial({ color });
  const lines = new THREE.LineSegments(edges, lineMat);
  lines.renderOrder = 2;
  mesh.add(lines);
  return lines;
}

/**
 * Smooth shortest-angle interpolation on radians.
 */
export function lerpAngle(current: number, target: number, t: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

/**
 * Normalizes an angle to [-PI, PI].
 */
export function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Safely disposes geometries and materials inside an Object3D subtree,
 * without disposing the shared toon gradient texture.
 */
export function disposeSubtree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m) m.dispose();
      }
    }
  });
}
