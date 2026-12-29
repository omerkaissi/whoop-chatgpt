# Project status

ChatGPT on the web successfully called the live WHOOP connector. The WHOOP link, read-only data client and Model Context Protocol (MCP) server are complete. All five tools also passed local tests with sample data, including the [overnight sleep example](../README.md#one-night-two-dates).

| Task                      | State | Result                                                                                                                                                    |
| ------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-001 · Repository setup  | Done  | The project has automated checks for formatting, lint, types, tests and secrets.                                                                          |
| T-002 · Temporary server  | Done  | The ChatGPT Mac app called `ping` on a test server.                                                                                                       |
| T-003 · Test cleanup      | Done  | The test result was recorded and the temporary server was removed.                                                                                        |
| T-004 · WHOOP link        | Done  | WHOOP granted six read permissions and offline access. Two consecutive token refreshes succeeded.                                                         |
| T-005 · WHOOP data client | Done  | All six resources and a single cycle lookup returned HTTP 200. [D-007](DECISIONS.md#d-007--whoop-v2-read-paths-and-observed-history) records the results. |
| T-006 · MCP server        | Done  | Discovery, the authorization challenge, consent, link status and token refresh passed. The five tools were tested locally with sample data.               |
| T-007 · ChatGPT clients   | Open  | The web coverage call passed. The Mac and iPhone apps still need separate checks.                                                                         |

## ChatGPT client checks

On December 29, 2026 UTC, a temporary chat on chatgpt.com used the **WHOOP API** plugin. The activity panel showed a data coverage check. The reply listed cycles, recovery, sleep, workouts, body and profile. The result was complete. This tested an existing authenticated connection. A fresh sign-in remains untested.

| Client             | Live check                                                  |
| ------------------ | ----------------------------------------------------------- |
| ChatGPT web        | Passed with the existing connection.                        |
| ChatGPT Mac app    | Pending. The earlier temporary server only answered `ping`. |
| ChatGPT iPhone app | Pending.                                                    |

A separate call to `get_data_coverage` in Codex returned the same six resource names. The Mac app and iPhone checks require their own chats.

## Next checks

In a new text chat on each remaining client, select **WHOOP API**. The account owner handles any sign-in prompts. Use this request for the check.

> Call `get_data_coverage` once. Tell me only whether it succeeded, which resource names it returned and whether the response was truncated. Leave out personal values, dates and counts.

Check the tool activity as well as the answer. Record the client, date, whether it reused a connection or asked for sign-in, and whether the tool ran. If the plugin is missing, record it as unavailable on that client. Keep account details, screenshots and measurements out of the repository.

See the [task briefs](process/tasks/README.md) for the original scope and the [verification record](APPROVALS.md) for the results.
