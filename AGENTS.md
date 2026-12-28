# AGENTS.md: standing rules for Codex

## Project
A Cloudflare Worker connects ChatGPT to WHOOP API v2 through five read-only MCP tools.
The [task briefs](docs/process/tasks/README.md) in `docs/process/tasks/` describe the account link, data client and server.

Read docs/STATUS.md and docs/DECISIONS.md before starting any task.

## Workflow
- Work only on the task file you were given (tasks/T-NNN-*.md). Stay inside its scope.
- Branch: the name in the task header. One task = one branch = one pull request.
- Before opening the PR, run: npm run format:check && npm run lint && npm run typecheck && npm test. All must pass.
- Open PRs as ready for review, not draft, unless the task says otherwise. Status PARTIAL is stated in the PR body, not by draft state.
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
