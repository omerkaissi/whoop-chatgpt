# Gate 0 checklist

This checklist records the temporary ping test. That server has been removed. See [project status](../STATUS.md) for the current connector.

## Deployed server

- MCP endpoint: `https://<ping-worker-host>/mcp`
- Worker version ID: `<ping-worker-version>`
- Deployment command: `npx wrangler deploy` (Wrangler 4.173.1)

## Technical verification

- MCP Inspector `tools/list`: exactly one tool, `ping`, with `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false`, and no input properties.
- MCP Inspector `tools/call ping`: returned status `ok` and server time.
- `GET /`: HTTP 404.

## Gate 0 results — 2026-12-15

- Mac app: **works**. The `ping` tool answered in an ordinary chat (status `ok`, server `<ping-worker-name>`).
- Web (`chatgpt.com`): not tested at Gate 0; retest at Gate 3.
- iPhone app: not tested at Gate 0; retest at Gate 3.
- Decision: **passed**, approved by Omer. The Mac app is Omer's primary surface, and ChatGPT Pro accepts the custom MCP server.
- The throwaway Worker was deleted after Gate 0.

## Owner steps after deployment

1. On chatgpt.com: open Plugins, select the plus button, then **Add custom MCP server**. Name it `WHOOP ping test`. Set Connection to Public endpoint, URL to the deployed MCP endpoint above, and Authentication to none. Read and confirm the risk warning, choose **Create as a plugin**, and check that `ping` is listed.
2. In a new ordinary chat on chatgpt.com, ask: “Use WHOOP ping test to ping the server.” Confirm the reply reports status `ok` and a server time.
3. Repeat in a new chat in the ChatGPT Mac app.
4. Repeat in a new chat in the ChatGPT iPhone app.
5. Report to Claude whether web, Mac, and iPhone each work, are not offered, or return an error. Include error text where applicable; do not include screenshots containing personal data.
6. Remove the **WHOOP ping test** plugin from ChatGPT (OWNER step).
