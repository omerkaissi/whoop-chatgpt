# Requirements

Each requirement is testable during implementation and review.

1. **R-01 — Chat access:** Omer can ask ChatGPT about his real WHOOP data in an ordinary chat on chatgpt.com and in the ChatGPT Mac app. iPhone access is desired and must be verified.
2. **R-02 — Available data:** ChatGPT can request the following data through [five read-only tools](ARCHITECTURE.md#mcp). The connector checks the WHOOP profile to verify the owner and leaves profile fields out of [tool results](../apps/worker/src/mcp/rows.ts).

   | Tool              | Available data                                                                                                                                                                               |
   | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | Daily summary     | Strain, kilojoules, average and maximum heart rate, step count, main sleep and nap count per cycle. Recovery includes the score, resting heart rate, HRV (RMSSD), SpO2 and skin temperature. |
   | Workouts          | Sport, strain, heart rate, kilojoules, distance, altitude gain and time in each heart rate zone.                                                                                             |
   | Sleep             | Stages, sleep need, respiratory rate, performance, consistency and efficiency. Naps are optional.                                                                                            |
   | Body measurements | Current height, weight and maximum heart rate.                                                                                                                                               |
   | Coverage          | Record counts and date ranges for cycles, recovery, sleep and workouts over the last 30 UTC days, including today.                                                                           |

   Daily summary, workout and sleep searches can reach records older than the 30-day coverage window. Each search accepts up to 400 UTC days, counting both the start and end dates. Split longer periods into separate calls. A `truncated` result means a page or record limit prevented a complete read.

3. **R-03 — Excluded data:** Journal, Stress Monitor, VO2 max, Healthspan, and continuous heart rate are not available through the API and are out of scope.
4. **R-04 — Cloud operation:** The integration runs entirely in the cloud and does not depend on Omer's computers.
5. **R-05 — Read only:** The integration has no WHOOP write paths.
6. **R-06 — Single user:** Only Omer's WHOOP account can use the server.
7. **R-07 — No health-data database:** The connector fetches measurements on demand and never saves measurements or tool results. It stores encrypted WHOOP access and refresh tokens, the owner ID, link metadata, temporary sign-in state and ChatGPT authorization grants as described in [D-004](DECISIONS.md#d-004--data-storage).
8. **R-08 — Privacy:** No secrets appear in chat, the repository, or logs. No real WHOOP measurements appear in the repository or are shared with development tools.
9. **R-09 — Owner approval:** Omer approves before the project spends money, grants account access, exposes a public endpoint, or shares data with a new service.
10. **R-10 — Portability:** The project can be resumed from any computer using only the repository, password manager, and cloud accounts.
