# Requirements

Each requirement is testable during implementation and review.

1. **R-01 — Chat access:** Omer can ask ChatGPT about his real WHOOP data in an ordinary chat on chatgpt.com and in the ChatGPT Mac app. iPhone access is desired and must be verified.
2. **R-02 — Available data:** ChatGPT can read everything exposed by the official WHOOP API v2 under read scopes: cycles (strain, kilojoules, average and maximum heart rate, `step_count`); recovery (score, resting heart rate, HRV RMSSD, SpO2, skin temperature); sleep (stages, sleep need, respiratory rate, performance, consistency, efficiency, naps); workouts (sport, strain, heart rate, kilojoules, distance, altitude, heart-rate zone durations); body measurements; and profile. Current data and all available history are accessible.
3. **R-03 — Excluded data:** Journal, Stress Monitor, VO2 max, Healthspan, and continuous heart rate are not available through the API and are out of scope.
4. **R-04 — Cloud operation:** The integration runs entirely in the cloud and does not depend on Omer's computers.
5. **R-05 — Read only:** The integration has no WHOOP write paths.
6. **R-06 — Single user:** Only Omer's WHOOP account can use the server.
7. **R-07 — No health-data database:** No WHOOP data is stored in a database; only encrypted OAuth tokens are stored, consistent with WHOOP API Terms section 4.2(b).
8. **R-08 — Privacy:** No secrets appear in chat, the repository, or logs. No real WHOOP measurements appear in the repository or are sent to Claude.
9. **R-09 — Owner approval:** Omer approves before the project spends money, grants account access, exposes a public endpoint, or shares data with a new service.
10. **R-10 — Portability:** The project can be resumed from any computer using only the repository, password manager, and cloud accounts.
