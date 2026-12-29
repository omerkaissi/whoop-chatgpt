# Verification record

The WHOOP link, data client and MCP server passed their checks. The [client record](STATUS.md#chatgpt-client-checks) covers the live connector on web, Mac and iPhone. The [original Mac test](process/GATE-0-CHECKLIST.md) used a temporary server.

| Check                               | Result | Date (UTC) | Evidence                                                                                                                                                                                                              |
| ----------------------------------- | ------ | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gate 0 · Temporary server           | Passed | 2026-12-15 | Omer confirmed that the Mac app received `ok` from `ping`. Web and iPhone were untested. The [test server was removed](https://github.com/omerkaissi/whoop-chatgpt/pull/6).                                           |
| Gate 1 · WHOOP link and data client | Passed | 2026-12-15 | [Account linking and two refreshes](https://github.com/omerkaissi/whoop-chatgpt/pull/7) succeeded. [Live reads](https://github.com/omerkaissi/whoop-chatgpt/pull/8) succeeded for six resources and one cycle lookup. |
| Gate 2 · MCP server                 | Passed | 2026-12-15 | [Server checks](https://github.com/omerkaissi/whoop-chatgpt/pull/10) covered discovery, HTTP 401, consent, link status and refresh. All five tools passed local protocol tests.                                       |
| Gate 3 · ChatGPT clients            | Passed | 2026-12-29 | Authenticated coverage calls returned six resource types on all three clients. The web call was observed directly. Omer confirmed the Mac and iPhone results. Fresh sign-in was not separately tested.                |
