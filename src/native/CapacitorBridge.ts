import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Animation, StatusBar, Style } from '@capacitor/status-bar';

export type NativePlatform = 'ios' | 'android' | 'web';
export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'warning';

let appStateListenerHandle: PluginListenerHandle | null = null;

/**
 * Safely returns true when running inside a Capacitor native iOS/Android shell.
 * Always returns false on web (including GitHub Pages and desktop browsers).
 */
export function isNativeApp(): boolean {
  try {
    return Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

/**
 * Safely returns the active runtime platform: 'ios', 'android', or 'web'.
 */
export function getNativePlatform(): NativePlatform {
  try {
    const platform = Capacitor?.getPlatform?.();
    if (platform === 'ios' || platform === 'android') {
      return platform;
    }
    return 'web';
  } catch {
    return 'web';
  }
}

/**
 * Initializes native mobile shell behavior (fullscreen status bar hiding and
 * app lifecycle pause/resume hook). Clean no-op on web browsers.
 */
export async function initNativeShell(
  onAppStateChange?: (isActive: boolean) => void
): Promise<void> {
  if (!isNativeApp()) {
    return;
  }

  // Configure dark status bar & hide for full-screen edge-to-edge gameplay.
  try {
    await StatusBar.setStyle({ style: Style.Dark });
  } catch {
    // Ignore on platforms/OS versions that restrict status bar style changes.
  }

  try {
    await StatusBar.setOverlaysWebView({ overlay: true });
  } catch {
    // Ignored on Android 15+ where edge-to-edge is always enabled.
  }

  try {
    await StatusBar.hide({ animation: Animation.Fade });
  } catch {
    // Ignore if status bar cannot be hidden.
  }

  // Replace any previously registered listener so repeated calls stay idempotent.
  if (appStateListenerHandle) {
    try {
      await appStateListenerHandle.remove();
    } catch {
      // Ignore cleanup errors.
    }
    appStateListenerHandle = null;
  }

  if (onAppStateChange) {
    try {
      appStateListenerHandle = await App.addListener('appStateChange', ({ isActive }) => {
        try {
          onAppStateChange(isActive);
        } catch {
          // Never let a callback error bubble up into Capacitor's native bridge.
        }
      });
    } catch {
      // Ignore if App plugin listener registration fails.
    }
  }
}

const WEB_VIBRATION_PATTERNS: Record<HapticKind, number | number[]> = {
  light: 10,
  medium: 20,
  heavy: 35,
  success: [14, 30, 22],
  warning: [24, 35, 24],
};

/**
 * Triggers native Taptic Engine / Android haptic feedback when running in a
 * Capacitor shell, or falls back to `navigator.vibrate` on supporting browsers.
 */
export function triggerHaptic(kind: HapticKind): void {
  if (isNativeApp()) {
    try {
      switch (kind) {
        case 'light':
          void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
          return;
        case 'medium':
          void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
          return;
        case 'heavy':
          void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {});
          return;
        case 'success':
          void Haptics.notification({ type: NotificationType.Success }).catch(() => {});
          return;
        case 'warning':
          void Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
          return;
      }
    } catch {
      // Ignore native haptic errors.
    }
    return;
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(WEB_VIBRATION_PATTERNS[kind]);
    }
  } catch {
    // Ignore unsupported or blocked browser vibration API calls.
  }
}
