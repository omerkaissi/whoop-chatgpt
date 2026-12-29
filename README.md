# WHOOP × ChatGPT

A private connection that lets me ask ChatGPT about my WHOOP data in an ordinary conversation.

## One night, two dates

In the [sample data](test/fixtures/whoop/resources.json), sleep starts at 8 p.m. on January 2 and ends at 1 a.m. on January 3 (UTC). If I look only for sleep that started on January 3, I miss the whole night.

For a daily summary, the connector also checks the day before and the day after. It matches that night to the January 3 recovery score using WHOOP's cycle ID, a number the two records share.

| Date       | Time in bed | Recovery    | Steps       |
| ---------- | ----------- | ----------- | ----------- |
| 2025-01-03 | 5 hours     | 83%         | 8,500       |
| 2025-01-02 | unavailable | unavailable | unavailable |

This example uses the numbers above. It isn't a real chat.

> **Did my recovery improve on January 3? How long was I in bed the night before?**
>
> Your January 3 recovery was 83%. You spent five hours in bed the night before. The previous day's recovery is missing, so I can't say whether it improved.

## Try it on your computer

With Node.js 26 installed, open a terminal in the project folder and run these commands.

```sh
npm ci
npm run demo
```

The demo reads the sample file on your computer and prints the two rows above. You don't need a WHOOP account.

Run `npm test` for the full test suite.

## Why I built this

WHOOP already has an AI coach in its app. I wanted one I could shape around my own training, using whichever frontier model I choose.

I'm training for marathons and Ironman races, so I'm swimming, cycling and running in the same week and the fatigue piles up. Doing the sessions isn't the hard part. Knowing when to push and when to back off is.

In ChatGPT I can give it the rest of the picture: my race date, my goal time, the plan I'm on and how my legs feel. With my WHOOP data in the same conversation, I can ask for things like:

- "Build my next four weeks around how I've actually been recovering."
- "Compare my easy runs this month. Is my pace improving at the same heart rate?"
- "I have intervals tomorrow and slept badly. Do I push, swap or rest?"

WHOOP gives the connector distance, time and heart rate zones for each run, so ChatGPT can work out average pace. It doesn't get mile splits.

## What ChatGPT can see

- **Daily summary:** recovery, strain, sleep and steps for each day
- **Workouts:** sport, duration and heart rate zones, filterable by sport
- **Sleep:** stages, scores and sleep need, with naps if I ask for them
- **Body measurements:** height, weight and max heart rate
- **Coverage:** how far back my data goes

It can only read. Nothing in WHOOP can be changed from ChatGPT.

## Architecture

```
ChatGPT  →  Cloudflare Worker (MCP server)  →  WHOOP API v2
                     ↓
          Durable Object (encrypted tokens)
```

- **ChatGPT** talks to the server through MCP, the standard way ChatGPT connects to outside tools. The [live coverage check](docs/STATUS.md#chatgpt-client-checks) worked on the web and in the Mac and iPhone apps.
- **Cloudflare Worker.** One small TypeScript service running in Cloudflare's cloud, so nothing depends on a computer at home. It has two jobs: it's the MCP server that answers ChatGPT, and it's the sign-in server that decides who gets in.
- **Sign-in.** ChatGPT connects through OAuth. When it does, I sign in with WHOOP, and the server only lets the connection through if that WHOOP account is the one it was set up for. It only accepts ChatGPT as a client, and access expires if it goes unused.
- **Durable Object.** This Cloudflare component stores encrypted WHOOP tokens and sign-in state in SQLite. It refreshes the tokens so I can stay connected. The [storage decision](docs/DECISIONS.md#d-004--data-storage) explains what the connector keeps.
- **WHOOP API v2.** The connector reads measurements from WHOOP when I ask a question. It discards the measurements and tool results after each request.

## Limits

- WHOOP's API doesn't include Journal, Stress Monitor, VO2 max, Healthspan or second-by-second heart rate, so ChatGPT can't see those.
- This is built for one person. It isn't a public app.

## Terms

**MCP** (Model Context Protocol) gives ChatGPT a standard way to find and use the connector's tools.

**OAuth** lets me grant read-only access without giving the connector my WHOOP password.

A **Cloudflare Worker** runs the connector on Cloudflare's servers, even when my computer is off.

A **Durable Object** stores my encrypted WHOOP tokens and refreshes them when needed.

A **token** is a code the connector sends to WHOOP to show it has permission to read my data.

## Project docs

- [Status](docs/STATUS.md): where things stand
- [Requirements](docs/REQUIREMENTS.md) and [Architecture](docs/ARCHITECTURE.md): what it does and how
- [Decisions](docs/DECISIONS.md) and [Approvals](docs/APPROVALS.md): what was chosen and signed off
- [Setup](docs/SETUP.md) and [Runbook](docs/RUNBOOK.md): getting a machine ready and keeping it running
- [AGENTS.md](AGENTS.md): rules for working on the code.

## How this was built

I started with the questions I wanted to ask about my training. Then I set three rules: the connector can only read, it only works with my account, and it drops the measurements after answering.

A test I cared about was a night that crossed midnight. Searching by start date alone missed the sleep that went with the next day's recovery. Matching the two records by WHOOP's cycle ID kept them together.

Before calling it done, I ran the tools in ChatGPT on the web, my Mac and my iPhone and compared the results with the WHOOP app.

I used Claude to help plan and review the design, and Claude Code to help write and test the code. I set the requirements, linked the account and decided when each stage was ready.
