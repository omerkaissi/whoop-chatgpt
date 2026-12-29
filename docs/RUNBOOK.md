# Runbook

Use this runbook to deploy the Worker, renew a WHOOP connection or recover access. Only the account owner performs the steps marked **OWNER**. The [local demo](SETUP.md) runs without any of these steps.

Replace the placeholders locally. Use the Worker name from [wrangler.jsonc](../apps/worker/wrangler.jsonc) for `<worker-name>`. For `<worker-host>`, use the deployed hostname without `https://` or a trailing slash. Check that the resulting origin matches the issuer in [whoop.ts](../apps/worker/src/whoop.ts) before sending any credentials.

On macOS, `<keychain-service>` and `<keychain-account>` identify the same admin token entry whenever you save or read it. Keep secret values out of the repository.

## Deploy

Use Node.js 26 and an existing Wrangler login for the owner's Cloudflare account. From the repository root, run the checks and deploy only if they pass.

```sh
scripts/bootstrap.sh && (cd apps/worker && npx wrangler deploy)
```

Check the deployment for the `TokenStore` Durable Object, the automatically provisioned `OAUTH_KV` namespace, the daily schedule in `wrangler.jsonc` and the expected hostname. Keep automatic invocation logs and traces disabled because the authorization URLs contain sensitive query parameters. Avoid live tailing, shell tracing and verbose HTTP output during setup.

```sh
base='https://<worker-host>'
for endpoint in privacy nope admin/status; do
  curl -sS -o /dev/null -w "%{http_code}\n" "$base/$endpoint"
done
```

Expect 200, 404 and 503 before all five secrets exist. The last response changes to 401 once configured. On first deployment, the owner sets the secrets and links WHOOP before continuing.

## Rotate secrets

**OWNER**

Work in `apps/worker` in a private terminal. Use the same commands for first setup and rotation. Run only the commands for the secrets being changed. Each update deploys a new version. Never put values in shell arguments, files, chat, screenshots or issue reports.

1. Copy the WHOOP app credentials from your password manager into the respective Wrangler prompts. For replacement credentials, first update the app in the WHOOP dashboard and save the changes in your password manager.

   ```sh
   npx wrangler secret put WHOOP_CLIENT_ID --name '<worker-name>'
   npx wrangler secret put WHOOP_CLIENT_SECRET --name '<worker-name>'
   ```

2. Generate the encryption key directly into Wrangler. **Replacing this key makes existing tokens unreadable.** Immediately re-link the same account after a rotation. The owner check still applies.

   ```sh
   openssl rand -base64 32 | npx wrangler secret put TOKEN_ENC_KEY --name '<worker-name>'
   ```

3. Generate a fresh setup code with `openssl rand -hex 16`, save it as **WHOOP setup code** in your password manager, and paste it into the prompt.

   ```sh
   npx wrangler secret put SETUP_CODE --name '<worker-name>'
   ```

4. Generate a fresh admin token with `openssl rand -hex 24`, save it as **WHOOP admin token**, and paste it into both prompts. For an existing Keychain item, add `-U` before `-w` to update it.

   ```sh
   npx wrangler secret put ADMIN_TOKEN --name '<worker-name>'
   security add-generic-password -s '<keychain-service>' -a '<keychain-account>' -w
   ```

Setup code and admin token rotation preserve the existing link. Re-authorize after changing WHOOP apps or if a grant is invalidated.

## Re-authorize WHOOP

**OWNER**

To link WHOOP or reconnect the same account, open the address below in a private browser window. Replace `<worker-host>` with the verified hostname and `<setup-code>` with the saved setup code only in that window. Sign in to WHOOP, approve the six read scopes and offline access, and confirm **WHOOP linked**. Close the window. If authorization times out, start again. Only the most recent attempt is valid, for ten minutes and one use.

```text
https://<worker-host>/whoop/connect?code=<setup-code>
```

### Verify the link

After linking, use the Keychain item without displaying it. Check for `linked: true`, all six read scopes plus `offline`, and `last_refresh_status: "ok"` after each forced refresh. Stop on an error. If the grant is invalid, re-link instead of repeatedly refreshing.

```sh
base='https://<worker-host>'
whoop_admin_request() {
  security find-generic-password -s '<keychain-service>' -a '<keychain-account>' -w |
    sed 's/^/Authorization: Bearer /' |
    curl -fsS -H @- -X "$1" "$base/admin/$2"
}
whoop_admin_request GET status &&
  whoop_admin_request POST refresh &&
  sleep 10 &&
  whoop_admin_request POST refresh &&
  whoop_admin_request GET status
```

### Revoke and reset WHOOP

**OWNER**

Skip this step when reconnecting the same account. To revoke the WHOOP grant, remove the app in WHOOP settings.

To also erase the stored link or change accounts, finish any active authorization or refresh first. Rotate the setup code and open [Cloudflare Durable Objects Data Studio](https://developers.cloudflare.com/durable-objects/observability/data-studio/) for Worker `<worker-name>`, class `TokenStore`, object name `owner`. Use the Query tab without browsing the stored row. **These statements permanently clear the owner, both encrypted tokens, link metadata and pending authorization.**

```sql
DELETE FROM pending_mcp;
DELETE FROM auth WHERE id = 1;
```

Use only `whoop_admin_request GET status` from [Verify the link](#verify-the-link) to confirm that `linked` is false. To authorize again, repeat the [browser step](#re-authorize-whoop). The first successful link after reset sets the owner.

## ChatGPT authorization

**OWNER**

Keep both redirect URLs in the WHOOP app. The first is for initial setup and the second is for ChatGPT sign-in.

- `https://<worker-host>/whoop/callback`
- `https://<worker-host>/oauth/whoop-callback`

The Worker uses the same five secrets. Leave invocation logs and traces disabled. These commands check discovery and the unauthenticated challenge without accessing WHOOP.

```sh
base='https://<worker-host>'
curl -fsS "$base/.well-known/oauth-protected-resource"
curl -fsS "$base/.well-known/oauth-authorization-server"
curl -sS -X POST -D - -o /dev/null "$base/mcp"
```

Check for the exact `/mcp` resource, S256, client ID metadata document (CIMD) support and HTTP 401 with a Bearer metadata challenge. The metadata should omit the registration endpoint. [Verify the link](#verify-the-link) separately. After a server change, [repeat the ChatGPT client checks](STATUS.md#repeat-the-check) separately.

### Revoke ChatGPT access

**OWNER**

Disconnect the integration in ChatGPT. The provider supports client revocation at `/oauth/token`. To invalidate all ChatGPT grants directly, first finish or cancel any active sign-in and let any refresh finish. Open the same `TokenStore` Data Studio Query tab as for reset above. Run these statements without viewing any stored rows.

```sql
DELETE FROM pending_mcp;
UPDATE auth SET link = json_remove(link, '$.mcpBinding') WHERE id = 1;
```

This removes the binding checked on each MCP request and token exchange. Old grants cannot regain access after another sign-in. The WHOOP link and scheduled refresh remain active. Verify that the authenticated status is still linked. To revoke WHOOP itself, follow the [WHOOP reset procedure](#revoke-and-reset-whoop).

### Repeat sign-in

**OWNER**

If WHOOP refresh failed or the owner is unlinked, first [re-authorize WHOOP](#re-authorize-whoop) using the saved setup code. For ChatGPT sign-in, restart the connection from ChatGPT using OAuth and CIMD. Confirm the consent page names ChatGPT and read-only access, choose **Continue to WHOOP** and sign in to the already linked WHOOP account in the same browser. A 403 can indicate an account mismatch, a missing link or a stale attempt. Start a fresh attempt after checking the account. Never copy a callback URL or token into chat.

## Kill switch

A dedicated kill switch is still planned. To stop ChatGPT access while keeping the WHOOP link active, [revoke ChatGPT access](#revoke-chatgpt-access).

## Restore from a new computer

Follow [local setup](SETUP.md#on-a-new-computer) to restore the development environment. The Worker runs independently of your computer.

**OWNER**

On a new Mac, restore the existing admin token from your password manager to Keychain using the `security add-generic-password` command in [Rotate secrets](#rotate-secrets). Use the same service and account labels for [verification](#verify-the-link). Changing computers alone doesn't require redeploying the Worker or rotating credentials.
