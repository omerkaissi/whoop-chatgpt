# WHOOP × ChatGPT

A private connection that lets me ask ChatGPT about my WHOOP data in an ordinary conversation.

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

- **ChatGPT** talks to the server through MCP, the standard way ChatGPT connects to outside tools. I added it once as a connector in ChatGPT, and from then on it is available in my chats.
- **Cloudflare Worker.** One small TypeScript service running in Cloudflare's cloud, so nothing depends on a computer at home. It has two jobs: it's the MCP server that answers ChatGPT, and it's the sign-in server that decides who gets in.
- **Sign-in.** ChatGPT connects through OAuth. When it does, I sign in with WHOOP, and the server only lets the connection through if that WHOOP account is the one it was set up for. It only accepts ChatGPT as a client, and access expires if it goes unused.
- **Durable Object.** A small piece of private Cloudflare storage that holds the WHOOP sign-in token, encrypted. It also refreshes that token so the connection keeps working without me signing in again.
- **WHOOP API v2.** WHOOP's official developer API, with read-only permissions. Data is fetched when ChatGPT asks a question, handed back for that answer, and never stored. There's no database.

## Limits

- WHOOP's API doesn't include Journal, Stress Monitor, VO2 max, Healthspan or second-by-second heart rate, so ChatGPT can't see those.
- This is built for one person. It isn't a public app.

## Project docs

- [Status](docs/STATUS.md): where things stand
- [Requirements](docs/REQUIREMENTS.md) and [Architecture](docs/ARCHITECTURE.md): what it does and how
- [Decisions](docs/DECISIONS.md) and [Approvals](docs/APPROVALS.md): what was chosen and signed off
- [Setup](docs/SETUP.md) and [Runbook](docs/RUNBOOK.md): getting a machine ready and keeping it running
- [AGENTS.md](AGENTS.md): rules for anyone (human or AI) working on the code
