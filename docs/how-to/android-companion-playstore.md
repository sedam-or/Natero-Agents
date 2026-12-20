---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
---

# How-To: Build & Release the Natero Android Companion (`.apk` & Google Play)

> **Architecture note:** Natero Desktop is 100% standalone and local-first. **Self-Hosted VPS Mode** is strictly optional; the Android Companion is a thin remote client connecting exclusively over your private Tailscale tailnet (`*.ts.net`) to your own VPS.
>
> **Full UI, Menu, User Journey & Compliance Spec:** See [`docs/reference/android-companion-spec.md`](../reference/android-companion-spec.md) for the complete `S01`–`S14` screen inventory, 5-tab navigation architecture, `UJ-01`–`UJ-10` journeys (happy path → worst case), OWASP MASVS v2 mapping, and SLOs.

This guide summarizes the release workflow for the **Capacitor**-based Android Companion wrapping `desktop/remote-web`.

## 1. Build Architecture & Flavors

- **Shell:** Capacitor wrapping the built `desktop/remote-web` bundle (`React 19` + `Vite` + `@xterm/xterm` + `adaptAnsiForTheme`). Static bundled assets only — zero remote JS download.
- **Flavors (`productFlavors`):**
  - `direct`: GitHub Releases, `releases.natero.web.id`, and optional F-Droid compatibility (zero proprietary GMS/Firebase blobs).
  - `play`: Google Play Store `.aab` (excludes `REQUEST_INSTALL_PACKAGES`).

## 2. Security & Transport Requirements

- `usesCleartextTraffic="false"`, `allowMixedContent="false"`, and `webContentsDebuggingEnabled=false` in release builds.
- Restrict WebSocket and HTTP connections to `^([a-z0-9-]+\.)+[a-z0-9-]+\.ts\.net$` by default (optional explicit toggle for `100.64.0.0/10` CGNAT dev mode).
- Store pairing and 15-minute write/Turbo-approval capability tokens in **Android Keystore (`AES-256-GCM`, StrongBox/TEE)**.
- Require **`BiometricPrompt` (`BIOMETRIC_STRONG | DEVICE_CREDENTIAL`)** before sending write input, CEO handoff approvals, or Turbo commands. Read-only monitoring works without step-up.
- Include a built-in **one-tap Read-Only Demo Mode** so users and Play Store reviewers can evaluate the app without a live private VPS.

## 3. Direct Signed `.apk` Release Checklist

1. Store signing credentials exclusively in encrypted CI Environment secrets (never commit keystores). Use a dedicated direct-release key separate from the Play App Signing upload key.
2. Build `arm64-v8a` and `universal` `.apk` artifacts from the `direct` flavor.
3. Verify `targetSdkVersion = 36`, `compileSdk = 36`, `minSdk = 26`, and **16 KB ELF page alignment** on bundled native `.so` libraries:

   ```bash
   readelf -h path/to/lib.so | grep "Page size"
   ```

4. Generate and attach to GitHub Releases and `releases.natero.web.id/android/latest.json`:
   - `SHA256SUMS`
   - Keyless **Cosign** signature
   - **CycloneDX** SBOM
   - **SLSA L3** build provenance (`actions/attest-build-provenance`)
5. Document clearly that switching between direct `.apk` and Google Play `.aab` requires uninstall/reinstall because signing certificates differ.

## 4. Google Play Store Release Checklist (`.aab`)

- [ ] Build signed `.aab` (`play` flavor) enrolled in **Play App Signing**.
- [ ] Confirm `targetSdkVersion = 36` (Android 16) and 16 KB page-size compliance.
- [ ] **Testing gate:** Personal developer accounts must run a **Closed Test with ≥12 opted-in testers (target 15–20) for 14 consecutive days** before applying for Production access.
- [ ] **Data Safety:** Declare **zero data collected** and **zero data shared**.
- [ ] **Privacy Policy:** Link live [`https://natero.web.id/privacy.html`](https://natero.web.id/privacy.html) inside Play Console and app settings.
- [ ] **Permissions minimalism:** Request only `INTERNET`, `ACCESS_NETWORK_STATE`, runtime `CAMERA` (QR pairing), `USE_BIOMETRIC`, and optional `POST_NOTIFICATIONS`. Do **not** request `REQUEST_INSTALL_PACKAGES` or `QUERY_ALL_PACKAGES` (use targeted `<queries>` for `com.tailscale.ipn`). Defer persistent foreground services from v1.
- [ ] **Content Rating (IARC):** Developer utility (expected Everyone / PEGI 3).
- [ ] **Store listing & reviewer access:** 512×512 flat geometric `N` icon, 1024×500 feature graphic, ≥4 phone + 2 tablet screenshots (Light Glass + Obsidian Dark), and **App Access instructions** pointing reviewers to one-tap **Read-Only Demo Mode**.
- [ ] **Policy framing:** Describe strictly as a *"Self-Hosted Developer Studio & Tailscale Terminal Companion"*.
