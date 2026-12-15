# Gate 0 checklist

## Deployed server

Deployment is pending Omer's Cloudflare sign-in. Once deployed, record the public URL here:

- MCP endpoint: `https://<worker>.workers.dev/mcp`

## Owner steps after deployment

1. On chatgpt.com: open Plugins, select the plus button, then **Add custom MCP server**. Name it `WHOOP ping test`. Set Connection to Public endpoint, URL to the deployed MCP endpoint above, and Authentication to none. Read and confirm the risk warning, choose **Create as a plugin**, and check that `ping` is listed.
2. In a new ordinary chat on chatgpt.com, ask: “Use WHOOP ping test to ping the server.” Confirm the reply reports status `ok` and a server time.
3. Repeat in a new chat in the ChatGPT Mac app.
4. Repeat in a new chat in the ChatGPT iPhone app.
5. Report to Claude whether web, Mac, and iPhone each work, are not offered, or return an error. Include error text where applicable; do not include screenshots containing personal data.
