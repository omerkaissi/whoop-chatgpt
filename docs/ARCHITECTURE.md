# Architecture

## Components

- **ChatGPT** — client that presents Omer's question and calls the remote MCP server.
- **Cloudflare Worker** — handles WHOOP authorization and admin diagnostics. The OAuth 2.1 authorization server and MCP server are planned for Phase 2.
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

## Planned request flow for one question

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
