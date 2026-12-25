export const TEST_DRIVE_DURATION_SEC = 60;
export const TEST_DRIVE_COOLDOWN_MS = 60 * 60 * 1000; // 60 minutes per car
export const TEST_DRIVE_COOLDOWN_STORAGE_KEY = 'drift_syndicate_testdrive_cooldowns_v1';

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return (globalThis as unknown as { localStorage?: Storage }).localStorage ?? null;
    }
  } catch {
    // Ignore restricted storage (e.g. private browsing)
  }
  return null;
}

/**
 * Loads all active (non-expired) per-car Test Drive cooldown expiration timestamps (epoch ms)
 * from localStorage so cooldowns persist across full page reloads.
 */
export function loadTestDriveCooldowns(nowMs: number = Date.now()): Record<string, number> {
  const result: Record<string, number> = {};
  const storage = getSafeStorage();
  if (!storage) return result;

  try {
    const raw = storage.getItem(TEST_DRIVE_COOLDOWN_STORAGE_KEY);
    if (!raw) return result;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return result;

    let pruned = false;
    for (const [carId, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === 'number' && Number.isFinite(val) && val > nowMs) {
        // Guard against wildly corrupted future clock values (> 24h)
        result[carId] = Math.min(val, nowMs + TEST_DRIVE_COOLDOWN_MS * 24);
      } else {
        pruned = true;
      }
    }
    if (pruned) {
      saveTestDriveCooldowns(result, nowMs);
    }
  } catch {
    // Corrupted JSON -> return empty cleanly
  }
  return result;
}

/**
 * Persists active per-car Test Drive cooldown expiration timestamps to localStorage.
 */
export function saveTestDriveCooldowns(
  cooldowns: Record<string, number>,
  nowMs: number = Date.now()
): void {
  const storage = getSafeStorage();
  if (!storage) return;

  const clean: Record<string, number> = {};
  for (const [carId, expiresAt] of Object.entries(cooldowns)) {
    if (typeof expiresAt === 'number' && Number.isFinite(expiresAt) && expiresAt > nowMs) {
      clean[carId] = Math.round(expiresAt);
    }
  }

  try {
    storage.setItem(TEST_DRIVE_COOLDOWN_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Records a 60-minute Test Drive cooldown for `carId`, persists it immediately to localStorage,
 * and returns the updated active cooldown map.
 */
export function recordTestDriveCooldown(
  carId: string,
  nowMs: number = Date.now()
): Record<string, number> {
  const next = loadTestDriveCooldowns(nowMs);
  next[carId] = Math.round(nowMs + TEST_DRIVE_COOLDOWN_MS);
  saveTestDriveCooldowns(next, nowMs);
  return next;
}

/**
 * Removes any stored Test Drive cooldown for `carId` (e.g. once purchased) and persists.
 */
export function clearTestDriveCooldown(
  carId: string,
  nowMs: number = Date.now()
): Record<string, number> {
  const next = loadTestDriveCooldowns(nowMs);
  if (carId in next) {
    delete next[carId];
    saveTestDriveCooldowns(next, nowMs);
  }
  return next;
}

/**
 * Returns remaining cooldown milliseconds for `carId` (0 if ready to test drive!).
 */
export function getTestDriveCooldownRemainingMs(
  carId: string,
  cooldowns?: Record<string, number>,
  nowMs: number = Date.now()
): number {
  const map = cooldowns ?? loadTestDriveCooldowns(nowMs);
  const expiresAt = map[carId];
  if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt)) return 0;
  return Math.max(0, expiresAt - nowMs);
}

/**
 * Returns true if `carId` is currently inside its 60-minute post-Test-Drive cooldown.
 */
export function isTestDriveOnCooldown(
  carId: string,
  cooldowns?: Record<string, number>,
  nowMs: number = Date.now()
): boolean {
  return getTestDriveCooldownRemainingMs(carId, cooldowns, nowMs) > 0;
}

/**
 * Formats remaining cooldown into the user-facing Garage button countdown label,
 * e.g. `"Test again in 42m"`. Returns `""` when expired.
 */
export function formatTestDriveCooldown(remainingMs: number): string {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return '';
  const mins = Math.max(1, Math.ceil(remainingMs / 60000));
  return `Test again in ${mins}m`;
}

/**
 * Produces a lightweight minute-granularity cache signature so the Garage UI
 * updates countdown labels smoothly each minute without unnecessary DOM thrash.
 */
export function getTestDriveCooldownSignature(
  cooldowns?: Record<string, number>,
  nowMs: number = Date.now()
): string {
  const map = cooldowns ?? loadTestDriveCooldowns(nowMs);
  const parts: string[] = [];
  const keys = Object.keys(map).sort();
  for (let i = 0; i < keys.length; i++) {
    const id = keys[i];
    const rem = getTestDriveCooldownRemainingMs(id, map, nowMs);
    if (rem > 0) {
      parts.push(`${id}:${Math.ceil(rem / 60000)}`);
    }
  }
  return parts.join(',');
}
