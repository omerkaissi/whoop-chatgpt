# T-002 · Throwaway read-only ping MCP server (Gate 0 spike)

| Field | Value |
| --- | --- |
| Phase | P0 · Foundations and spike |
| Branch | `codex/T-002-ping-mcp-server` |
| Codex model | GPT-6 Luna, reasoning effort **High** |
| Depends on | T-001 merged |
| Author / approver | Claude / Omer |

## Goal

Prove, before any WHOOP work, that ChatGPT Pro on Omer's account accepts a custom remote MCP server hosted on Cloudflare Workers and calls its tool in an ordinary chat, on chatgpt.com, the ChatGPT Mac app and (if possible) iPhone. The server returns no personal data and will be deleted after Gate 0.

## Approval already given

Omer approved creating a free Cloudflare account. This task exposes a **public, unauthenticated endpoint** that returns only a fixed status message and the server time. Omer approves that exposure by merging this task file. No paid Cloudflare plan.

## Scope

1. Create the Worker in `spike/ping-mcp/` (its own `package.json` and `wrangler.jsonc`), so it can be deleted cleanly later. Worker name: `<ping-worker-name>`.
2. Before writing code, read Cloudflare's current docs for building a remote MCP server on Workers and use the currently recommended, non-deprecated API (as of December 2026 the docs list the MCP handler API and mark `McpAgent` as deprecated; verify). Record the package names and versions you chose, with the doc URLs, in the PR.
3. Transport: Streamable HTTP at path `/mcp`. Stateless is fine.
4. Exactly one tool:
   - name `ping`, title "Ping", description "Health check for the WHOOP integration test server. Returns a fixed status and the server time. Contains no personal data."
   - no input parameters
   - annotations: `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false`
   - returns text content: `{"status":"ok","server":"<ping-worker-name>","time":"<ISO-8601 UTC>"}`
5. No authentication (anonymous tool). No logging of request bodies. No other routes except `/mcp`; everything else returns 404.
6. Tests (Vitest; use Cloudflare's Workers Vitest integration if straightforward, otherwise test the handler directly): `tools/list` returns exactly `ping` with `readOnlyHint: true`; `tools/call ping` returns status `ok`; `GET /` returns 404.
7. Make the root `npm test`, lint and typecheck also cover `spike/ping-mcp/` (or add it to CI explicitly). CI must stay green.
8. Deploy:
   - **OWNER**: Omer runs `npx wrangler login` in `spike/ping-mcp/` and completes the browser sign-in. Codex must not handle Cloudflare credentials.
   - Codex then runs `npx wrangler deploy` and records the `workers.dev` URL and version ID.
9. Verify with MCP Inspector from the terminal (`npx @modelcontextprotocol/inspector@latest` in CLI mode against `https://<ping-worker-host>/mcp`): list tools, call `ping`.
10. Add `docs/process/GATE-0-CHECKLIST.md` containing the owner steps below, with the deployed URL filled in, and update `docs/STATUS.md`.

## Owner steps after merge (put these in `docs/process/GATE-0-CHECKLIST.md`)

1. On chatgpt.com: Plugins, then the plus button, then **Add custom MCP server**. Name: `WHOOP ping test`. Connection: Public endpoint, URL `https://<ping-worker-host>/mcp`. Authentication: none. Read the risk warning, confirm, then **Create as a plugin**. Check that the tool `ping` is listed.
2. In a new ordinary chat on chatgpt.com, ask: "Use WHOOP ping test to ping the server." Expect a reply quoting status ok and a time.
3. Repeat in the ChatGPT **Mac app** (new chat).
4. Repeat in the ChatGPT **iPhone app** (new chat).
5. Report to Claude, for each of web / Mac / iPhone: works, not offered, or error (with the error text). No screenshots containing personal data.

## Out of scope

Any WHOOP code, OAuth, Durable Objects, custom domains, GitHub Actions deploys, paid plans.

## Acceptance criteria

1. The Worker is deployed at a `workers.dev` URL and responds on `/mcp`; any other path returns 404.
2. MCP Inspector CLI lists exactly one tool, `ping`, with `readOnlyHint: true`, and the call returns status `ok`.
3. Tests for the three behaviors in scope item 6 pass; CI is green.
4. No secrets, credentials or account IDs committed (the `workers.dev` URL is fine).
5. `docs/process/GATE-0-CHECKLIST.md` exists with the real URL; `docs/STATUS.md` updated.

## Required evidence in the PR

- Chosen packages, versions and the Cloudflare doc URLs used.
- `wrangler deploy` output (trimmed: URL and version ID; no account ID).
- MCP Inspector CLI output for tools/list and tools/call.
- Test summary and CI run link.
- `curl -s -o /dev/null -w '%{http_code}' "https://<ping-worker-host>/"` result (expect 404).
