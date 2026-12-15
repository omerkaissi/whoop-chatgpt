# T-004 · WHOOP sign-in and encrypted token store

| Field | Value |
| --- | --- |
| Phase | P1 · WHOOP auth and data client |
| Branch | `codex/T-004-whoop-auth` |
| Codex model | GPT-6.3 Astra, reasoning effort **High**. Start a **new Codex chat**. |
| Depends on | T-003 merged; OWNER pre-steps below done |
| Author / approver | Claude / Omer |

## Goal

Create the production Worker `whoop-chatgpt`. Let Omer link his WHOOP account once through WHOOP's official OAuth flow, and keep that link alive automatically. Tokens are stored encrypted in a Durable Object that serializes every refresh. No WHOOP data is returned to anyone in this task.

## Background (verified against WHOOP docs, Dec 2026; re-check and cite in the PR)

- Authorization URL `https://api.prod.whoop.com/oauth/oauth2/auth`; token URL `https://api.prod.whoop.com/oauth/oauth2/token`.
- Scopes to request: `offline read:profile read:body_measurement read:cycles read:recovery read:sleep read:workout`. A refresh token is issued **only** with `offline`.
- `state` is required for CSRF protection, and WHOOP's docs say a self-generated state must be **8 characters**.
- Access tokens are short-lived, with `expires_in` in seconds. **Refresh tokens rotate**: each refresh returns a new refresh token and invalidates the old one. Of two concurrent refreshes, the second fails.
- Refresh request: POST form-encoded `grant_type=refresh_token`, `client_id`, `client_secret`, `scope=offline`, `refresh_token`.
- Docs: https://developer.whoop.com/docs/developing/oauth/ and https://developer.whoop.com/docs/tutorials/refresh-token-javascript/

## OWNER pre-steps (Omer, before running this task)

1. In the WHOOP Developer Dashboard (https://developer.whoop.com), create an app:
   - Name: `Omer ChatGPT link (personal)`
   - Scopes: all six read scopes above, plus offline if it is listed separately.
   - Redirect URL: `https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev/whoop/callback`
   - Privacy policy URL: `https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev/privacy` (this task creates that page).
   - Webhook URL: leave empty.
   - Save the Client ID and Client Secret in your password manager. Do not paste them anywhere else.

Secrets are set later, when Codex stops after the first deploy (see "OWNER steps after deploy").

## Scope

1. **New Worker** in `apps/worker/` (TypeScript, its own `wrangler.jsonc`), name `whoop-chatgpt`, on `workers.dev`. Include it in root lint, typecheck, test and format.
2. **Durable Object `TokenStore`** (SQLite-backed; allowed on the Workers free plan). It is a single instance (`idFromName("owner")`) and holds:
   - `owner_whoop_user_id`: set on the first successful link, and never changed except through the reset in item 7.
   - `access_token`, `refresh_token`, `expires_at`, `scope`, `linked_at`, `last_refresh_at`, `last_refresh_status`.
   - Both tokens are encrypted with AES-256-GCM (WebCrypto) under `TOKEN_ENC_KEY`, with a random 12-byte IV per value.
   - Method `getAccessToken()`: returns a valid access token, refreshing first if it expires within 5 minutes. The refresh runs inside the DO so it is serialized. If a refresh is already in flight, callers await the same promise. The new refresh token is persisted **before** the access token is returned. On refresh failure, record the status and throw a typed error; never retry in a loop.
3. **Routes** (all other paths 404):
   - `GET /privacy`: a short static privacy notice: personal use by one person; data is read on request and never stored; tokens are encrypted; and how to revoke access (WHOOP app settings, or the revoke step in the runbook).
   - `GET /whoop/connect?code=<SETUP_CODE>`: constant-time compare against `SETUP_CODE`, else 403. Generates an 8-character random `state`, stores it in the DO with a 10-minute expiry, and redirects to WHOOP's authorize URL with the scopes above.
   - `GET /whoop/callback`: validates and consumes `state` (single use), exchanges the code, then calls the WHOOP basic profile endpoint to read `user_id`. If no owner is set, sets it. If an owner is set and differs, returns 403 and stores nothing. On success, shows a plain page saying "WHOOP linked" with no data.
   - `GET /admin/status` with `Authorization: Bearer <ADMIN_TOKEN>` (constant-time compare, else 401). Returns JSON with structural fields only: `linked` (bool), `scope`, `access_token_expires_in_s`, `last_refresh_at`, `last_refresh_status`, `linked_at`. **Never** tokens, user ID, or any WHOOP data.
   - `POST /admin/refresh` (same auth): forces one refresh and returns the same structural JSON.
4. **Cron trigger** once a day (e.g. `17 4 * * *`): calls `getAccessToken()` with a forced refresh to keep the grant alive. It logs one structured line: `{event:"keepalive", ok, status}`.
5. **Logging**: structured JSON only. Never log URLs with query strings, headers, bodies, tokens, codes, state or user IDs.
6. **Tests** (Vitest, Cloudflare Workers pool if practical; mock WHOOP with synthetic responses only):
   - Encryption round-trip, and a ciphertext differs per write.
   - Concurrent `getAccessToken()` calls produce exactly one refresh request.
   - The rotated refresh token is persisted, and the old one is never reused.
   - Refresh failure sets the status and throws, without looping.
   - Callback with an unknown or reused state gives 403. A different WHOOP user than the owner gives 403 and changes nothing.
   - `/whoop/connect` with a wrong code gives 403. `/admin/*` without a valid token gives 401.
   - `/admin/status` output contains no token-like strings (assert on the keys).
7. **Runbook** (`docs/RUNBOOK.md`): fill in Deploy, Rotate secrets (incl. rotating `TOKEN_ENC_KEY`, which requires re-linking), and Re-authorize WHOOP (how to clear the owner and tokens with a documented one-off admin command or DO reset, and re-run connect).
8. **Deploy** with `npx wrangler deploy` from `apps/worker/` (uses Omer's existing login). The Worker must deploy without secrets and answer 503 on `/whoop/*` and `/admin/*` until they exist. Then stop and ask Omer for the OWNER steps below.

## OWNER steps after deploy (Codex stops and asks for them)

1. Set the Worker secrets in a terminal. Each `secret put` command prompts for the value; paste it there, never into a chat:
   - `npx wrangler secret put WHOOP_CLIENT_ID --name whoop-chatgpt`
   - `npx wrangler secret put WHOOP_CLIENT_SECRET --name whoop-chatgpt`
   - `openssl rand -base64 32 | npx wrangler secret put TOKEN_ENC_KEY --name whoop-chatgpt` (the value is never shown; rotating it means re-linking WHOOP)
   - Run `openssl rand -hex 16` and save the output in your password manager as **WHOOP setup code**, then run `npx wrangler secret put SETUP_CODE --name whoop-chatgpt` and paste it.
   - Run `openssl rand -hex 24` and save it in your password manager as **WHOOP admin token**, then run `npx wrangler secret put ADMIN_TOKEN --name whoop-chatgpt` and paste it. Also store it in the macOS Keychain so Codex can use it without seeing it: `security add-generic-password -s whoop-chatgpt-admin -a omer -w` (it prompts for the value).
2. Open `https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev/whoop/connect?code=<WHOOP setup code from your password manager>` in your browser. Sign in to WHOOP, approve, and confirm the page says "WHOOP linked". Then tell Codex "secrets set and linked".

## Verification Codex runs after the OWNER link

Use the token from the Keychain without printing it:
`curl -s -H "Authorization: Bearer $(security find-generic-password -s whoop-chatgpt-admin -w)" https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev/admin/status`
Then `POST /admin/refresh` twice, about 10 seconds apart, and `GET /admin/status` again.

## Out of scope

MCP, ChatGPT, any data endpoint other than the profile `user_id` check, webhooks, paid plans, custom domains.

## Acceptance criteria

1. All tests in scope item 6 pass, and CI is green.
2. Deployed. `/privacy` returns 200. Unknown paths return 404. `/admin/status` without a token returns 401.
3. After the owner link, `/admin/status` shows `linked: true` and the full scope string including `offline`.
4. Two consecutive forced refreshes both succeed (`last_refresh_status` ok), which proves rotation is handled.
5. The cron trigger is configured (shown in `wrangler deploy` output).
6. No secrets, tokens, codes, user IDs or WHOOP data appear in the repo, logs or PR.

## Required evidence in the PR

- WHOOP doc URLs re-checked, and any difference from the Background section.
- Test summary and CI link.
- `wrangler deploy` output (URL, version ID, cron schedule; no account ID).
- `curl -s -o /dev/null -w '%{http_code}'` for `/privacy`, `/nope` and `/admin/status` without a token.
- `/admin/status` JSON after linking, and after the two refreshes (structural fields only).
