# Architecture

## What happens when I ask a question?

I built this connector so I could ask ChatGPT about my WHOOP data. Take this question about the [sample night](../README.md#one-night-two-dates).

> How long was I in bed the night before January 3?

Once connected, ChatGPT can request the January 3 daily summary. The connector checks that ChatGPT has permission to read from my linked account. It then asks WHOOP for that day's records and checks the neighboring dates for sleep and recovery.

In the sample, the night starts at 8 p.m. on January 2 and ends at 1 a.m. on January 3. A search for sleep starting on January 3 would miss it. WHOOP gives the sleep record and the January 3 recovery record the same number, called a cycle ID. The connector uses that number to put them in the same row.

The connector sends that row back to ChatGPT. The time in bed is 300 minutes, so ChatGPT can answer, "You spent five hours in bed."

To see the matching step on your computer, run `npm ci` and `npm run demo` with Node.js 26. The demo reads a local sample file and skips both sign-ins.

## What each part does

ChatGPT turns a question into a request for a specific tool and uses the result to write an answer. The Model Context Protocol (MCP) gives ChatGPT a standard way to find and call those tools.

A Cloudflare Worker runs the connector even when my computer is off. It handles sign-in, checks each tool request and prepares the results. WHOOP's data service (API v2) supplies the records on demand. The connector can read them but can't change them.

### Why there are two sign-ins

First I sign in to WHOOP during setup. This establishes which account is mine and gives the connector permission to read it. WHOOP gives the connector an access token to request data and a refresh token to renew access.

When I connect ChatGPT, I give it separate permission to call the connector's tools. I sign in to WHOOP again so the connector can check the user ID on my profile against the one saved during setup. ChatGPT gets its own token for the connector and never receives my WHOOP tokens.

A Cloudflare Durable Object encrypts the WHOOP tokens before saving them. It handles renewals one at a time so two requests can't overwrite each other's updates. Cloudflare's key-value store (KV) keeps track of ChatGPT's permission. I can [revoke ChatGPT access](RUNBOOK.md#revoke-chatgpt-access) and keep the WHOOP link active.

## Technical reference

### WHOOP data client

The [WHOOP client](../apps/worker/src/whoop/client.ts) validates [WHOOP v2](https://developer.whoop.com/api/) responses with Zod. The schemas strip unrecognized fields. Reads use GET with redirects disabled. Each attempt gets a token from `TokenStore.getAccessToken()`. A 401 forces one refresh and retry. A 429 allows two retries, each after the [reset interval](https://developer.whoop.com/docs/developing/rate-limiting/) in seconds, capped at 60 seconds. The client tracks the remaining request budget from the response headers.

`listAll` requests up to 25 records per page with inclusive `start` and exclusive `end`. It sends each `next_token` back as `nextToken`. A scan stops at the end of the collection, 2,000 records or 80 pages. Callers can lower the limits. Diagnostics use batches of up to ten pages per Durable Object call to stay within [Cloudflare subrequest limits](https://developers.cloudflare.com/workers/platform/limits/). A batch boundary alone does not truncate a scan.

### Admin diagnostics

`GET /admin/diagnostics` requires the admin bearer credential. The default `range=30d` and `range=180d` use rolling UTC windows. `range=all` omits the lower bound. All collections share one end time.

The no-store response reports first-attempt statuses, counts, timestamp bounds and score states. Profile and body expose known field names only. For cycles, the report distinguishes non-null, null and missing step counts. It also reports the status of one cycle lookup by ID when available.

[Recoveries](https://developer.whoop.com/api/#operation/getRecoveryCollection) have no start field. The Worker matches each recovery to its sleep by ID in memory and counts unmatched starts separately. A missing match contributes no timestamp.

`truncated` indicates that a limit prevented a complete read. A failed read returns HTTP 502 with structural error information. The Worker discards cursors, join keys and all records at request completion.

### MCP

[Decision D-008](DECISIONS.md#d-008--owner-only-mcp-access) describes the two OAuth flows. The Worker serves protected-resource metadata at both `/.well-known/oauth-protected-resource` and `/.well-known/oauth-protected-resource/mcp`. A 401 challenge advertises the latter. Authorization metadata lives at `/.well-known/oauth-authorization-server`. The public token and revocation endpoint is `/oauth/token`.

The OAuth resource server checks bearer tokens and the current account link through the named `Authorizer` entrypoint on each `/mcp` request. The handler requires `whoop:read` and builds a fresh MCP server with `createMcpHandler` over Streamable HTTP. All [five tools](../apps/worker/src/mcp/server.ts) declare read-only, non-destructive, idempotent access to one account.

| Tool                    | Result                                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_daily_summary`     | One row per cycle, joined by cycle ID to recovery and non-nap sleep. Prefer the recovery's sleep ID when multiple main sleeps match. Count naps separately. |
| `list_workouts`         | Workouts and heart rate zone durations, with an optional case-insensitive sport name filter.                                                                |
| `list_sleeps`           | Sleep stages, scores and signed sleep need components. Set `include_naps` to include naps.                                                                  |
| `get_body_measurements` | Current height, weight and maximum heart rate with a null range.                                                                                            |
| `get_data_coverage`     | Counts and date bounds over 30 UTC days including today. Recovery bounds use matched sleeps. Profile and body have null counts and dates.                   |

The [date searches](../apps/worker/src/mcp/data.ts) for daily summaries, workouts and sleep accept up to 400 UTC days per call, including both `start_date` and `end_date`. Split longer periods into separate calls. WHOOP receives an exclusive upper bound at midnight after the last date. Only the daily summary fetches sleep and recovery from one additional day on each side so overnight sleep and subsequent naps can match across midnight. The cycle selection stays within the requested dates.

The [row builders](../apps/worker/src/mcp/rows.ts) keep original offsets and score states. They convert milliseconds to minutes without rounding and sum the four [signed sleep need components](https://developer.whoop.com/docs/developing/user-data/sleep/) only when all are present. Missing metrics remain null.

The Durable Object reads up to ten pages per call. The Worker preserves the original caps across batches and flags partial results as `truncated`. It receives validated records and internal pagination state. Tool results contain a short summary and structured records, never identity fields, cursors or upstream errors. The only tool log fields are event, tool name, success, elapsed milliseconds and record count. Responses use `Cache-Control: no-store`.

### Trust boundaries

Only the initial WHOOP setup can establish the owner. The [Durable Object](../apps/worker/src/token-store.ts) uses SQLite for the encrypted WHOOP access and refresh tokens, owner ID, link metadata and pending sign-ins. It keeps decrypted tokens inside the object for WHOOP reads and diagnostics.

The [OAuth provider](../apps/worker/src/mcp/oauth.ts) uses `OAUTH_KV` for ChatGPT consent, authorization codes, grants and token validation. A random binding ties those grants to the current link. WHOOP credentials and the WHOOP user ID stay out of KV.

The connector passes the requested measurements to ChatGPT without logging them or saving a health history. ChatGPT handles the result under its own data controls. The [GitHub Actions workflow](../.github/workflows/ci.yml) checks pull requests and pushes to `main` using synthetic test data. It needs no WHOOP credentials or live measurements.
