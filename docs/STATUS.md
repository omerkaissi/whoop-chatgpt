# Project status

All five WHOOP tools worked in ChatGPT on the web and in the Mac and iPhone apps. The WHOOP link, read-only data client and Model Context Protocol (MCP) server are complete. All five tools also passed local tests with sample data, including the [overnight sleep example](../README.md#one-night-two-dates).

| Task                      | State | Result                                                                                                                                                    |
| ------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-001 · Repository setup  | Done  | The project has automated checks for formatting, lint, types, tests and secrets.                                                                          |
| T-002 · Temporary server  | Done  | The ChatGPT Mac app called `ping` on a test server.                                                                                                       |
| T-003 · Test cleanup      | Done  | The test result was recorded and the temporary server was removed.                                                                                        |
| T-004 · WHOOP link        | Done  | WHOOP granted six read permissions and offline access. Two consecutive token refreshes succeeded.                                                         |
| T-005 · WHOOP data client | Done  | All six resources and a single cycle lookup returned HTTP 200. [D-007](DECISIONS.md#d-007--whoop-v2-read-paths-and-observed-history) records the results. |
| T-006 · MCP server        | Done  | Discovery, the authorization challenge, consent, link status and token refresh passed. The five tools were tested locally with sample data.               |
| T-007 · ChatGPT clients   | Done  | All three clients passed the live coverage check. Omer confirmed that the other four tools matched the WHOOP app on each client.                          |

## ChatGPT client checks

### Data coverage

On December 29, 2026 UTC, the **WHOOP API** plugin returned the same six resource names in all three ChatGPT clients when asked to call `get_data_coverage`. They were cycles, recovery, sleep, workouts, body and profile.

| Client             | Live check                                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| ChatGPT web        | Passed. A temporary chat showed the coverage check in the activity panel and returned all six names with no truncation.                 |
| ChatGPT Mac app    | Passed. Omer confirmed a successful call and listed the six names. This used the real connector, separate from the earlier `ping` test. |
| ChatGPT iPhone app | Passed. Omer confirmed a successful call with all six resources.                                                                        |

These checks verify authenticated reads through ChatGPT. The web check reused an existing connection. A fresh sign-in was not tested separately.

### Comparison with the WHOOP app

Omer tested `get_daily_summary`, `list_workouts`, `list_sleeps` and `get_body_measurements` in ChatGPT on the web and in the Mac and iPhone apps. On each client, he confirmed that the results from all four tools matched what he saw in the WHOOP app.

## Repeat the check

In a new text chat, select **WHOOP API**. The account owner handles any sign-in prompts. Use this request for the coverage check.

> Call `get_data_coverage` once. Tell me only whether it succeeded, which resource names it returned and whether the response was truncated. Leave out personal values, dates and counts.

Check the tool activity as well as the answer. Record the client, date, whether it reused a connection or asked for sign-in, and whether the tool ran. If the plugin is missing, record it as unavailable on that client. Keep account details, screenshots and measurements out of the repository.

See the [requirements](REQUIREMENTS.md) for the project scope, [project roles](DECISIONS.md#d-001--project-roles) for design and implementation credits, and the [verification record](APPROVALS.md) for the results.
