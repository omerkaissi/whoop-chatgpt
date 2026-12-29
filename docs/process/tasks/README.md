# Task briefs

These six briefs record the original work on the connector. The [ping checklist](../GATE-0-CHECKLIST.md) covers the temporary server. The examples use placeholders for deployment details. For current instructions, see [local setup](../../SETUP.md) and the [runbook](../../RUNBOOK.md).

## Original task workflow

I set the scope and decided how to check each stage. I used Claude to plan and review the work, and Codex to implement it. The author and model fields in the original briefs identify the tools used for those tasks. The [project roles](../../DECISIONS.md#d-001--project-roles) describe how I made decisions.

1. Start a **new Codex chat** for every task. Open this repository folder in Codex (app or CLI), on an up-to-date `main`.
2. Select the model and reasoning effort named in the task's header.
3. Send Codex one line: `Execute docs/process/tasks/<file>.md and follow AGENTS.md.`
4. Codex works on the branch named in the task, opens a pull request, and fills in the PR template.
5. Claude reviews the PR and posts a verdict: APPROVE, CHANGES or REJECT. Omer merges only on APPROVE.

## Rules

- One task, one branch, one pull request.
- A task file is never edited after it is merged. Corrections come as a new task that references the old one.
- Task files stay in this folder after completion; they are the project's history of intent.
- Steps marked **OWNER** are done by Omer, never by Codex: sign-ins, account creation, approvals, anything involving a password, secret or payment.

## Index

| Task | Phase | Title | Model (effort) |
| --- | --- | --- | --- |
| [T-001](T-001-repo-foundation.md) | P0 | Repository foundation | GPT-6 Luna (High) |
| [T-002](T-002-ping-mcp-server.md) | P0 | Throwaway read-only ping MCP server | GPT-6 Luna (High) |
| [T-003](T-003-gate0-close-and-housekeeping.md) | P0→P1 | Close Gate 0 and housekeeping | GPT-6 Luna (High) |
| [T-004](T-004-whoop-auth-and-token-store.md) | P1 | WHOOP sign-in and encrypted token store | GPT-6.3 Astra (High) |
| [T-005](T-005-whoop-data-client.md) | P1 | WHOOP read-only data client, Gate 1 evidence | GPT-6.3 Astra (High) |
| [T-006](T-006-mcp-server-oauth-and-tools.md) | P2 | Owner-only MCP server with OAuth and read-only WHOOP tools | GPT-6.3 Astra (High) |
