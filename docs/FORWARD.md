# December 21 basketball forecasts

**Pending.** The [frozen forecasts](../data/forward.json) were generated on December 20, 2026 at 04:54:36 UTC, before either window opened. Both cover all 30 teams. Only regular-season game contributions count. No market prices, settlement values or trading results enter this check.

| Eastern dates, inclusive | Games | First possible scoring date, Eastern |
| --- | ---: | --- |
| December 21–27, 2026 | 53 | December 28, 2026 |
| December 21, 2026 – January 17, 2027 | 211 | January 18, 2027 |

The [study](STUDY.md) chose Paired on both horizons. This separate check uses the same 6,560 completed games through December 18 and the same December 19 model weights. A single 30-day projection preserves scheduled back-to-backs. December 19 and 20 add nothing to either total. December 20 can still affect rest on December 21.

The two-day gap means less recent information than in the historical test. The approximate 80% ranges use the original validation residual deciles for each horizon, without recalibration for that gap. Each horizon gives only one block. The shorter window sits inside the longer one, and teams share games. No forward accuracy or trading advantage has been established.

## Separate Rotation comparison

On December 20, 2026 at 17:27:36 UTC we saved [60 independent Rotation projections](../web/rotation-forward.json) using the same December 18 history and schedule. SHA-256 is `8dd73a8c600b17ff7ab87886465ebbc15ceeacd92cfad536788f21400cfeef5a`. No information from the December 19 or 20 results entered these forecasts. No game-specific reports were available for these dates at the shared cutoff. The [player model](ROTATION.md) uses past minutes, starting groups and opponent profiles. It fits separate regressions with complete 2022–23 through 2025–26 blocks, then updates player histories through December 18. The Paired ranges apply only to Paired.

The [cloud scorer](../worker/cloud_score.mjs) requires the original Paired forecast hash, matching horizon and game counts for all teams. It reuses the first verified actuals from Paired. Compare RMSE at each horizon and retain MAE and bias privately. The [Forward page](https://cme-nba-trading.pages.dev/#forward) reads the two league RMSE values after verification. Neither comparison changes the scanner. This single issue cannot establish a persistent advantage.

## Audit

The SHA-256 of the issued file is `c7e96f65545c408f62664053f3d3c9d6b87f84ffe8ec2263b19c283bf7ba6d2b`. Git records the initial addition and its timestamp. Check the original commit for provenance. The timestamp alone cannot independently prove public availability.

For a clean checkout, `make verify` reconstructs the required private input in temporary storage. Running `python3 src/forward.py verify` directly uses the original local `private/games.json`, [study snapshot](../web/study.json) and [window records](../data/windows.csv). It compares the pinned file and both projections to six decimal places without writing anything. The artifact includes hashes of the normalized games and window records. Its schedule rows list Eastern date, home, away and the neutral-site flag from December 20 onward. The [source manifest](../data/sources.json) identifies the SportsDataverse exports used for the study, shared under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Scoring protocol

The [Cloudflare job](DAILY.md) checks these dates automatically and saves scores in private SQLite storage when inputs reconcile. Its rolling forecasts have separate origins and scores. The public Forward page shows the original issuance. The following procedure is the standalone check using the two complete archive files.

After each window closes and all games are final, use a separate local folder containing permitted, updated SportsDataverse `nba_schedule_2027.csv` and `team_box_2027.csv` files. Preserve those exact copies alongside the output for reproducibility. Keep the study inputs unchanged.

```sh
python3 src/forward.py score 7 private/observations
python3 src/forward.py score 28 private/observations
```

The scorer checks the Eastern date and forecast hash before reading observations. It uses the [original import checks](../src/ingest.py) from December 20 through the last day of the requested window. Only dates in the window enter the score. Missing finals, invalid boxes, or changes to any scheduled date, matchup, designated home side or neutral flag in the checked period block scoring. Record an unresolved discrepancy separately and preserve the original forecast.

The JSON output includes input hashes, each team's forecast and realization, RMSE, MAE, mean forecast minus actual, and the fraction inside the ranges. Reproduce with the same files and the original code. No model is refitted during scoring.
