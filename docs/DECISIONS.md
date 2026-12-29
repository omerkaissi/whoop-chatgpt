# Decisions

## D-001 — Project roles

- **Context:** The project needs clear ownership for architecture, implementation, and approval.
- **Decision:** Omer defined the training questions, privacy requirements and checks for the connector. He used Claude for architecture planning and code review, and Codex for most of the implementation. Omer made the final decisions and handled account access. The repository was the only channel for passing work between the tools.
- **Date:** 2026-12-15
- **Approved by:** Omer

## D-002 — ChatGPT integration

- **Context:** Omer needs to ask questions about WHOOP data in ChatGPT.
- **Decision:** Integrate ChatGPT Pro through a custom remote MCP server with read/fetch access only.
- **Date:** 2026-12-15
- **Approved by:** Omer

## D-003 — Hosting and language

- **Context:** The integration must run in the cloud without relying on Omer's computers.
- **Decision:** Host on Cloudflare Workers and use TypeScript.
- **Date:** 2026-12-15
- **Approved by:** Omer

## D-004 — Data storage

- **Context:** WHOOP measurements should not be retained by this project.
- **Decision:** Fetch measurements from WHOOP on demand. Keep the credentials and sign-in state needed to maintain the connection. Discard measurements and tool results after each request.
- **Date:** 2026-12-15
- **Approved by:** Omer

The [Durable Object](../apps/worker/src/token-store.ts) encrypts the WHOOP access and refresh tokens before saving them in SQLite. It also stores the owner's WHOOP user ID, permissions, token expiry and refresh status. Pending sign-in requests are valid for ten minutes.

The [OAuth provider](../apps/worker/src/mcp/oauth.ts) uses Cloudflare's key-value store (`OAUTH_KV`) for ChatGPT consent, authorization codes, grants and token validation. WHOOP tokens and the owner's WHOOP user ID stay out of KV. A random identifier ties each grant to the current WHOOP link. Removing that identifier from the Durable Object invalidates existing grants, as described in [D-008](#d-008--owner-only-mcp-access).

## D-005 — Webhooks

- **Context:** The first version needs a simple, on-demand data flow.
- **Decision:** Do not use WHOOP webhooks in v1.
- **Date:** 2026-12-15
- **Approved by:** Omer

## D-006 — Toolchain

- **Context:** Contributors and CI need a reproducible JavaScript toolchain.
- **Decision:** Pin Node.js 26 (Active LTS) in `.nvmrc` and `engines.node`; use npm with a committed lockfile.
- **Date:** 2026-12-15
- **Approved by:** Omer

## D-007 — WHOOP v2 read paths and observed history

- **Context** — Gate 1 requires verified paths and the earliest available start for each collection.
- **Decision** — Use these [WHOOP API](https://developer.whoop.com/api/) paths under `https://api.prod.whoop.com/developer`. All seven reads returned HTTP 200 on 2026-12-15 UTC. The `range=all` scan reached the end of every collection without hitting either cap.

| Resource                                                                     | Request                         | Earliest start (UTC)       |
| ---------------------------------------------------------------------------- | ------------------------------- | -------------------------- |
| [Profile](https://developer.whoop.com/api/#operation/getProfileBasic)        | `GET /v2/user/profile/basic`    | N/A                        |
| [Body](https://developer.whoop.com/api/#operation/getBodyMeasurement)        | `GET /v2/user/measurement/body` | N/A                        |
| [Cycles](https://developer.whoop.com/api/#operation/getCycleCollection)      | `GET /v2/cycle`                 | `2025-05-14T22:51:40.858Z` |
| [Cycle detail](https://developer.whoop.com/api/#operation/getCycleById)      | `GET /v2/cycle/{cycleId}`       | N/A                        |
| [Recovery](https://developer.whoop.com/api/#operation/getRecoveryCollection) | `GET /v2/recovery`              | `2025-05-15T10:51:40.858Z` |
| [Sleep](https://developer.whoop.com/api/#operation/getSleepCollection)       | `GET /v2/activity/sleep`        | `2025-05-15T10:51:40.858Z` |
| [Workouts](https://developer.whoop.com/api/#operation/getWorkoutCollection)  | `GET /v2/activity/workout`      | `2025-05-16T22:39:23.359Z` |

Profile, body and single-cycle lookups have no collection history. Recovery uses the start of the [associated sleep](https://developer.whoop.com/api/#operation/getRecoveryCollection). Every recovery matched a sleep. These dates describe the linked account at verification time. They do not establish a WHOOP retention limit.

The [cycle step count](https://developer.whoop.com/docs/developing/user-data/cycle/) was non-null on all 31 cycles returned for `range=30d`. Continue accepting null or missing fields as documented.

- **Date** — 2026-12-15
- **Approval** — Pending Omer's review of T-005.

## D-008 — Owner-only MCP access

- **Decision** — Keep one Worker. [Workers OAuth Provider 1.x](https://developers.cloudflare.com/changelog/post/2026-10-01-workers-oauth-provider-1x/) separates the authorization and resource roles. Use [same-Worker routing](https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/resource-servers.md#same-worker) and a [loopback service binding](https://developers.cloudflare.com/workers/runtime-apis/context/#exports) to the named `Authorizer` entrypoint. This keeps token validation private without a second deployment. Use the [stateless Streamable HTTP handler](https://developers.cloudflare.com/agents/model-context-protocol/guides/remote-mcp-server/) for all five tools.
- **Clients** — Follow [OpenAI authentication](https://developers.openai.com/plugins/build/auth) and [MCP authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization). The issuer is the Worker origin. Its only resource is the exact HTTPS `/mcp` URL. Require this resource at authorization and exchange, then verify audience and expiry on every request. Allow only S256 authorization code flow and rotating refresh with a one-hour access lifetime and a 30-day idle limit. Disable DCR. Require `whoop:read` for MCP.
- **Allowlist** — Validate before fetching client metadata. Accept `https://chatgpt.com/oauth/client.json` with `https://chatgpt.com/connector_platform_oauth_redirect`, or `https://chatgpt.com/oauth/{callback_id}/client.json` with `https://chatgpt.com/connector/oauth/{callback_id}`. Require the same callback ID and a published redirect match. The provider returns the issuer on success and cancellation.
- **Consent and WHOOP** — Use the provider's browser-bound consent flow. Store the approved request in the owner Durable Object for ten minutes with an eight-character WHOOP state and a separate secure browser cookie. Consume it atomically before exchange. Only the original setup route can set the owner. Recheck the profile against that owner and save the newest encrypted WHOOP grant in the refresh queue before issuing a ChatGPT code.
- **Storage** — [Provider state](https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/authorization-server.md) uses [automatically provisioned KV](https://developers.cloudflare.com/workers/wrangler/configuration/#automatic-provisioning) for consent, codes, grants and token validation. KV contains no WHOOP data, credentials or account identifiers. A fixed local subject and random binding tie each grant to the current owner link. Removing the binding revokes access even if records remain in KV. The existing Durable Object retains WHOOP credentials and link metadata. Neither store retains measurements or tool results.
- **Tool contract** — Follow [ChatGPT tool discovery](https://developers.openai.com/api/docs/guides/custom-mcp-server) and [annotation guidance](https://developers.openai.com/plugins/build/mcp-server). Read-only access is a project requirement independent of plan availability.
- **Date** — 2026-12-15 UTC
- **Approval** — Pending Omer's review of T-006.
