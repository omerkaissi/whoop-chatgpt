# T-003 · Close Gate 0 and housekeeping

| Field | Value |
| --- | --- |
| Phase | P0 → P1 |
| Branch | `codex/T-003-gate0-close` |
| Codex model | GPT-6 Luna, reasoning effort **High**. Start a **new Codex chat**. |
| Depends on | T-002 merged; Omer has reported Gate 0 results to Claude |
| Author / approver | Claude / Omer |

## Goal

Record Gate 0, remove the throwaway ping server, and fix three small process gaps found in the T-001 and T-002 reviews.

## Scope

1. **Record Gate 0** in `docs/APPROVALS.md` (Gate 0 row) and `docs/process/GATE-0-CHECKLIST.md`, with the results Claude added to this task file's "Gate 0 results" section below. Date 2026-12-15, approved by Omer.
2. **Remove the spike.** Run `npx wrangler delete --name "<ping-worker-name>"` (Omer's existing Wrangler login is fine), delete the `spike/ping-mcp/` folder, and remove it from the root npm workspaces, scripts and lockfile. Record the deletion output in the PR. Add a line to `docs/process/GATE-0-CHECKLIST.md` telling Omer to remove the "WHOOP ping test" plugin in ChatGPT (OWNER step).
3. **AGENTS.md:** change the pre-PR check line to `npm run format:check && npm run lint && npm run typecheck && npm test`. Add this rule under Workflow: "Open PRs as ready for review, not draft, unless the task says otherwise. Status PARTIAL is stated in the PR body, not by draft state."
4. **scripts/bootstrap.sh:** add `npm run format:check` before lint.
5. **docs/RUNBOOK.md:** set the phase per heading: Deploy → Phase 1, Rotate secrets → Phase 1, Re-authorize WHOOP → Phase 1, Kill switch → Phase 4, Restore from a new computer → Phase 5.
6. **docs/STATUS.md:** P0 done; current phase P1; list T-004 and T-005 as next.

## Gate 0 results

Filled in by Claude before this task is run. If this section still says "pending", stop and report BLOCKED.

- Mac app: **works**. The `ping` tool answered in an ordinary chat on 2026-12-15 (status ok, server <ping-worker-name>).
- Web (chatgpt.com): not tested at Gate 0; re-test at Gate 3.
- iPhone app: not tested at Gate 0; re-test at Gate 3.
- Gate 0 decision: **passed**. The Mac app is Omer's primary surface, and ChatGPT Pro accepts the custom MCP server.

## Out of scope

Any WHOOP or Worker application code.

## Acceptance criteria

1. Gate 0 is recorded in `docs/APPROVALS.md` with the results above.
2. `wrangler delete` succeeded, `spike/` is gone, and `npm ci` and all checks pass without it.
3. The `AGENTS.md`, `bootstrap.sh`, `RUNBOOK.md` and `STATUS.md` edits are exactly as described.
4. CI is green. The PR is not a draft.

## Required evidence in the PR

- `wrangler delete` output (no account ID).
- Output of `npm ci && npm run format:check && npm run lint && npm run typecheck && npm test`.
- CI run link.
