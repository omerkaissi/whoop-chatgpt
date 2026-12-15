# Runbook

## Deploy — Phases 1 and 2

Use Node 26 from `.nvmrc` and an existing Wrangler login for the owner's Cloudflare account. From the repository root, run the following. Stop if any check fails.

```sh
npm ci
npm run format:check && npm run lint && npm run typecheck && npm test
cd apps/worker
npx wrangler deploy
```

Check the deployment for the `TokenStore` Durable Object, the automatically provisioned `OAUTH_KV` namespace, the daily schedule `17 4 * * *` (04:17 UTC), and the URL below. Keep automatic invocation logs and traces disabled because the authorization URLs contain sensitive query parameters. Avoid live tailing, shell tracing and verbose HTTP output during setup.

```sh
base=https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev
for path in privacy nope admin/status; do
  curl -s -o /dev/null -w "%{http_code}\n" "$base/$path"
done
```

Expect 200, 404 and 503 before all five secrets exist. The last response changes to 401 once configured. On first deployment, pause for Omer to set the secrets and link WHOOP.

## Rotate secrets — Phase 1

**OWNER** — Work in `apps/worker` in a private terminal. Use the same commands for first setup and rotation. Run only the commands for the secrets being changed. Each update deploys a new version. Never put values in shell arguments, files, chat, screenshots or issue reports.

1. Copy the WHOOP app credentials from your password manager into the respective Wrangler prompts. For replacement credentials, first update the app in the WHOOP dashboard and save the changes in your password manager.

   ```sh
   npx wrangler secret put WHOOP_CLIENT_ID --name whoop-chatgpt
   npx wrangler secret put WHOOP_CLIENT_SECRET --name whoop-chatgpt
   ```

2. Generate the encryption key directly into Wrangler. **Replacing this key makes existing tokens unreadable.** Immediately re-link the same account after a rotation. The owner check still applies.

   ```sh
   openssl rand -base64 32 | npx wrangler secret put TOKEN_ENC_KEY --name whoop-chatgpt
   ```

3. Generate a fresh setup code with `openssl rand -hex 16`, save it as **WHOOP setup code** in your password manager, and paste it into the prompt.

   ```sh
   npx wrangler secret put SETUP_CODE --name whoop-chatgpt
   ```

4. Generate a fresh admin token with `openssl rand -hex 24`, save it as **WHOOP admin token**, and paste it into both prompts. For an existing Keychain item, add `-U` before `-w` to update it.

   ```sh
   npx wrangler secret put ADMIN_TOKEN --name whoop-chatgpt
   security add-generic-password -s whoop-chatgpt-admin -a omer -w
   ```

Setup code and admin token rotation preserve the existing link. Re-authorize after changing WHOOP apps or if a grant is invalidated.

## Re-authorize WHOOP — Phase 1

**OWNER** — For first authorization or a same-account re-link, open the following address in a private browser window. Replace the placeholder locally with the saved setup code. Sign in to WHOOP, approve the six read scopes and offline access, and confirm **WHOOP linked**. Close the window. If authorization times out, start again. Only the most recent attempt is valid, for ten minutes and one use.

```text
https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev/whoop/connect?code=<WHOOP setup code>
```

**Revoke and reset (OWNER only).** Revoke the app in WHOOP settings to invalidate the grant at WHOOP. To also erase the local link or change accounts, finish any active authorization or refresh first, rotate the setup code, and open [Cloudflare Durable Objects Data Studio](https://developers.cloudflare.com/durable-objects/observability/data-studio/) for the production `whoop-chatgpt` Worker, class `TokenStore`, object name `owner`. Use the Query tab without browsing the stored row. The following command permanently clears the owner, both encrypted tokens, link metadata and pending authorization. Skip it for ordinary same-account re-linking.

```sql
DELETE FROM pending_mcp;
DELETE FROM auth WHERE id = 1;
```

Confirm `linked` is false via authenticated status. To authorize again, repeat the browser step above. The first successful link after reset sets the owner.

**Verification** — After linking, use the Keychain item without displaying it. Check for `linked: true`, all six read scopes plus `offline`, and `last_refresh_status: "ok"` after each forced refresh. Stop on an error. If the grant is invalid, re-link instead of repeatedly refreshing.

```sh
base=https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev
whoop_admin_request() {
  security find-generic-password -s whoop-chatgpt-admin -a omer -w |
    sed 's/^/Authorization: Bearer /' |
    curl -fsS -H @- -X "$1" "$base/admin/$2"
}
whoop_admin_request GET status &&
  whoop_admin_request POST refresh &&
  sleep 10 &&
  whoop_admin_request POST refresh &&
  whoop_admin_request GET status
```

## ChatGPT authorization — Phase 2

**OWNER** — Keep both redirect URLs in the WHOOP app, including the original setup URL.

- `https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev/whoop/callback`
- `https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev/oauth/whoop-callback`

The Worker uses the same five secrets. Leave invocation logs and traces disabled. To verify discovery and the unauthenticated challenge without accessing WHOOP, run the following.

```sh
base=https://whoop-chatgpt.whoop-chatgpt-ping-mcp-spike.workers.dev
curl -fsS "$base/.well-known/oauth-protected-resource"
curl -fsS "$base/.well-known/oauth-authorization-server"
curl -sS -X POST -D - -o /dev/null "$base/mcp"
```

Check the exact `/mcp` resource, S256, CIMD support, no registration endpoint, and HTTP 401 with a Bearer metadata challenge. Run the authenticated status and forced refresh checks above. Gate 2 uses local synthetic tools only. Connecting ChatGPT is T-007.

### Revoke ChatGPT access

**OWNER** — Disconnect the integration in ChatGPT. The provider supports client revocation at `/oauth/token`. To invalidate all ChatGPT grants directly, first finish or cancel any active sign-in and let any refresh finish. Open the same `TokenStore` Data Studio Query tab as for reset above. Run these statements without viewing any stored rows.

```sql
DELETE FROM pending_mcp;
UPDATE auth SET link = json_remove(link, '$.mcpBinding') WHERE id = 1;
```

This removes the binding checked on each MCP request and token exchange. Old grants cannot regain access after another sign-in. The WHOOP link and scheduled refresh remain active. Verify that the authenticated status is still linked. To revoke WHOOP itself, follow the separate reset procedure above.

### Repeat sign-in

**OWNER** — If WHOOP refresh failed or the owner is unlinked, first follow **Re-authorize WHOOP** above using the saved setup code. For ChatGPT sign-in, restart the connection from ChatGPT using OAuth and CIMD. Confirm the consent page names ChatGPT and read-only access, choose **Continue to WHOOP** and sign in to the already linked WHOOP account in the same browser. A 403 can indicate an account mismatch, a missing link or a stale attempt. Start a fresh attempt after checking the account. Never copy a callback URL or token into chat.

## Kill switch — Phase 4

TBD in Phase 4.

## Restore from a new computer — Phase 5

TBD in Phase 5.
