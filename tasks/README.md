# Codex task files

Every change to this repository starts as a task file here, written by Claude (architect) and approved by Omer (owner) by merging it.

## How to run a task

1. Open this repository folder in Codex (app or CLI), on an up-to-date `main`.
2. Select the model and reasoning effort named in the task's header.
3. Send Codex one line: `Execute tasks/<file>.md and follow AGENTS.md.`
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
