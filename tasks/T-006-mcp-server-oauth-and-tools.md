# T-006 · Owner-only MCP server with OAuth and read-only WHOOP tools

| Field | Value |
| --- | --- |
| Phase | P2 · MCP server and tools |
| Branch | `codex/T-006-mcp-server` |
| Codex model | GPT-6.3 Astra, reasoning effort **High**. Start a **new Codex chat**. |
| Depends on | T-005 merged (Gate 1 passed) |
| Author / approver | Claude / Omer |

## Goal

Add a remote MCP endpoint to the existing `whoop-chatgpt` Worker. ChatGPT connects to it with OAuth, and only Omer can authorize it. Omer proves who he is by signing in to WHOOP, and the WHOOP user ID must match the stored owner. The endpoint exposes read-only tools that return Omer's WHOOP data on request and never store it. Connecting it in ChatGPT is Phase 3 (T-007). This task ends with the server deployed and verified by protocol checks.

## Background (verify each item against the live docs, cite them in the PR, and stop on any conflict)

- **ChatGPT auth:** https://developers.openai.com/plugins/build/auth
  - It follows the MCP authorization spec. Protected resource metadata (RFC 9728) is at `/.well-known/oauth-protected-resource`, and unauthenticated requests get a 401 with `WWW-Authenticate: Bearer resource_metadata="..."`.
  - AS metadata is at `/.well-known/oauth-authorization-server` and must include `S256` in `code_challenge_methods_supported`.
  - ChatGPT prefers Client ID Metadata Documents (CIMD). Its `client_id` is `https://chatgpt.com/oauth/client.json` or `https://chatgpt.com/oauth/{callback_id}/client.json`.
  - Redirect URIs are `https://chatgpt.com/connector_platform_oauth_redirect` (used when the AS supports RFC 9207 issuer identification) or `https://chatgpt.com/connector/oauth/{callback_id}`.
  - ChatGPT sends `resource` on the authorize and token requests. Tokens must be bound to it (audience) and checked on every request.
- **ChatGPT developer mode:** https://developers.openai.com/api/docs/guides/developer-mode
  - Tools without `readOnlyHint: true` are treated as write actions. Omer has ChatGPT **Pro**, and Pro supports read-only tools only. Every tool here must be annotated read-only.
  - Keep the server `instructions` self-contained in the first 512 characters.
- **Cloudflare:** Workers OAuth Provider **1.x** (`@cloudflare/workers-oauth-provider`):
  - Changelog: https://developers.cloudflare.com/changelog/post/2026-10-01-workers-oauth-provider-1x/
  - Repo: https://github.com/cloudflare/workers-oauth-provider. Use `OAuthAuthorizationServer` and `OAuthResourceServer`, with CIMD enabled and `resources` set to the MCP URL.
  - Remote MCP guide: https://developers.cloudflare.com/agents/model-context-protocol/guides/remote-mcp-server/. Use the stateless `createMcpHandler` pattern (`McpAgent` is deprecated) with the Streamable HTTP transport.
  - Where the docs show a separate auth Worker behind a Service Binding, prefer one Worker with a named entrypoint if the docs allow it. Record the choice in D-008.
- **Existing code:** `TokenStore` Durable Object (`apps/worker/src/token-store.ts`), `WhoopClient` (`apps/worker/src/whoop/client.ts`), zod models, and `linkGrant` (`apps/worker/src/whoop.ts`).

## Design requirements

1. **URLs.** The MCP resource is `https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev/mcp`, and the issuer is the Worker origin. Existing routes (`/privacy`, `/whoop/*`, `/admin/*`) keep working unchanged.
2. **Clients.**
   - Enable CIMD, and accept only `client_id` URLs under `https://chatgpt.com/oauth/`. Accept only the two ChatGPT redirect URI forms above.
   - Leave Dynamic Client Registration **off**. If ChatGPT cannot connect without it, that becomes a Phase 3 deviation, not a change here.
   - PKCE S256 is required. Implicit flow, client_credentials and password grants are disabled.
3. **Owner sign-in at `/authorize`.**
   - Show a minimal consent page naming the client and the read-only access. On approval, redirect to WHOOP OAuth with the **same full scope set as T-004 (including `offline`)**, an 8-character single-use state, and a new redirect URI `/oauth/whoop-callback`.
   - On return, run the existing exchange and profile lookup.
     - If nothing is linked yet, or the WHOOP `user_id` ≠ stored `owner_whoop_user_id`, show 403 and issue no token. This path must **never** set the owner for the first time.
     - If it matches, **store the new WHOOP grant as a relink**, through the same serialized TokenStore path, and complete the ChatGPT authorization. This is deliberate: a second WHOOP authorization may invalidate the earlier refresh token, so the newest grant must always be the stored one.
   - The pending ChatGPT authorization request is held server-side (keyed by the WHOOP state) and expires in 10 minutes.
4. **Tokens issued to ChatGPT.** Access tokens last 1 hour. Refresh tokens rotate, with an idle expiry of 30 days. Every token is bound to the `/mcp` resource, and the resource server rejects tokens for any other audience. Store provider state the way the 1.x docs recommend (KV or the DO). D-008 records where it lives and confirms that no WHOOP data is stored there.
5. **Tools.** Every tool is annotated `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`. Each has an `inputSchema` and an `outputSchema`, and returns `structuredContent` plus a short text summary.
   - `get_daily_summary({start_date, end_date})` returns one row per WHOOP cycle, joining cycle, recovery and the main sleep. Fields:
     - `date`, `timezone_offset`, `score_state`
     - `strain`, `kilojoule`, `avg_hr_bpm`, `max_hr_bpm`, `step_count`
     - `recovery_score_pct`, `resting_hr_bpm`, `hrv_rmssd_ms`, `spo2_pct`, `skin_temp_c`
     - `sleep_performance_pct`, `sleep_efficiency_pct`, `sleep_consistency_pct`, `respiratory_rate`
     - `time_in_bed_min`, `light_min`, `sws_min`, `rem_min`, `awake_min`, `disturbances`, `sleep_need_min`
     - Nap sleeps are excluded and counted in `naps`.
   - `list_workouts({start_date, end_date, sport_name?})` returns `start`, `end`, `timezone_offset`, `sport_name`, `strain`, `avg_hr_bpm`, `max_hr_bpm`, `kilojoule`, `distance_m`, `altitude_gain_m` and `zone_durations_min`.
   - `list_sleeps({start_date, end_date, include_naps?})` returns the full sleep detail, one row per sleep.
   - `get_body_measurements()` returns `height_m`, `weight_kg` and `max_hr_bpm`.
   - `get_data_coverage()` returns, per resource, the earliest and latest record dates and counts over the last 30 days. It explains in one line what the API cannot provide: Journal, Stress Monitor, VO2 max, Healthspan and continuous heart rate.
6. **Honesty and limits.**
   - Dates are `YYYY-MM-DD`. Ranges are inclusive and at most **400 days** per call (reject longer ranges with a clear error that tells the caller to split the range).
   - If WHOOP returns a field as missing or null, it stays `null`. `score_state` is always passed through. Values are never imputed, estimated or invented.
   - Each result includes `{range, records, truncated, units_note}`. `truncated: true` is set when the T-005 caps are hit.
   - WHOOP errors become a tool error with a clear message and no upstream body. When the WHOOP link itself is broken (refresh failed), the error tells Omer to re-run the connect link from the runbook.
7. **Server instructions** (first 512 characters):
   > "Read-only access to Omer's WHOOP data via the official WHOOP API. Use get_daily_summary for recovery, strain, sleep and steps by day; list_workouts and list_sleeps for detail. Values are WHOOP's own; null means WHOOP has no value. Not available: Journal, Stress Monitor, VO2 max, Healthspan, continuous heart rate."
8. **Privacy and logging.**
   - No tool arguments or results are logged. Only `{event, tool, ok, ms, records}` may be logged.
   - `profile` email and name are never returned by any tool.
   - No WHOOP data is persisted anywhere. Invocation logs stay off.
   - Update `/privacy` to mention ChatGPT access.
9. **Dependencies.** Use `@cloudflare/workers-oauth-provider` 1.x and the MCP SDK / `agents` versions the Cloudflare guide currently uses. Justify each in the PR and pin exact versions in the lockfile.

## OWNER steps (Omer, before Codex deploys)

1. In the WHOOP Developer Dashboard, open the app and add a **second** Redirect URL, keeping the first one:
   `https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev/oauth/whoop-callback`
   Save.
2. Nothing else. No new secrets are needed unless the 1.x docs require a signing key. In that case Codex gives the exact `npx wrangler secret put` command and the command that generates the value locally. Omer runs both, and no value appears in chat or the PR.

## Out of scope

- Connecting in ChatGPT (T-007).
- mTLS client verification and egress-IP allowlists (Phase 4).
- Trend or statistics tools; ChatGPT does the analysis.
- Webhooks, any data storage, and write tools.

## Acceptance criteria (Gate 2)

1. `GET /.well-known/oauth-protected-resource` and `GET /.well-known/oauth-authorization-server` return correct JSON:
   - The resource is exactly the `/mcp` URL.
   - S256 is supported.
   - CIMD is enabled.
   - `registration_endpoint` is absent.
2. `POST /mcp` with no token returns 401 with a `WWW-Authenticate` header that points to the resource metadata.
3. Tests (synthetic) cover:
   - A token for another audience → 401.
   - A non-ChatGPT `client_id` or redirect URI → rejected.
   - A WHOOP sign-in as a different user → 403 and no token.
   - A sign-in when nothing is linked → 403.
   - A matching owner → the relink is stored and the code is issued.
   - Expired or replayed WHOOP state → 403.
   - Each tool's output matches its `outputSchema`.
   - The 400-day limit.
   - Null passthrough.
   - Tool errors carry no upstream body.
   - A log assertion that no arguments or values are logged.
4. A local MCP protocol test (synthetic WHOOP fixtures, test-only token) runs `initialize` → `tools/list` → `tools/call` for every tool. `tools/list` shows all five tools with `readOnlyHint: true`.
5. CI is green and the Worker is deployed. `/admin/status` is still linked, and a manual `POST /admin/refresh` still returns `ok`.
6. The PR contains no measurement values, tokens or user IDs. Live evidence is limited to the metadata JSON, status codes and the tool list.

## Required evidence in the PR

- Doc links for every protocol decision, plus D-008 (OAuth design, client allowlist, storage location, single Worker vs split Worker).
- The full JSON of both metadata documents, and the 401 response headers.
- The `tools/list` output from the local protocol test.
- Test summary, CI link and deploy version ID.
- `docs/ARCHITECTURE.md` (MCP section), `docs/RUNBOOK.md` (how to revoke ChatGPT access and how to re-run sign-in) and `docs/STATUS.md` updated.
