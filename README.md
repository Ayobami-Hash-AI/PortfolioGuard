# PortfolioGuard

**Consent-based web analytics and automated email alerts**  
[Ayobami Odulaja](https://github.com/Ayobami-Hash-AI) · [Live portfolio](https://ayobamiodulaja.com) · December 2026

I built PortfolioGuard to answer two questions about my portfolio. Which sections do visitors explore, and which projects or credentials do they click? I wanted to measure engagement while keeping visitor identities out of the analytics database.

I deployed a JavaScript collector and a serverless backend, built a private dashboard, and connected the Resend API to my inbox. I verified the full workflow by matching a live session in the dashboard to the alert I received by email.

## What a visit looks like

![PortfolioGuard dashboard showing one opted-in session, 53 seconds of active time, four sections viewed and one credential link clicked](docs/dashboard-summary.webp)

In this example, the browser recorded **53 seconds of active time** across About, Projects, Credentials and Professional Development. The visitor clicked the ServiceNow Welcome Micro-Certification link. All four section views and the click counted toward **one visit**.

That distinction shaped my design. I wanted to know how many sessions reached a section, so scrolling back to Projects multiple times during the same session still counts once.

## My role

I defined the measurements and privacy controls, configured the custom domain and DNS, connected the email service, and tested the deployed system. I used ChatGPT and Codex to help write the JavaScript, SQL, automated tests and documentation.

| Component | What I implemented |
| --- | --- |
| [Browser collector](src/visits.js) | I used the Intersection Observer API to detect visible sections, recorded selected link clicks and estimated active time from page visibility and recent interaction. |
| [Event processing](src/worker.js) | I built a POST endpoint that validates session IDs and event fields, filters common bots, and classifies device, operating system, browser and country from request metadata. |
| [SQL storage](schema.sql) | I used a random session ID as the primary key so activity updates can enrich an existing visit. I indexed the start time for date-range queries and kept encrypted email configuration in a separate table. |
| Private dashboard | I built 7-day and 30-day views in Ottawa time to compare traffic sources, section engagement, link clicks, countries and returning sessions. |
| Email automation | I connected Resend to send a summary when an eligible session begins. I recorded the provider response separately from the visit so I could review alert status. |

## Architecture

```mermaid
flowchart LR
    A[Portfolio visitor] --> B{Analytics opt-in}
    B -->|Declined| C[No analytics sent]
    B -->|Accepted| D[Browser collector]
    D -->|POST /api/visit| E[Serverless worker]
    E -->|Insert or update| F[(SQL database)]
    E -->|Eligible new session| G[Resend API]
    G --> H[Owner inbox]
    I[Owner] --> J[Hosted sign-in]
    J --> K[Owner authorization]
    K --> L[Private dashboard]
    F -->|Session summaries| L
```

### How I handled repeat events

1. **Start a session.** After opt-in, the collector generates a random UUID and stores the session in the browser tab. A separate local flag indicates whether that browser previously opted in.
2. **Update activity.** While the page is visible and the visitor has interacted recently, the collector sends updates every 15 seconds. It also sends updates on tracked clicks and when the page becomes hidden.
3. **Consolidate records.** The worker inserts a new row only when the session ID is new and capacity permits. Subsequent updates use the same ID. The collector starts a fresh session after 30 minutes.
4. **Control notifications.** Only a new row can trigger an alert. A conditional SQL update reserves the alert before the worker contacts Resend, so repeated activity updates do not generate extra emails.

The initial alert includes the visit time, country, device, operating system, browser and referral category. Later clicks and engagement time appear in the dashboard as the session develops.

## Security and privacy decisions

| Design goal | Control |
| --- | --- |
| Respect visitor preferences | The collector requires opt-in. Both the browser and worker check for Global Privacy Control and Do Not Track signals. |
| Limit stored information | I store referral categories and approved link labels. The visits table excludes names, email addresses, IP addresses, full referrer URLs and raw user-agent strings. |
| Restrict access | I require a hosted sign-in and check the authenticated account against the configured owner before displaying analytics or changing alert settings. |
| Protect credentials | I encrypt the Resend sending key with AES-GCM and a fresh initialization vector. The encryption key stays outside the database. |
| Limit unwanted input and alert volume | I use parameterized SQL, allowed values and request-origin checks. I cap new sessions at 120 per minute and visit alerts at one per minute and 40 per rolling 24 hours. |
| Limit retention | Recording visits and opening the dashboard trigger cleanup of session records older than 30 days. |

**How to interpret the data.** A returning session indicates previous opt-in on that browser. Active time is an estimate, and a click confirms an interaction with a link. The application cannot establish the visitor’s identity or whether they completed an action on another site.

[Read the threat model and deployment assumptions](docs/security.md)

## Validation

I checked the live deployment and the backend separately. In production, I confirmed that the dashboard reflected section views, active time and a credential click. I checked the corresponding email in my inbox because an API acceptance alone does not prove delivery.

For repeatable checks, I used an in-memory SQLite database and a mock email service.

| Automated check | Verified behavior |
| --- | --- |
| Dashboard access | Signed-out requests receive HTTP 401. A signed-in account other than the owner receives HTTP 403. |
| Form submissions | Empty, null and unrelated origins are rejected before credentials are saved or email is sent. |
| Event filtering | Bot traffic and privacy signals create no visit. Malformed session IDs are rejected and unapproved labels are excluded. |
| Session and alert limits | Repeated updates and a second session within a minute produce two visit records and one visit alert. |
| Credential handling | The test sending key does not appear in plaintext in the stored configuration or dashboard HTML. |

### Run the tests locally

From the repository root, use Node.js 24. The [test harness](test.mjs) requires no package installation, live credentials or external email account.

```sh
node test.mjs
```

To generate an offline dashboard with synthetic sessions, run `node test.mjs --preview` and open [docs/dashboard.html](docs/dashboard.html) in a browser.

The public code uses example hostnames and a shortened list of tracked links. The screenshot above shows the deployed dashboard. The offline preview uses test data and has no connection to the private database.
