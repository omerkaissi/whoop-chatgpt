# Architecture

## Components

- **ChatGPT** — client that presents Omer's question and calls the remote MCP server.
- **Cloudflare Worker — planned, Phase 1–2** — acts as the OAuth 2.1 authorization server and MCP server. It validates the caller, obtains WHOOP data on demand, and returns only requested read data.
- **Durable Object — planned, Phase 1–2** — stores encrypted OAuth tokens; it is not a WHOOP data database.
- **WHOOP API v2** — source of data, accessed with read scopes.
- **Build plane** — the repository holds source and decisions; Codex implements task-scoped changes; GitHub Actions checks pull requests and pushes to `main`.

## Request flow for one question

1. Omer asks a question in ChatGPT.
2. ChatGPT calls the Worker MCP endpoint with the requested tool and parameters.
3. The Worker validates the request and Omer's authorization.
4. The Worker retrieves the encrypted token from the Durable Object and calls the relevant WHOOP API v2 read endpoint.
5. The Worker returns the requested result to ChatGPT without persisting WHOOP measurements.
6. ChatGPT uses the result to answer Omer.

## Trust boundaries

- ChatGPT and the public Worker endpoint are outside the private Cloudflare storage boundary; the Worker must authenticate and authorize every request.
- OAuth tokens cross the Worker-to-Durable-Object boundary only in encrypted form at rest and are handled as secrets in transit.
- WHOOP measurements cross from WHOOP through the Worker to ChatGPT for the requested answer; they are not retained in a project database or repository.
- The build plane handles source and test data only. It must not receive tokens or real WHOOP measurements.

All Worker and Durable Object components above are planned for Phase 1–2; this task creates repository foundations only.
