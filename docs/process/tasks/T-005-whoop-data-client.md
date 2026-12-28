# T-005 · WHOOP read-only data client and Gate 1 evidence

| Field | Value |
| --- | --- |
| Phase | P1 · WHOOP auth and data client |
| Branch | `codex/T-005-whoop-data-client` |
| Codex model | GPT-6.3 Astra, reasoning effort **High**. Start a **new Codex chat**. |
| Depends on | T-004 merged and WHOOP linked |
| Author / approver | Claude / Omer |

## Goal

Add a typed, read-only client for every WHOOP v2 endpoint the project uses, and prove against Omer's real account that each one works. The proof is **structural evidence only**: status codes, counts, date ranges, and whether fields are present. No measurement values.

## Background (verify each path against https://developer.whoop.com/api/ and cite it)

Base `https://api.prod.whoop.com/developer`. Expected v2 paths (from WHOOP's v1→v2 migration guide; confirm exact paths):
- `GET /v2/user/profile/basic` (`read:profile`)
- `GET /v2/user/measurement/body` (`read:body_measurement`)
- `GET /v2/cycle` and `/v2/cycle/{id}` (`read:cycles`). The Cycle object includes optional top-level `step_count` (int32 or null): https://developer.whoop.com/docs/developing/user-data/cycle/
- `GET /v2/recovery` (`read:recovery`)
- `GET /v2/activity/sleep` (`read:sleep`)
- `GET /v2/activity/workout` (`read:workout`)
- Collections: query `limit` (max 25), `start` (inclusive), `end` (exclusive), `nextToken`. Responses return `records` and `next_token`, sorted newest first.
- Rate limits: 100 requests/min and 10,000/day. Headers `X-RateLimit-*`. HTTP 429 when exceeded.
- `score_state` can be `SCORED`, `PENDING_SCORE` or `UNSCORABLE`. `score` is absent unless the state is SCORED.

## Scope

1. `apps/worker/src/whoop/` module:
   - Typed models for all six resources (zod schemas that tolerate unknown fields; `step_count` optional and nullable).
   - `listAll(resource, {start, end, maxRecords})`: pages with `limit=25` and `nextToken`, with a hard cap (default 2,000 records) and a hard page cap.
   - Rate-limit handling: on 429, wait per `X-RateLimit-Reset` (cap 60 s) and retry at most twice. Track remaining calls from headers.
   - On 401: force one token refresh via the TokenStore and retry once, then fail with a typed error.
   - Every call gets its access token from `TokenStore.getAccessToken()`. Nothing caches WHOOP data beyond the request.
2. `GET /admin/diagnostics` (ADMIN_TOKEN auth, as in T-004) returns **structural evidence only**, one block per resource:
   - `http_status` of the first call, `records_returned`, `pages`, `earliest_start`, `latest_start` (timestamps are allowed; they are not measurements).
   - `score_state_counts`.
   - For cycles: `step_count_present` (count of records whose field is non-null), `step_count_null`, `step_count_absent`.
   - For the profile and body endpoints: `fields_present`, a list of key names only.
   - Query parameter `range=30d|180d|all` (default 30d). `all` walks back until the API returns no more records or the cap is hit, and reports `earliest_start` as the history depth.
   - A unit test asserts that the diagnostics output contains no numeric fields from WHOOP scores.
3. Tests with SYNTHETIC fixtures only (`test/fixtures/whoop/*.json`, each with `"_synthetic": true`): paging across 3 pages, a 429 then success, a 401 then refresh then success, `score_state` variants, and `step_count` present, null and absent.
4. Deploy. Then run diagnostics with the Keychain token (as in T-004) for `range=30d`, `range=180d` and `range=all`.
5. Update `docs/ARCHITECTURE.md` (data client section), `docs/DECISIONS.md` (D-007: confirmed endpoint paths and history depth) and `docs/STATUS.md`.

## Out of scope

MCP tools, ChatGPT, trend math, webhooks, any storage of WHOOP data.

## Acceptance criteria (Gate 1)

1. All six endpoints return HTTP 200 for Omer's account.
2. Paging works: `range=180d` for cycles returns about 180 records across several pages.
3. `step_count` is present on recent cycles, or the PR states clearly that it is absent and links the docs (a FAIL to be discussed, not hidden).
4. History depth (`earliest_start` per resource) is recorded in D-007.
5. A 429 and a 401 are handled per tests. CI is green.
6. The diagnostics output and PR contain no measurement values, tokens or user ID.

## Required evidence in the PR

- Endpoint paths as confirmed, with doc links.
- Full diagnostics JSON for the 30d, 180d and all ranges (structural only).
- Test summary, CI link, deploy version ID.
