# Project status

## Current phase

P2 — Owner-only MCP server and read-only tools.

## Tasks

| Task                                  | State | Notes                                                                                                                                                                                                  |
| ------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T-001 · Repository foundation         | Done  | Repository rules, project docs, toolchain, and CI foundation are in place.                                                                                                                             |
| T-002 · Ping MCP server               | Done  | Gate 0 passed on the Mac app; the throwaway Worker was deleted. Web and iPhone checks move to Gate 3.                                                                                                  |
| T-003 · Close Gate 0 and housekeeping | Done  | Gate 0 recorded; spike removed; process checks and runbook phases updated.                                                                                                                             |
| T-004 · WHOOP auth and token store    | Done  | Worker deployed. WHOOP linked with all six read scopes and offline access. Two live refreshes passed.                                                                                                  |
| T-005 · WHOOP data client             | Done  | Gate 1 live checks passed for all six resources and cycle detail. History is recorded in D-007.                                                                                                        |
| T-006 · MCP server, OAuth and tools   | Done  | Gate 2 passed. Deployed version `7a172d16-fd2f-4c99-ab76-c521900ea18d`. Discovery, 401 challenge, consent page, linked status and forced refresh verified. All five tools passed local protocol tests. |

## Blockers

- Omer should remove the **WHOOP ping test** plugin from ChatGPT; web and iPhone checks are scheduled for Gate 3.

## Next step

Review and merge T-006. Connect the MCP server in ChatGPT and check client support at Gate 3 (T-007).
