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
