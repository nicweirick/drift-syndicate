# Drift Syndicate — Native Mobile Build Guide (iOS & Android)

Drift Syndicate ships as a single codebase targeting **Web (GitHub Pages)**, **iOS**, and **Android** using **Capacitor 8**.

- **App Name:** `Drift Syndicate`
- **App ID (Bundle ID / Application ID):** `com.driftsyndicate.game`
- **Web Assets Directory:** `dist/`
- **Native Plugins:**
  - `@capacitor/haptics` — iOS Taptic Engine & Android vibration feedback
  - `@capacitor/status-bar` — dark style & full-screen status bar hiding
  - `@capacitor/app` — foreground/background lifecycle pause & audio suspend hooks
- **Web Safety:** `src/native/CapacitorBridge.ts` guards all native calls with `isNativeApp()`, falling back cleanly on web browsers (`navigator.vibrate` for haptics, no-op for native shell hooks) so the GitHub Pages web build runs with zero errors.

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
   - Select a connected Android device (USB debugging enabled) or emulator and click **Run (`▶`)** to verify edge-to-edge display, haptics, and background pause.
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

## 5. App Icons & Splash Screens

Capacitor's default placeholder icons and splash assets are currently included in `ios/App/App/Assets.xcassets/` and `android/app/src/main/res/`. Before public store submission, replace them with production artwork (1024×1024 icon + 2732×2732 splash on `#141824` background) or generate all sizes automatically with `@capacitor/assets`:

```bash
npx @capacitor/assets generate --iconBackgroundColor '#141824' --splashBackgroundColor '#141824'
```
