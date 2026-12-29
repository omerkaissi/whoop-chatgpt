# Changelog

## 2026-12-28 Project notes and client checks

The [README](README.md#how-this-was-built) explains the privacy rules and how I checked the results against the WHOOP app on three clients. I removed the finished working notes and kept the [project rules](AGENTS.md) and [verification record](docs/APPROVALS.md).

## 2026-12-28 WHOOP app comparison

I [checked daily summaries, workouts, sleep and body data](docs/STATUS.md#comparison-with-the-whoop-app) in ChatGPT on the web, Mac and iPhone. The results matched my WHOOP app on all three clients.

## 2026-12-28 Storage and ChatGPT client checks

The README explains which sign-in details the connector stores and how it was built. ChatGPT returned the same six resource types on the web, Mac and iPhone using the live connector.

## 2026-12-28 Training questions and workout data

The README gives three examples from endurance training and explains how the connector matches sleep to recovery.

## 2026-12-27 Local setup and project status

[Setup](docs/SETUP.md) starts with the sample demo, and the [runbook](docs/RUNBOOK.md) uses placeholders for deployment details. The [status page](docs/STATUS.md) tracks the server and ChatGPT client checks.

## 2026-12-27 How the connector answers a question

The [architecture guide](docs/ARCHITECTURE.md) follows one question about overnight sleep and explains why I sign in twice. The requirements and storage decision now describe what the connector saves, the 30-day coverage window and the 400-day limit per date search.

## 2026-12-27 Overnight sleep example

The README shows how the connector matches a night that starts on January 2 to the January 3 recovery score. It also explains how to run the demo and what the terms in the architecture section mean.

## 2026-12-27 Local sample demo

`npm run demo` shows how the connector matches an overnight sleep to the next morning's recovery using two days of synthetic WHOOP data. You can run it without a WHOOP account.
