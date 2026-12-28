# T-001 · Repository foundation

| Field | Value |
| --- | --- |
| Phase | P0 · Foundations and spike |
| Branch | `codex/T-001-repo-foundation` |
| Codex model | GPT-6 Luna, reasoning effort **High** |
| Depends on | nothing |
| Author / approver | Claude / Omer |

## Goal

Turn the empty repository into the project's authoritative record and a working TypeScript toolchain with CI, so every later task has rules, documents and automated checks to build on. No application features in this task.

## Context

We are building a personal, read-only integration between Omer's WHOOP account (official WHOOP API v2) and ChatGPT (custom remote MCP server, ChatGPT Pro, read/fetch only). It will run on Cloudflare Workers. There is no database: only encrypted OAuth tokens are stored. Claude designs and reviews; Codex writes all code; Omer approves. The full plan is in Omer's feasibility report; the parts you need are restated below.

## Scope

Create exactly these files. Where content is given, use it verbatim; where it says "write", write it yourself to the stated outline.

### 1. `AGENTS.md` (verbatim)

```markdown
# AGENTS.md: standing rules for Codex

## Project
Personal, read-only integration: WHOOP API v2 -> Cloudflare Worker (remote MCP server) -> ChatGPT.
Owner: Omer. Architect/reviewer: Claude. Implementer: Codex.
Read docs/STATUS.md and docs/DECISIONS.md before starting any task.

## Workflow
- Work only on the task file you were given (docs/process/tasks/T-NNN-*.md). Stay inside its scope.
- Branch: the name in the task header. One task = one branch = one pull request.
- Before opening the PR, run: npm run lint && npm run typecheck && npm test. All must pass.
- Fill in every section of .github/pull_request_template.md. Evidence means real command output (trimmed), not a description of it.
- If something in the task is wrong, impossible, or unsafe: stop, do not improvise, and report it under "Deviations" or "Blockers".
- Update docs/STATUS.md in the same PR to reflect the task's outcome.

## Security and privacy (non-negotiable)
- Never commit secrets, tokens, API keys, client secrets or .dev.vars/.env files. Secrets live only in Cloudflare Worker secrets, GitHub Actions secrets, and Omer's password manager.
- Never ask for, print, or log a secret value. Refer to secrets by name only.
- Never put real WHOOP measurements (any value from Omer's account) in code, tests, fixtures, logs, commit messages, PR text or docs. Evidence about real data is structural only: HTTP status codes, field names, record counts, date ranges.
- Test fixtures are synthetic, live under test/fixtures/, and every fixture file starts with a comment or field marking it SYNTHETIC.
- Never fabricate data or present mock data as real.
- The integration is read-only: never add code that writes to WHOOP.
- Steps marked OWNER (sign-ins, account creation, payments, approvals) are Omer's. Prepare them, then stop and list them under "Blockers / needs owner".

## Engineering conventions
- TypeScript, strict mode. Node.js version pinned in .nvmrc. npm with a committed package-lock.json.
- Small modules, no unnecessary dependencies. Justify every new runtime dependency in the PR.
- Logs: structured JSON, no request bodies, no tokens, no health data.
```

### 2. `.github/pull_request_template.md` (verbatim)

```markdown
## Task
T-NNN · link to the task file

## Status
DONE | PARTIAL | BLOCKED

## Changes
One line per file or group of files: what and why.

## Evidence
Commands run, with exit codes and trimmed output. Test summary (passed / failed / skipped). Deploy URL and version ID if anything was deployed.

## Acceptance criteria
Each criterion from the task file: PASS or FAIL, followed by the evidence line that proves it.

## Deviations
Anything done differently from the task file, and why. "None" if none.

## Blockers / needs owner
Accounts, approvals or secrets Omer must provide. Never paste secret values. "None" if none.

## Health-data check
- [ ] No real WHOOP measurements appear in code, tests, fixtures, logs or this PR.
- [ ] No secrets or tokens appear in code, logs or this PR.
```

### 3. Documents under `docs/`

- `docs/REQUIREMENTS.md` (write) with numbered, testable requirements:
  - R-01 Omer can ask ChatGPT about his real WHOOP data in an ordinary chat, on chatgpt.com and the ChatGPT Mac app (iPhone: desired, verify).
  - R-02 Data available to ChatGPT: everything the official WHOOP API v2 exposes under read scopes: cycles (strain, kilojoules, average/max heart rate, `step_count`), recovery (score, resting heart rate, HRV RMSSD, SpO2, skin temperature), sleep (stages, sleep need, respiratory rate, performance, consistency, efficiency, naps), workouts (sport, strain, heart rate, kilojoules, distance, altitude, heart-rate zone durations), body measurements, profile. Current and full available history.
  - R-03 Not available via the API and out of scope: Journal, Stress Monitor, VO2 max, Healthspan, continuous heart rate.
  - R-04 The integration runs entirely in the cloud; no dependency on Omer's computers.
  - R-05 Read-only access to WHOOP; no write paths.
  - R-06 Only Omer's WHOOP account can use the server.
  - R-07 No database of WHOOP data; only encrypted OAuth tokens are stored (WHOOP API Terms s. 4.2(b)).
  - R-08 No secrets in chat, in the repo, or in logs; no real measurements in the repo or sent to Claude.
  - R-09 Owner approval before spending money, granting account access, exposing a public endpoint, or sharing data with a new service.
  - R-10 The project can be resumed from any computer using only the repo, the password manager and the cloud accounts.
- `docs/ARCHITECTURE.md` (write, max ~80 lines): components (ChatGPT, Cloudflare Worker acting as OAuth 2.1 authorization server + MCP server, Durable Object token store, WHOOP API), the request flow for one question, trust boundaries, and the build plane (repo, Codex, GitHub Actions). Mark the Worker parts as "planned, Phase 1–2".
- `docs/DECISIONS.md` (write) with these records, each with Context, Decision, Date (2026-12-15), Approved by (Omer):
  - D-001 Roles: Claude architect/reviewer, Codex implementer, Omer approver; the repo is the only Claude–Codex channel.
  - D-002 ChatGPT integration via a custom remote MCP server on ChatGPT Pro (read/fetch only).
  - D-003 Hosting on Cloudflare Workers with TypeScript.
  - D-004 No database; on-demand WHOOP queries; tokens only, encrypted, in a Durable Object.
  - D-005 No WHOOP webhooks in v1.
  - D-006 Node.js version and package manager (fill in the version you pin).
- `docs/STATUS.md` (write): current phase P0, task list with T-001 and T-002 and their states, blockers, next step.
- `docs/APPROVALS.md` (write): a table with columns Gate, Date, Evidence, Approved by; rows for Gate 0 to Gate 5, all pending.
- `docs/RUNBOOK.md` (write): headings only, each with "TBD in Phase N": Deploy, Rotate secrets, Re-authorize WHOOP, Kill switch, Restore from a new computer.
- `docs/SETUP.md` (write): how to set up a new machine from scratch: install Git, the pinned Node.js version (via nvm or similar), clone, `scripts/bootstrap.sh`, run checks. Keep it tool-agnostic and short.

### 4. Toolchain

- `.nvmrc` pinning the current Node.js Active LTS major version; matching `engines.node` in `package.json`.
- `package.json` (private, no name squatting) with scripts: `lint` (ESLint), `format` (Prettier write), `format:check`, `typecheck` (`tsc --noEmit`), `test` (Vitest, run mode).
- `tsconfig.json` with `strict: true`.
- ESLint (flat config) with the TypeScript plugin; Prettier config.
- One trivial source file `src/index.ts` exporting a constant, and `test/smoke.test.ts` that imports it and asserts it, so the pipeline has something real to run.
- `.gitignore` covering at least: `node_modules/`, `.wrangler/`, `.dev.vars*`, `.env*`, `dist/`, `coverage/`, `.DS_Store`.
- `.editorconfig`.

### 5. CI: `.github/workflows/ci.yml`

On pull_request and push to `main`: checkout, setup Node from `.nvmrc` with npm cache, `npm ci`, `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`. Add a secret-scanning step using gitleaks (gitleaks/gitleaks-action, current major version). Least-privilege `permissions: contents: read`. No deploy steps in this task.

### 6. `scripts/bootstrap.sh`

Bash, `set -euo pipefail`. Checks Node matches `.nvmrc` (prints a clear message if not), runs `npm ci`, then lint, typecheck and tests. Executable bit set.

### 7. `README.md`

Replace with: one-paragraph project description, links to the docs above and to `docs/process/tasks/README.md`, and "How to work on this repo" (three lines pointing to SETUP.md and AGENTS.md).

## Out of scope

Cloudflare, Wrangler, WHOOP code, MCP code, deployment, any account sign-up.

## Acceptance criteria

1. All files listed above exist; `AGENTS.md` and the PR template match the given text exactly.
2. `npm ci && npm run format:check && npm run lint && npm run typecheck && npm test` passes locally from a clean clone.
3. `scripts/bootstrap.sh` runs to completion on the Mac.
4. The CI workflow runs on the PR and is green, including the gitleaks step.
5. `docs/DECISIONS.md` contains D-001 to D-006; `docs/REQUIREMENTS.md` contains R-01 to R-10, including `step_count`.
6. No secrets, tokens or real WHOOP data anywhere in the diff.

## Required evidence in the PR

- Output of the command in criterion 2 (trimmed to summaries) with exit codes.
- Last 10 lines of `scripts/bootstrap.sh` output.
- Link to the green CI run.
- `node --version` and `npm --version`.
