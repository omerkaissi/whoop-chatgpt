# Gate 0 checklist

## Deployed server

- MCP endpoint: `https://whoop-chatgpt-ping.whoop-chatgpt-ping-mcp-spike.workers.dev/mcp`
- Worker version ID: `476e3e6f-d8e5-4c89-9e33-35abe8c8a42d`
- Deployment command: `npx wrangler deploy` (Wrangler 4.173.1)

## Technical verification

- MCP Inspector `tools/list`: exactly one tool, `ping`, with `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false`, and no input properties.
- MCP Inspector `tools/call ping`: returned status `ok` and server time.
- `GET /`: HTTP 404.

## Owner steps after deployment

1. On chatgpt.com: open Plugins, select the plus button, then **Add custom MCP server**. Name it `WHOOP ping test`. Set Connection to Public endpoint, URL to the deployed MCP endpoint above, and Authentication to none. Read and confirm the risk warning, choose **Create as a plugin**, and check that `ping` is listed.
2. In a new ordinary chat on chatgpt.com, ask: “Use WHOOP ping test to ping the server.” Confirm the reply reports status `ok` and a server time.
3. Repeat in a new chat in the ChatGPT Mac app.
4. Repeat in a new chat in the ChatGPT iPhone app.
5. Report to Claude whether web, Mac, and iPhone each work, are not offered, or return an error. Include error text where applicable; do not include screenshots containing personal data.
