import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Animation, StatusBar, Style } from '@capacitor/status-bar';

export type NativePlatform = 'ios' | 'android' | 'web';
export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'warning';
export type DeviceViewportClass =
  | 'phone-portrait'
  | 'phone-landscape'
  | 'foldable-square'
  | 'tablet'
  | 'desktop';

interface SegmentedVisualViewport extends VisualViewport {
  segments?: readonly DOMRect[];
}

let appStateListenerHandle: PluginListenerHandle | null = null;
let backButtonListenerHandle: PluginListenerHandle | null = null;

/**
 * Safely returns true when running inside a Capacitor native iOS/Android shell.
 * Always returns false on web (including desktop & mobile browsers).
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
 * Classifies the active viewport into a responsive device form factor,
 * supporting dual-screen/foldable inner screens (Galaxy Z Fold, Pixel Fold,
 * Surface Duo / iPhone Duo via aspect ratio or visualViewport/CSS segments)
 * as well as tall 20:9 / 21:9 Android phones.
 */
export function getDeviceViewportClass(): DeviceViewportClass {
  try {
    if (typeof window === 'undefined') {
      return 'desktop';
    }

    const vv = window.visualViewport as SegmentedVisualViewport | null | undefined;
    const width = Math.max(1, Math.round(vv?.width || window.innerWidth || 1280));
    const height = Math.max(1, Math.round(vv?.height || window.innerHeight || 720));
    const minDim = Math.min(width, height);
    const maxDim = Math.max(width, height);
    const aspect = width / height;

    // Dual-screen / foldable hardware segment detection (VisualViewport Segments API
    // or CSS Viewport Segments media queries).
    const hasMultiSegments =
      (Array.isArray(vv?.segments) && vv.segments.length > 1) ||
      Boolean(
        typeof window.matchMedia === 'function' &&
          (window.matchMedia('(horizontal-viewport-segments: 2)').matches ||
            window.matchMedia('(vertical-viewport-segments: 2)').matches)
      );

    if (hasMultiSegments) {
      return 'foldable-square';
    }

    // Square-ish unfolded inner displays (e.g. 768x720, 820x720, 884x768).
    if (aspect >= 0.85 && aspect <= 1.35 && minDim >= 600 && maxDim <= 980) {
      return 'foldable-square';
    }

    const isTouchDevice =
      isNativeApp() ||
      Boolean(
        typeof window.matchMedia === 'function' &&
          window.matchMedia('(pointer: coarse)').matches
      ) ||
      (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0);

    // Phones — covers standard iPhones and ultra-tall 20:9 / 21:9 Android phones
    // (e.g. 360x800, 412x915, 800x360, 915x412) in both portrait & landscape.
    if (minDim < 600) {
      return width < height ? 'phone-portrait' : 'phone-landscape';
    }

    if (isTouchDevice && maxDim <= 1366) {
      return 'tablet';
    }

    return 'desktop';
  } catch {
    return 'desktop';
  }
}

/**
 * Initializes native mobile shell behavior:
 * - Fullscreen dark status bar hiding
 * - App foreground/background lifecycle hook (`onAppStateChange`)
 * - Android hardware back-button hook (`onBackButton` returning `true` when
 *   handled in-app, e.g. closing an open modal/drawer or pausing; otherwise
 *   exits cleanly when there is no web history left to pop)
 *
 * Clean no-op on web browsers.
 */
export async function initNativeShell(
  onAppStateChange?: (isActive: boolean) => void,
  onBackButton?: () => boolean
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

  // Replace any previously registered listeners so repeated calls stay idempotent.
  if (appStateListenerHandle) {
    try {
      await appStateListenerHandle.remove();
    } catch {
      // Ignore cleanup errors.
    }
    appStateListenerHandle = null;
  }

  if (backButtonListenerHandle) {
    try {
      await backButtonListenerHandle.remove();
    } catch {
      // Ignore cleanup errors.
    }
    backButtonListenerHandle = null;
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

  if (onBackButton) {
    try {
      backButtonListenerHandle = await App.addListener('backButton', ({ canGoBack }) => {
        try {
          const handled = Boolean(onBackButton());
          if (!handled && !canGoBack) {
            void App.exitApp().catch(() => {});
          }
        } catch {
          // Never let a callback error bubble up into Capacitor's native bridge.
        }
      });
    } catch {
      // Ignore if App plugin backButton listener registration fails.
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
