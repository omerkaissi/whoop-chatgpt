# Changelog

## 2026-12-27 How the connector answers a question

The [architecture guide](docs/ARCHITECTURE.md) follows one question about overnight sleep and explains why I sign in twice. The requirements and storage decision now describe what the connector saves, the 30-day coverage window and the 400-day limit per date search.

## 2026-12-27 Overnight sleep example

The README shows how the connector matches a night that starts on January 2 to the January 3 recovery score. It also explains how to run the demo and what the terms in the architecture section mean.

## 2026-12-27 Local sample demo

`npm run demo` shows how the connector matches an overnight sleep to the next morning's recovery using two days of synthetic WHOOP data. You can run it without a WHOOP account.
