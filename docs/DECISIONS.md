# Decisions

## D-001 — Project roles

- **Context:** The project needs clear ownership for architecture, implementation, and approval.
- **Decision:** Claude is architect and reviewer, Codex is implementer, and Omer is approver. The repository is the only Claude–Codex channel.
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
- **Decision:** Query WHOOP on demand; use no database. Store only encrypted OAuth tokens in a Durable Object.
- **Date:** 2026-12-15
- **Approved by:** Omer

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
