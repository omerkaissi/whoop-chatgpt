# Project status

The WHOOP link, read-only data client and Model Context Protocol (MCP) server are complete. All five tools passed local tests, including the [overnight sleep example](../README.md#one-night-two-dates). The next step is to try the connector in ChatGPT.

| Task                      | State | Result                                                                                                                                                    |
| ------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-001 · Repository setup  | Done  | The project has automated checks for formatting, lint, types, tests and secrets.                                                                          |
| T-002 · Temporary server  | Done  | The ChatGPT Mac app called `ping` on a test server.                                                                                                       |
| T-003 · Test cleanup      | Done  | The test result was recorded and the temporary server was removed.                                                                                        |
| T-004 · WHOOP link        | Done  | WHOOP granted six read permissions and offline access. Two consecutive token refreshes succeeded.                                                         |
| T-005 · WHOOP data client | Done  | All six resources and a single cycle lookup returned HTTP 200. [D-007](DECISIONS.md#d-007--whoop-v2-read-paths-and-observed-history) records the results. |
| T-006 · MCP server        | Done  | Discovery, the authorization challenge, consent, link status and token refresh passed. The five tools were tested locally with sample data.               |
| T-007 · ChatGPT clients   | Open  | Check the connector in the Mac app, on the web and in the iPhone app.                                                                                     |

## Next checks

Remove the old `WHOOP ping test` plugin if it's still listed. Connect the WHOOP server in ChatGPT. On each client, check that sign-in works and ask a question that uses a read-only tool.

See the [task briefs](process/tasks/README.md) for the original scope and the [verification record](APPROVALS.md) for the results.
