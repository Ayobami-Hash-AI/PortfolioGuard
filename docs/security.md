# Security and privacy review

The local harness demonstrates the backend. A live deployment also needs the portfolio markup, a trusted identity gateway, a compatible database binding and server-side secret management.

| Risk | Control | Remaining limitation |
| --- | --- | --- |
| Unauthorized dashboard access | Require a hosted identity and the configured owner email | The gateway must strip client-supplied identity headers and set verified values. Never expose the worker directly. |
| Cross-site settings changes | Validate POST origin and use a same-origin form policy | Origin checks do not authenticate non-browser clients. |
| Spurious events | Validate UUIDs, filter common bots, allowlist labels and limit new sessions to 120 per minute | Client events can be fabricated. Analytics are approximate. |
| Alert floods | Claim at most one visit alert per minute and 40 per rolling day | Suppressed alerts are skipped. A provider failure can consume a slot. |
| Credential disclosure | Encrypt the sending key with AES-GCM and a fresh IV. Keep the wrapping key outside the database. | A compromised runtime could access both. Use sending-only permissions and rotate after suspected exposure. |
| Excess retention | Delete visits older than 30 days during recording or dashboard reads | Cleanup depends on traffic. Mailbox and provider retention are separate. |

## Deployment assumptions

The worker expects DB, DASHBOARD_OWNER, REPORT_OWNER and ALERT_WRAP_KEY. The test harness supplies disposable fixtures. Never reuse them in production. The browser script expects the original consent controls and portfolio section IDs. This repository excludes the live site, raw visitor records, account settings and infrastructure credentials.

## Next improvements

I would add scheduled cleanup for idle periods and a delivery-status webhook so the dashboard can distinguish provider acceptance from inbox delivery. I would also test consent withdrawal across multiple open tabs.
