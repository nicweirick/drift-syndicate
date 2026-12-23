import * as THREE from 'three';

/**
 * Creates a smooth, sunlit matte-clay / satin-gouache 3D material tailored to
 * the Solar Riviera aesthetic (zero harsh comic outlines or muddy shadows).
 */
export function createMissionToonMaterial(
  color: THREE.ColorRepresentation,
  opts?: {
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    depthWrite?: boolean;
    roughness?: number;
    metalness?: number;
  }
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts?.roughness ?? 0.42,
    metalness: opts?.metalness ?? 0.1,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    side: opts?.side ?? THREE.FrontSide,
    depthWrite: opts?.depthWrite ?? true,
  });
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
 * Safely disposes geometries and materials inside an Object3D subtree.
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
