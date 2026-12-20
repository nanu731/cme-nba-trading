# Daily NBA index checks

[Open the dashboard](https://cme-nba-trading.pages.dev/#checks) · [How the index moves](MECHANICS.md) · [Futures settlement evidence](MARKETS.md#daily-settlement-evidence)

**No official NBA observations yet.** On December 20, 2026 at 06:13:51 UTC, Courtline had reconstructed six close dates for 30 teams. The first 150 team-date observations lacked a licensed source. The December 19 close for all 30 teams was due on December 20 at 15:00 UTC. There is no measured mismatch rate. These estimates cannot establish execution prices, returns or positive expected value.

## Access at a zero-dollar budget

[CME's December benchmark fee list, page 11](https://www.cmegroup.com/market-data/files/benchmark-data-fee-list-december-2026.pdf#page=11) lists $0 per league for the FSPI end-of-day license and feed, including internal display and non-display use. [FutureSports' launch notice](https://futuresports.com/governance/announcements/fspi-nba-team-indexes-commence-publication) requires licensing. The [DataMine catalog](https://www.cmegroup.com/datamine.html) search turned up a hockey index product. It did not establish a usable NBA daily file. No public download with confirmed automation rights was identified.

An inquiry to CME requests the exact NBA product, confirmation of zero total cost, automated retrieval, historical storage and private comparison rights, and written clarification of the daily futures mark. No order or agreement was accepted. The next step requires a written grant, confirmed delivery method and a sample with identifiable release times and correction policy. Validate the source, symbol mapping, coverage and retention terms before connecting a provider. No provider download runs today. [Live quotes](DATA_ACCESS.md) require separate access.

## What the job checks

- At each successful [daily run](DAILY.md), [the cloud comparison](../worker/cloud_index.mjs) rebuilds every day from the December 14 launch label through yesterday, stopping at April 11. The first close includes prior 2026–27 games. It checks paired boxes, the complete 82-game slate for each team and the number of finals against the sealed issue. Retries use that day's frozen basketball inputs and recheck any authorized releases.
- Add regular-season contributions and the Cup Final adjustment to 7,500. The December 11 Cup Final appears once, separately from the regular-season model. Boston received +392 including the title and San Antonio −104. The December 18 estimates were 9,043 and 9,423 respectively. These are calculations from our basketball capture.
- The [administrator's publication schedule](https://futuresports.com/docs/fspi-index-calculation-and-publication-schedule.pdf#page=2) uses 09:00 Chicago time the next calendar day, including weekends. Before that time every team is pending. The calculation groups games by Eastern game date and assumes timely official results. It lacks authoritative confirmation times. Later statistical corrections can change reconstructed history. Check publication timing, version and awards before attributing any discrepancy to a calculation error.
- The [December 31 amendment filing](https://www.cftc.gov/filings/orgrules/rules12152670557.pdf) has a redacted appendix. Comparisons scheduled for publication on or after that date stay provisional pending confirmation. Courtline withholds a verdict for the last regular-season close because the qualification awards require separate evidence. Play-In and playoff closes are outside this job.
- For a valid pair, subtract the official level from the estimate using integer hundredths of one index point. Any nonzero difference, including 0.01 point, triggers a private alert. Positive means our estimate was higher. The unit is independent of contract size. A numerical match alone cannot certify the methodology.

## Active Cloudflare records

The [scheduled job](DAILY.md) keeps normalized inputs and dated versions in private SQLite storage. It checks `grant` for active permission before reading a normalized array under `official/YYYY-MM-DD`. Rows follow the field definitions below. UTC timestamps allow up to milliseconds. The cloud version would also need explicit permission for cloud processing. No grant, release, download integration or public write endpoint exists. Private discrepancies are stored under `latestAlerts` and retained with dated reports under `report/<UTC timestamp>`. A gap is never treated as an agreement.

## Original offline format

The retained Mac directory is `~/Library/Application Support/Courtline/private/records/`. Raw capture files here remain outside Git and Cloudflare. The format below is Courtline's local input contract. CME's delivery schema is unconfirmed.

| Path | Meaning |
| --- | --- |
| `official/grant.json` | Reference to reviewed written permission in `licenseRef`, UTC timestamps `validFrom` inclusive and `validUntil` exclusive, and explicit true values for `nbaDailyInternal` and `retainAndCompare`. A local file cannot confer rights. Without an active grant covering the scheduled publication the job skips the CSV entirely. |
| `official/YYYY-MM-DD.csv` | Normalized licensed release for one labelled close. Header in order is `close_date,symbol,level,published_utc,release`. Use the [NBA index symbol](https://www.cmegroup.com/notices/ser/2026/11/ser-9835.pdf#page=4) such as `NBABOS`, a signed decimal to at most two places, a full UTC timestamp ending in Z and a release identifier. |
| `checks-latest.json` | Last successful report, dates, inputs, statuses and signed `differenceCents` in hundredths of a point. The `alerts` list identifies discrepancies. A warning also appears in the private daily log. |
| `checks/<digest>.json` | Each distinct report, including the input audit digest and available release hashes. A changed release or reconstructed result preserves the earlier report. |

Missing symbols remain missing. Duplicate entries invalidate that team. Malformed rows, wrong dates, non-index symbols or publication outside the time window invalidate the release. Compare any corrected version separately. The [public output](../web/checks.json) contains at most seven dates of estimates and availability indicators. It excludes official levels, differences, agreement, release identifiers and license evidence. The public timestamp reflects the latest successful cloud check. The chart separately shows regular-season history starting at the opening baseline.
