# Architecture

## Components

- **ChatGPT** — client that presents Omer's question and calls the remote MCP server.
- **Cloudflare Worker** — hosts WHOOP authorization, admin diagnostics, OAuth discovery, consent, token exchange and the MCP resource.
- **Durable Object** — stores encrypted OAuth tokens, serializes refreshes and runs the read-only WHOOP client on demand.
- **WHOOP API v2** — source of data, accessed with read scopes.
- **Build plane** — the repository holds source and decisions; Codex implements task-scoped changes; GitHub Actions checks pull requests and pushes to `main`.

## WHOOP data client

`apps/worker/src/whoop/` validates [WHOOP v2](https://developer.whoop.com/api/) responses with Zod. The schemas strip unrecognized fields. Reads use GET with redirects disabled. Each attempt gets a token from `TokenStore.getAccessToken()`. A 401 forces one refresh and retry. A 429 allows two retries, each after the [reset interval](https://developer.whoop.com/docs/developing/rate-limiting/) in seconds, capped at 60 seconds. The client tracks the remaining request budget from the response headers.

`listAll` requests up to 25 records per page with inclusive `start` and exclusive `end`. It sends each `next_token` back as `nextToken`. A scan stops at the end of the collection, 2,000 records or 80 pages. Callers can lower the limits. Diagnostics use batches of up to ten pages per Durable Object call to stay within [Cloudflare subrequest limits](https://developers.cloudflare.com/workers/platform/limits/). A batch boundary alone does not truncate a scan.

### Admin diagnostics

`GET /admin/diagnostics` requires the admin bearer credential. The default `range=30d` and `range=180d` use rolling UTC windows. `range=all` omits the lower bound. All collections share one end time.

- The no-store response reports first-attempt statuses, counts, timestamp bounds and score states. Profile and body expose known field names only. Cycles distinguish non-null, null and missing step counts, and check one cycle by ID when available.
- [Recoveries](https://developer.whoop.com/api/#operation/getRecoveryCollection) have no start field. Match each recovery to its sleep by ID in memory and count unmatched starts separately. A missing match contributes no timestamp.
- `truncated` indicates that a limit prevented a complete read. A failed read returns HTTP 502 with structural error information. The Worker discards cursors, join keys and all records at request completion. It never logs or persists measurements.

## MCP

[Decision D-008](DECISIONS.md#d-008--owner-only-mcp-access) describes the two OAuth flows. The Worker serves protected-resource metadata at both `/.well-known/oauth-protected-resource` and `/.well-known/oauth-protected-resource/mcp`. A 401 challenge advertises the latter. Authorization metadata lives at `/.well-known/oauth-authorization-server`. The public token and revocation endpoint is `/oauth/token`.

The OAuth resource server checks bearer tokens through the named `Authorizer` entrypoint on each request. The handler requires `whoop:read` and builds a fresh MCP server with `createMcpHandler` over Streamable HTTP. All five tools declare read-only, non-destructive, idempotent access to a bounded account.

| Tool                    | Result                                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_daily_summary`     | One row per cycle, joined by cycle ID to recovery and non-nap sleep. Prefer the recovery's sleep ID when multiple main sleeps match. Count naps separately. |
| `list_workouts`         | Workouts and heart rate zone durations, with an optional case-insensitive sport name filter.                                                                |
| `list_sleeps`           | Sleep stages, scores and signed sleep need components. Set `include_naps` to include naps.                                                                  |
| `get_body_measurements` | Current snapshot with a null range.                                                                                                                         |
| `get_data_coverage`     | Counts and start-date bounds over 30 UTC dates including today. Recovery bounds use matched sleeps. Profile and body have no history and return nulls.      |

Date ranges cover inclusive UTC start dates up to 400 days. WHOOP receives an exclusive upper bound. For cycle joins only, fetch sleep and recovery from one additional day on each side so overnight sleep and subsequent naps can match across midnight. The cycle selection stays within the requested dates. Keep original offsets and score states. Convert milliseconds to minutes without rounding. Sum the four [signed sleep need components](https://developer.whoop.com/docs/developing/user-data/sleep/) only when all are present. Missing metrics remain null.

The Durable Object reads up to ten pages per RPC. The Worker preserves the original caps across batches and flags partial results as truncated. Only validated records and internal pagination state cross this boundary. Tool results contain a short summary and structured records, never identity fields, cursors or upstream errors. The only tool log fields are event, tool name, success, elapsed milliseconds and record count. Responses use `Cache-Control: no-store`.

## Request flow for one question

1. Omer asks a question in ChatGPT.
2. ChatGPT calls the Worker MCP endpoint with the requested tool and parameters.
3. The Worker validates the request and Omer's authorization.
4. The Worker requests the relevant WHOOP API v2 data through the Durable Object.
5. The Worker returns the requested result to ChatGPT without persisting WHOOP measurements.
6. ChatGPT uses the result to answer Omer.

## Trust boundaries

- ChatGPT and the public Worker endpoint are outside the private Cloudflare storage boundary; the Worker must authenticate and authorize every request.
- The Durable Object encrypts tokens at rest. Diagnostics keep decrypted tokens inside the object for calls to WHOOP.
- WHOOP measurements cross from WHOOP through the Worker to ChatGPT for the requested answer; they are not retained in a project database or repository.
- The build plane handles source and test data only. It must not receive tokens or real WHOOP measurements.
