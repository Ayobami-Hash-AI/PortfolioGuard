# PortfolioGuard

**Consent-based web analytics and email alerts** · Ayobami Odulaja · December 2026

I wanted to know which projects people explored on [my portfolio](https://ayobamiodulaja.com) without asking them to identify themselves. I built a visit tracker that starts after opt-in, a private dashboard and an email alert for new sessions. I verified the first live alert by matching the dashboard entry to the message in my inbox.

## Dashboard in production

![Portfolio insights showing one opted-in visit, 15 seconds of active time and connected email alerts](docs/dashboard-summary.webp)

One session counted as a single visit even though the visitor viewed both About and Projects. I cropped the individual visit log from this screenshot for privacy.

This repository contains a sanitized version of the analytics code. I replaced production hostnames in the code, shortened the list of tracked links and generated a [dashboard preview](docs/dashboard.html) from synthetic data. Download the HTML file and open it locally to view it.

## Run the checks

With Node.js 24, run `node test.mjs` from the project root. No package installation, account or API key is needed. The test harness runs the worker against in-memory SQLite and intercepts outgoing email requests. Use `node test.mjs --preview` to regenerate the preview.

## Architecture

```mermaid
flowchart LR
  V[Visitor] --> C{Analytics consent}
  C -->|Decline| X[No visit sent]
  C -->|Allow| B[Browser collector]
  B --> W[Event handler]
  W --> D[(SQLite)]
  W -->|New session within limits| R[Resend]
  R --> M[Owner inbox]
  O[Owner] --> A[Hosted sign-in]
  A --> P[Private dashboard]
  P --> D
```

## What happens during a visit

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Worker
  participant D as Database
  participant R as Email API
  B->>W: Opted-in session with random ID
  W->>D: Insert if new and update activity
  W-->>B: 204
  opt New session with alerts enabled
    W->>D: Claim an alert within rate limits
    opt Claim succeeds
      W->>R: Send summary
      R-->>W: API response
      W->>D: Record acceptance or failure
    end
  end
  B->>W: Same session, more activity
  W->>D: Update existing row
```

I use a session ID to group activity for up to 30 minutes. A returning session means the browser previously opted in. It cannot tell me who visited. The application stores country, device class, operating system, browser family, referral category, active seconds and selected section and link labels. The visits table omits IP addresses, full referrer URLs and raw user-agent strings.

## What I tested

| Scenario | Expected result |
| --- | --- |
| Signed out or wrong account | 401 or 403 |
| Missing, null or unrelated form origin | Settings unchanged and no email |
| Bot, Global Privacy Control or Do Not Track | No new visit |
| Repeat event and another session within a minute | Two visits and one visit alert |
| Unrecognized link or malformed ID | Label dropped or request rejected |
| Test credential | Encrypted in storage and absent from dashboard HTML |

## What I learned

The setup form initially returned HTTP 403. I traced a likely cause to a referrer policy that could suppress the form origin. I switched the policy to same-origin and kept the server check. After redeployment I confirmed the connection and checked actual inbox delivery separately. An accepted API request alone cannot prove delivery.

## Explore the code

- [Browser collector](src/visits.js) handles consent, activity and session updates on the portfolio page.
- [Serverless worker](src/worker.js) processes events, restricts dashboard access and sends alerts.
- [Database schema](schema.sql) defines visit and encrypted configuration storage.
- [Test harness](test.mjs) supplies synthetic requests, mock email and a local database.
- [Security notes](docs/security.md) cover trust boundaries and remaining risks.

I used ChatGPT and Codex to help implement, debug, test and document this project. I chose the requirements, configured the domain and email service, and validated the live workflow.
