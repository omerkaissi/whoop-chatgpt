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

I'm training for marathons and Ironman races. That means long weeks of swimming, cycling and running with fatigue stacking up across all three, and the hard part usually isn't doing the sessions. It's knowing when to push and when to back off. A good coach helps with that, but a coach only knows what you remember to tell them.

My WHOOP already records my sleep, recovery, strain and every workout. ChatGPT is good at reasoning about training. I wanted the two connected, so I could ask things like "how did my sleep hold up during my last big build week?" or "am I recovered enough for a long ride tomorrow?" and get an answer based on my own numbers instead of generic advice.

So instead of hiring a coach, I built one that already knows my history.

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

- **ChatGPT** talks to the server through MCP, the standard way ChatGPT connects to outside tools. My [next step](docs/STATUS.md) is to connect the server in ChatGPT and test it there.
- **Cloudflare Worker.** One small TypeScript service running in Cloudflare's cloud, so nothing depends on a computer at home. It has two jobs: it's the MCP server that answers ChatGPT, and it's the sign-in server that decides who gets in.
- **Sign-in.** ChatGPT connects through OAuth. When it does, I sign in with WHOOP, and the server only lets the connection through if that WHOOP account is the one it was set up for. It only accepts ChatGPT as a client, and access expires if it goes unused.
- **Durable Object.** A small piece of private Cloudflare storage that holds the WHOOP sign-in token, encrypted. It also refreshes that token so the connection keeps working without me signing in again.
- **WHOOP API v2.** WHOOP's official developer API, with read-only permissions. Data is fetched when ChatGPT asks a question, handed back for that answer, and never stored. There's no database.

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
- [AGENTS.md](AGENTS.md): rules for anyone (human or AI) working on the code

## How this was built

<!-- Omer writes this in his own words before merging -->
