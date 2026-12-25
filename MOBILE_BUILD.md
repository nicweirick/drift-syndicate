# Drift Syndicate — Native Mobile Build Guide (iOS & Android)

Drift Syndicate ships as a single codebase targeting **Web**, **iOS**, and **Android** (including **foldables, dual-screen devices, and punch-hole Android flagships**) using **Capacitor 8**.

- **App Name:** `Drift Syndicate: Solar Riviera`
- **App ID (Bundle ID / Application ID):** `com.driftsyndicate.game`
- **Web Assets Directory:** `dist/`
- **Native Plugins:**
  - `@capacitor/haptics` — iOS Taptic Engine & Android vibration feedback
  - `@capacitor/status-bar` — dark style & full-screen status bar hiding
  - `@capacitor/app` — foreground/background lifecycle pause, audio suspend, and Android hardware back-button handling
- **Web Safety & Adaptive Performance:** `src/native/CapacitorBridge.ts` guards all native calls with `isNativeApp()`, falling back cleanly on web browsers (`navigator.vibrate` for haptics, no-op for native shell hooks). `src/native/PerformanceTier.ts` auto-detects device GPU/RAM/viewport tier and dynamically scales rendering budgets to hold 60fps across iPhone, mid-range Android, and foldables.

---

## 1. Prerequisites

| Target | Requirements |
| --- | --- |
| **Shared** | Node.js **22+**, npm **10+** |
| **iOS** | macOS with **Xcode 16+**, Apple Developer Program account (for device testing & TestFlight). Capacitor 8 uses **Swift Package Manager (`ios/App/CapApp-SPM/Package.swift`)**, so CocoaPods (`pod install`) is **not** required. |
| **Android** | **Android Studio** (Ladybug / Meerkat or newer) with Android SDK & **JDK 21**, Google Play Console developer account (for Play distribution). |

---

## 2. Local Development & Syncing Web Assets

```bash
# Install dependencies
npm install

# Run local web dev server (accessible on LAN phones via --host)
npm run dev -- --host

# Build web bundle (TypeScript check + Vite build) AND sync into ios/ and android/
npm run build:mobile
```

Individual Capacitor helper scripts in `package.json`:

| Script | Command | Purpose |
| --- | --- | --- |
| `npm run build:mobile` | `npm run build && npx cap sync` | Compile `dist/` and copy assets + plugin config to both native projects |
| `npm run cap:sync` | `cap sync` | Sync already-built `dist/` and native plugin registries |
| `npm run cap:ios` | `cap open ios` | Open `ios/App/App.xcodeproj` in Xcode (macOS) |
| `npm run cap:android` | `cap open android` | Open `android/` in Android Studio |

> **Note:** Always run `npm run build:mobile` after changing TypeScript, CSS, or assets before archiving a native release. The generated `ios/App/App/public/` and `android/app/src/main/assets/public/` folders are gitignored and refreshed on every sync.

---

## 3. iOS Build & TestFlight Workflow (macOS + Xcode)

The native iOS Xcode project is scaffolded at `ios/` and configured for Swift Package Manager (`ios/App/CapApp-SPM/Package.swift`).

1. **Build and open in Xcode** (on macOS):
   ```bash
   npm install
   npm run build:mobile
   npm run cap:ios
   ```
2. **Wait for Swift Package Manager sync**:
   - Xcode automatically resolves `Capacitor`, `CapacitorApp`, `CapacitorHaptics`, and `CapacitorStatusBar` from `CapApp-SPM/Package.swift` (no `pod install` needed).
   - If Xcode prompts or shows unresolved packages, run **File → Packages → Resolve Package Versions**.
3. **Configure Signing & Capabilities**:
   - Select the **App** project in the Navigator → **App** target → **Signing & Capabilities**.
   - Enable **Automatically manage signing**, select your **Team**, and verify **Bundle Identifier** is `com.driftsyndicate.game` (or update it to match your App Store Connect record).
4. **Set Version & Build Number**:
   - Under **General → Identity**, update **Version** (e.g., `2.0.0`) and increment **Build** (e.g., `1`, `2`, ...) for every TestFlight upload.
5. **Test on a Physical iPhone**:
   - Connect an iPhone, select it as the run destination, and press **Run (`⌘R`)** to verify full-screen status bar hiding, Taptic Engine haptics, touch controls, and background audio pause.
6. **Archive & Upload to TestFlight**:
   - Select **Any iOS Device (arm64)** as the build destination.
   - Choose **Product → Archive**.
   - In the **Organizer** window, select the archive → **Distribute App** → **App Store Connect** → **Upload**.
   - Once Apple finishes processing (typically 5–15 minutes), open **App Store Connect → TestFlight** to assign internal/external testers.

---

## 4. Android Build & Google Play Console Workflow

The native Android Gradle project is scaffolded at `android/` with `applicationId "com.driftsyndicate.game"`.

1. **Build and open in Android Studio**:
   ```bash
   npm install
   npm run build:mobile
   npm run cap:android
   ```
2. **Wait for Gradle Sync**:
   - Allow Android Studio to finish syncing Gradle and downloading Android SDK dependencies.
3. **Update Version Code & Name**:
   - Open `android/app/build.gradle` and increment `versionCode` (integer, must increase on every Play upload) and `versionName` (e.g., `"2.0.0"`).
4. **Test on a Device or Emulator**:
   - Select a connected Android device (USB debugging enabled) or emulator and click **Run (`▶`)** to verify edge-to-edge display, haptics, hardware back-button handling, and background pause.
5. **Generate a Signed Android App Bundle (`.aab`)**:
   - In Android Studio, select **Build → Generate Signed App Bundle / APK...**
   - Choose **Android App Bundle** → **Next**.
   - Select an existing upload keystore (`.jks`) or click **Create new...** to create one. **Keep the keystore file and passwords backed up safely and never commit `.jks`/`.keystore` files to Git.**
   - Choose the **`release`** build variant → **Create**.
   - The signed bundle is written to `android/app/release/app-release.aab`.
   - *(Optional CLI build)*: After configuring `signingConfigs.release` in `android/app/build.gradle`, you can also build headless with:
     ```bash
     cd android && ./gradlew bundleRelease
     ```
6. **Upload to Google Play Console**:
   - Open **Google Play Console** → select **Drift Syndicate** → **Testing → Internal testing** (or **Closed testing** / **Production**).
   - Click **Create new release**, upload `app-release.aab`, add release notes, and roll out to your tester group.

---

## 5. Foldable, Dual-Screen & Android Flagship Testing

Drift Syndicate's native Android configuration and `CapacitorBridge` are tuned for modern foldables and edge-to-edge Android devices:

- **Fold / Unfold Continuity (Galaxy Z Fold, Pixel Fold, Surface Duo):**
  - `android/app/src/main/AndroidManifest.xml` declares `android:resizeableActivity="true"` and handles `orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|locale|layoutDirection|fontScale|screenLayout|density|uiMode|navigation` in `android:configChanges` so folding/unfolding or rotating never restarts `MainActivity` or destroys the active Three.js WebGL context.
  - `getDeviceViewportClass()` in `src/native/CapacitorBridge.ts` classifies `'phone-portrait'`, `'phone-landscape'`, `'foldable-square'` (inner square-ish screens & multi-segment viewports via `visualViewport.segments` / CSS `horizontal-viewport-segments`), `'tablet'`, and `'desktop'`.
  - **How to test:** In Android Studio's **Device Manager**, create a **Resizable (Experimental)** or **7.6" Fold-in with outer display** AVD. Start a drift mission, toggle Folded ↔ Unfolded and Portrait ↔ Landscape mid-run, and confirm WebGL rendering continues smoothly with zero HUD clipping across the hinge.
- **Punch-Hole & Edge-to-Edge Cutouts (Galaxy S24/S25, Pixel 8/9):**
  - `android/app/src/main/res/values/styles.xml` sets `android:windowLayoutInDisplayCutoutMode="shortEdges"` (API 28+) and transparent system bars on both `AppTheme.NoActionBar` and `AppTheme.NoActionBarLaunch`.
  - **How to test:** Enable **Developer Options → Display cutout → Punch hole cutout** (or test on a Pixel 9 / Galaxy S24 AVD in landscape) and confirm the top HUD bar, radio pill, and right-hand touch controls stay clear of the camera cutout via `env(safe-area-inset-*)`.
- **Android Hardware / Gesture Back Button:**
  - `initNativeShell(onAppStateChange, onBackButton)` subscribes to `@capacitor/app`'s `backButton` event on native platforms.
  - **How to test:** Open **Garage**, **Jobs/Records**, or **Settings** on Android and swipe back (or press the system Back button) — confirm it closes the open overlay/drawer or toggles pause instead of exiting the app mid-race; pressing Back again when unhandled cleanly exits.

---

## 6. Adaptive Quality Tiers & 60fps Mobile Performance Budgets

`src/native/PerformanceTier.ts` exposes `Auto / Low / Medium / High` graphics quality tiers calibrated for locked **60fps (`≤ 16.67ms` frame time)** across iOS, mid-range Android, and foldables:

| Tier | Auto-Selected Devices | Max DPR | Shadows | Rim Light | Anisotropy | Traffic / Petals / Smoke | Budget Ceilings (Calls / Tris / Tex) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Low** | Budget Android (≤3 GB RAM, Adreno 5xx, Mali-G52/G57, software fallback) or auto-downgraded | `1.0×` | Off (`0`) | Off (`0.0`) | `1×` | `8` / `0` / `64` | `≤ 95` / `≤ 65k` / `≤ 24` |
| **Medium** | Mid-range Android (Galaxy A54, Pixel 6a–8a, Adreno 6xx, Mali-G68/G78), older iPhones (A12–A13), Foldables (`768×720`, `820×720`) | `1.5×` | `1024²` (car/buildings only, `propCastShadow: false`) | Balanced (`0.35`) | `2×` | `12` / `45` / `112` | `≤ 145` / `≤ 120k` / `≤ 36` |
| **High** | Modern iPhones (A14+ / 6+ cores), Flagship Android (Adreno 730+/8xx, Immortalis-G715+, Xclipse 930+), Desktop GPUs | `2.0×` | `2048²` (full shadows) | Full (`0.55`) | `4×` | `16` / `90` / `160` | `≤ 220` / `≤ 220k` / `≤ 48` |

- **Dynamic Auto-Scaling (`AdaptiveQualityController`)**: When Quality is set to **`Auto`**, a zero-allocation 120-frame rolling monitor ignores background/pause spikes (`>250ms`), waits for a 90-frame warmup, steps down one tier automatically if sustained FPS drops below ~48fps (`avg > 21ms` or `p95 > 28ms`), and can recover upward once after 6 seconds of sustained `≥ 58fps`.
- **Manual Override**: Choosing **Low**, **Medium**, or **High** in Settings pins the tier without automatic overrides.

---

## 7. App Icons & Splash Screens

- **iOS Home Screen / PWA Icon:** A `180×180` full-bleed PNG is provided at `public/apple-touch-icon.png` alongside the scalable vector `public/icon.svg` so iOS Safari "Add to Home Screen" renders cleanly without black corners.
- **Native Store Assets:** Capacitor's default placeholder icons and splash assets are currently included in `ios/App/App/Assets.xcassets/` and `android/app/src/main/res/`. Before public store submission, replace them with production artwork (1024×1024 icon + 2732×2732 splash) or generate all sizes automatically with `@capacitor/assets`:

```bash
npx @capacitor/assets generate --iconBackgroundColor '#f7eedc' --splashBackgroundColor '#2463a8'
```
