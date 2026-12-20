---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
---

# Reference: Opt-In WASP & TTFH Telemetry Specification

## 1. Defaults & Legal Alignment

- **Default State:** **`OFF`** (`telemetry.enabled = false`). Natero sends **zero** telemetry packets unless a user explicitly toggles opt-in consent.
- **Privacy Frameworks:** Designed for data minimization under **GDPR** (Article 5(1)(c)) and **Indonesia UU PDP No. 27/2022**.
- **Prohibited Fields:** Zero PII, zero emails, zero IP logging on ingest, zero prompts, zero terminal output, zero file contents, zero repository names or filesystem paths, zero API keys or secret references, zero usernames or hostnames.

## 2. Metrics Defined

| Metric | Abbreviation | Definition |
| --- | --- | --- |
| Weekly Active Shipping Projects | `WASP` | Count of distinct ephemeral project hashes completing at least 1 verified multi-agent handoff, review, or accepted task within a 7-day UTC bucket. |
| Time-to-First-Handoff | `TTFH` | Bucketed elapsed minutes from first-run completion to the first completed multi-agent delegation/handoff. |
| Crash-Free Session Flag | `crash_free` | Boolean indicating clean shutdown vs unexpected exit (zero stack traces containing paths). |

## 3. Allowed Payload JSON Schema (Draft 2020-12)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://natero.web.id/schemas/telemetry-event-v1.json",
  "type": "object",
  "additionalProperties": false,
  "required": ["schema_version", "event", "utc_day", "install_cohort_id", "app_version", "os_family"],
  "properties": {
    "schema_version": { "const": "1.0.0" },
    "event": {
      "enum": [
        "onboarding_completed",
        "first_handoff_completed",
        "weekly_shipping_project",
        "session_exited"
      ]
    },
    "utc_day": { "type": "string", "pattern": "^[0-9]{4}-[0-9]{2}-[0-9]{2}$" },
    "install_cohort_id": {
      "type": "string",
      "description": "Random UUID v4 rotated locally every 30 days; never derived from hardware IDs",
      "pattern": "^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$"
    },
    "app_version": { "type": "string", "pattern": "^[0-9]+\\.[0-9]+\\.[0-9]+(-[0-9A-Za-z.-]+)?$" },
    "os_family": { "enum": ["linux", "macos", "windows", "android"] },
    "ttfh_bucket": {
      "enum": ["under_5m", "5m_to_10m", "10m_to_15m", "over_15m"]
    },
    "wing_count_bucket": {
      "enum": ["1", "2_to_3", "4_to_6", "7_plus"]
    },
    "crash_free": { "type": "boolean" }
  }
}
```

## 4. Client-Side Enforcement Rules

1. **Pre-send Allowlist Validation:** Validate every payload against `additionalProperties: false` before network dispatch; drop on mismatch.
2. **Local Preview:** Users can inspect the exact next JSON payload in **Settings -> Privacy -> Telemetry Preview** before enabling or revoking.
3. **Instant Opt-Out & Rotation:** Disabling the toggle immediately halts dispatch and deletes the local `install_cohort_id`.
4. **No Retry Storm:** Best-effort single HTTPS `POST` with short timeout (`3s`) and zero offline disk queue.
5. **No Third-Party SDKs:** Implemented with native minimal JSON POST only; zero analytics/ad/crash vendor SDKs bundled in Desktop or Android.
