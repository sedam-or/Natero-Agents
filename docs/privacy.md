# 🔒 Natero Privacy Policy & Play Data Safety

**Effective Date:** December 20, 2026
**Applies To:** Natero Desktop (`.AppImage`, `.exe`), Remote Web Companion, and Natero Android Companion (`direct` `.apk`, `play` `.aab`).

## 1. Zero Telemetry & Local-First Guarantee

Natero is **local-first** and licensed under **Apache-2.0**.

- **Zero data collected:** Natero does not operate analytics trackers, advertising SDKs, telemetry beacons, or tracking cookies.
- **Zero data shared:** Project files, prompts, chat histories, and workspace state stay exclusively on the user's machine (or the user's own self-hosted Tailscale node).
- **No forced account:** You can use Natero Desktop and the Android Companion's **Read-Only Demo Mode** immediately with no sign-up required.

## 2. Compliance Posture

This policy is designed to align with **Google Play 2026 Data Safety**, **GDPR**, and **Indonesia UU PDP No. 27/2022**:

| Data Category | Collected | Shared | Storage |
| --- | --- | --- | --- |
| Personal info (name, email) | No | No | None |
| Prompts, code & terminal logs | No | No | Local device / user's Tailscale node |
| Analytics / crash telemetry | No | No | None |
| Cookies / third-party ads | No | No | None |
| Pairing tokens (Android) | No | No | Hardware-backed Android Keystore |

## 3. Minimal Android Permissions

- `INTERNET` — strictly scoped to HTTPS `*.ts.net` endpoints configured by the user.
- `USE_BIOMETRIC` — optional step-up verification before sending mutating CEO prompts.
- `CAMERA` (optional, runtime) — only used when scanning a one-time Tailscale QR pairing code.
- **Zero privileged permissions:** `REQUEST_INSTALL_PACKAGES` and `QUERY_ALL_PACKAGES` are never declared.

## 4. App Access & Reviewer Notes (Google Play)

Reviewers can inspect the complete mobile UI without configuring a VPS or Tailscale account by launching the app directly into the built-in **Read-Only Demo Mode** shown on the initial screen.

## 5. Questions & Contact

Open a discussion or issue at [Natero-Agents on GitHub](https://github.com/sedam-or/Natero-Agents/issues). For vulnerability reports, see [SECURITY.md](../SECURITY.md).
