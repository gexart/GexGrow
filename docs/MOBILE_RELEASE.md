# GexPro Mobile Release Manual (iOS & Android)

This document describes the complete build, signing, and submission workflow for **GexPro Mobile** (App ID: `com.gexpro.app`), packaged with **Capacitor** around `@gexpro/app`.

---

## 1. Architecture Overview
- **Core App**: Built SPA from `apps/app` (Vite + React + Tailwind + `@gexpro/ui`).
- **Capacitor Wrapper**: `apps/mobile` (`capacitor.config.ts`, `android/`, `ios/`).
- **Backend API**: Cloudflare Workers (`https://api.gexpro.com`).
- **Auth**: Bearer Access Token + Refresh Token in native secure storage (Keychain on iOS, EncryptedSharedPreferences on Android).
- **Offline Sync**: Native IndexedDB cache with zero-gap terminal series numbering (`GX/{DEVICE}/`).

---

## 2. Hardware & Native Permissions
| Feature | Android Permission | iOS Info.plist Key | Purpose |
|---|---|---|---|
| Camera | `android.permission.CAMERA` | `NSCameraUsageDescription` | Autofocus barcode scanning for fast billing and inventory lookup |
| Bluetooth Printer | `BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN` | `NSBluetoothAlwaysUsageDescription` | ESC/POS 58mm/80mm thermal wireless printing & cash drawer kick |
| Push Notifications | `POST_NOTIFICATIONS` | Push Notifications Capability | Real-time alerts for incoming orders, KOT ready, payment confirmation |
| Biometrics | `USE_BIOMETRIC`, `USE_FINGERPRINT` | `NSFaceIDUsageDescription` | Instant Face ID / Fingerprint app unlock without typing credentials |
| Deep Links | Scheme `gexpro://` | `CFBundleURLTypes` | Deep links for public invoices (`/i/:token`) and payment receipts |

---

## 3. App Store Compliance & Review Requirements
### 3.1 Apple App Store Guideline 5.1.1(v) — Account Deletion
Apple requires that any app supporting account creation must also allow users to initiate account deletion directly within the app.
- **Location**: Profile Screen (`/settings/profile`) -> **Danger Zone & Account Deletion**.
- **Backend**: `DELETE /api/auth/account/delete` revokes all active sessions, anonymizes personal identity, and marks records for deletion under DPDP Act 2023.

### 3.2 Apple Guideline 3.1.3(b) — Multiplatform Services
GexPro is enterprise/business operating software operating across web, desktop, and mobile. Subscriptions are enterprise B2B SaaS managed via corporate billing and are exempt from mandatory Apple In-App Purchases under Guideline 3.1.3(b).

### 3.3 Google Play Data Safety & Apple Privacy Nutrition Labels
- **Data Collected**:
  - Name, Phone, Email (Account Management & Security).
  - Business Transactions & Invoices (Financial Reporting).
  - Approximate Location (Optional geofencing for employee attendance check-in).
- **Data Sharing**: Zero third-party data broker sales. All data is encrypted in transit (TLS 1.3) and at rest (AES-256).

---

## 4. Local Build & Test Instructions

### Step 1: Build the Web SPA
```bash
pnpm --filter @gexpro/app build
```

### Step 2: Sync Capacitor Native Assets
```bash
cd apps/mobile
npx cap sync
```

### Step 3: Test on Android Device / Emulator
```bash
npx cap open android
# Or run direct build:
cd android && ./gradlew assembleDebug
```

### Step 4: Test on iOS Simulator / iPhone
```bash
npx cap open ios
# Opens Xcode workspace: ios/App/App.xcworkspace
```

---

## 5. Automated CI/CD Deployment with Fastlane

GitHub Actions workflow `.github/workflows/mobile-release.yml` triggers on tag push (`git tag v2.0.0 && git push origin v2.0.0`):

1. **Google Play Internal Testing Track**:
   - Compiles Android App Bundle (`app-release.aab`).
   - Signs with production release keystore.
   - Uploads to Google Play Console via Fastlane `upload_to_play_store(track: "internal")`.

2. **Apple TestFlight**:
   - Provisions certificates via Fastlane `match`.
   - Builds archive `App.xcarchive`.
   - Uploads to App Store Connect via Fastlane `upload_to_testflight`.

