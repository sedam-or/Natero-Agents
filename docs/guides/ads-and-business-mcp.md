# Business numbers

![The Cockpit without a connected source](../assets/natero-v230-cockpit.webp)

The Cockpit shows ticket numbers from the project itself. Business numbers appear after an agent has read them from a source you connected and stored them with `metrics_record`. Every number shows its source. Without data it says "No data yet".

Natero turns the **Cockpit** pillar into a zero-fake-data **One-Person Company (OPC) Business & Delivery Command Center**. It combines local multi-agent delivery throughput with live read-only telemetry from **Meta Ads**, **Google Ads**, **Google Analytics 4 (GA4)**, **PostHog**, and **Stripe Billing**.

## 1. Zero-Dependency Edward Tufte SVG Charts (Strict CSP L3)

All Cockpit charts (`desktop/src/components/OpcInsightsDashboard.tsx`) are rendered with pure inline React SVG primitives — zero third-party charting bloat, zero `eval`, and 100% compatible with strict Content Security Policy Level 3.

| Visualization | Formula / Data Source | Honest Empty State |
| --- | --- | --- |
| **Blended MER Sparkline** | `Total Revenue / Total Ad Spend` (Avinash Kaushik) | Shows exact 3-step guide to connect Stripe + Meta/Google Ads MCP |
| **CAC & Payback Strip** | `Total Ad Spend / New Customers`, `CAC / (ARPU × Gross Margin)` | Never displays `NaN`, `Infinity`, or fabricated placeholder revenue |
| **Attribution Drift Flag** | Triggers when `Platform Reported ROAS > 1.35 × Blended MER` | Highlights over-claimed ad platform attribution automatically |
| **Creative Fatigue Watch (CFI)** | Byron Sharp composite of CTR decay, Frequency pressure & CPM inflation | Flags creatives with `CFI > 0.65` for human-approved refresh |
| **Funnel Leak Share Bar** | Peep Laja `LeakShare` across `Impressions → Clicks → Visits → Signups → Activated → Paid` (sums to `100%`) | Identifies the single highest-leverage conversion bottleneck |
| **Fleet Execution & Division Split** | Real local ticket throughput & Engineering / Business / Executive counts | Always live from local workspace state |

## 2. Telemetry Ingestion Ledger (`.natero/metrics/events.ndjson`)

Metrics recorded by agents are appended to `<workspace>/.natero/metrics/events.ndjson` via `desktop/electron/insights/metrics-engine.cjs`.

Each line is strictly schema-validated:

```json
{
  "id": "ev-20261224-01",
  "ts": "2026-12-24T09:00:00.000Z",
  "source": "meta_ads",
  "division": "business",
  "entity": "ugc-hook-03",
  "metric": "ctr",
  "value": 0.015
}
```

- Malformed JSON lines, non-finite numbers (`NaN`, `Infinity`), and unknown fields are rejected cleanly.
- Zero-denominator divisions return `null` rather than throwing or producing `Infinity`.

## 3. Built-In Business & Growth MCP Connectors

Open **Hub → Tools & Ads MCP → Business & Ads MCP** to configure any of the 5 built-in OPC connectors (`desktop/electron/integrations/tool-hub.cjs`):

| Connector ID | Transport | Default Access | Secret Broker Reference Example | Human-Gated Destructive Actions |
| --- | --- | --- | --- | --- |
| `meta_ads` | Remote HTTP (`https://mcp.facebook.com/ads`) or Pipeboard | `read-only` | `env://META_ADS_ACCESS_TOKEN` | `meta:update_budget`, `meta:pause_campaign`, `meta:delete_ad` |
| `google_ads` | stdio (`uvx google-ads-mcp`) | `read-only` | `env://GOOGLE_ADS_DEVELOPER_TOKEN` | `gads:mutate_budget`, `gads:pause_campaign` |
| `ga4` | stdio (`uvx analytics-mcp`) | `read-only` | `env://GOOGLE_APPLICATION_CREDENTIALS` | Read-only analytics query surface |
| `posthog` | Remote HTTP (`https://mcp.posthog.com/mcp`) | `read-only` | `env://POSTHOG_PERSONAL_API_KEY` | `posthog:toggle_feature_flag`, `posthog:delete_cohort` |
| `stripe` | stdio (`npx -y @stripe/mcp`) | `read-only` | `env://STRIPE_RESTRICTED_KEY` (`rk_live_...` via broker only) | `stripe:create_refund`, `stripe:cancel_subscription` |

### Secret Hygiene Enforcement

`validateSecretRef()` refuses raw credentials pasted into config fields, including Stripe restricted/secret keys (`rk_live_`, `sk_live_`), Meta tokens (`EAA...`), Google OAuth tokens (`ya29.`), and Google API keys (`AIza...`). Put the token in an environment variable and enter its name, for example `env://STRIPE_RESTRICTED_KEY`.

## 4. Propose → Confirm Mutation Gate (HMAC-SHA256, 120s TTL)

Autonomous growth agents **cannot** unilaterally spend money, pause live campaigns, or issue refunds.

`createMutationGate()` enforces a two-step cryptographic confirmation handshake:

1. **Propose:** The agent submits an action payload (`toolId`, `action`, `params`, `reason`). Natero signs a payload digest with an ephemeral per-process HMAC-SHA256 secret and returns a single-use `confirmationToken` with a `120s` TTL.
2. **Confirm:** The founder reviews the diff in **Hub → Inbox** and approves with the exact token.
3. **Fail-Closed Guarantees:**
   - Replaying a previously consumed token fails with `TOKEN_ALREADY_USED`.
   - Tampering with any parameter fails with `PAYLOAD_MISMATCH`.
   - Submitting after 120 seconds fails with `TOKEN_EXPIRED`.
