# TraceX Mobile App Blocker Architecture (Android & iOS)

No native Android or iOS projects exist in the `tracex` or `tracex-be` repositories.
Web applications cannot enforce OS-level app blocking, Screen Time shields, or Accessibility overlays.

## Android (Future Native Module — Kotlin)

- **Required permissions:**
  - `PACKAGE_USAGE_STATS` (Usage Access) to detect foreground package switches.
  - `SYSTEM_ALERT_WINDOW` (optional overlay) for displaying focus-lock warning cards.
  - `AccessibilityService` (optional, subject to Google Play Policy declaration) strictly for blocking selected distracted apps during active timers.
- **Core components:**
  - Installed app picker (`PackageManager.getInstalledApplications`).
  - Foreground monitor syncing `blockedPackages`, `timerUntil`, and `beastMode` from Firestore `users/{uid}/settings/blocker`.
  - Transparent emergency recovery PIN/countdown so users are never trapped.

## iOS (Future Native Module — Swift / SwiftUI)

- **Required frameworks (requires Apple Developer entitlement):**
  - `FamilyControls` (authorization + `FamilyActivityPicker`).
  - `ManagedSettings` (shielding app categories/tokens and Safari domain restrictions).
  - `DeviceActivity` (schedule/timer-based enforcement and threshold callbacks).
- **Important:** Apple requires explicit Family Controls entitlement approval for App Store distribution.

## Shared Backend Sync

Both platforms should read/write the same per-user Firestore document:
`users/{uid}/settings/blocker`
and report completed focus blocks to `POST /api/sessions`.
