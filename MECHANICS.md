# How the FSPI NBA team index moves

Each of the 30 teams starts the season at **7,500**. Add official game statistics, one result per game and any qualifying milestones. The running total can fall below zero. A futures quote and a daily futures settlement price are separate from this benchmark. [NBA FAQ, questions 1–5](https://futuresports.com/fspi-101/nba-faq)

The [FutureSports NBA guide v1.01, Appendix C](https://futuresports.com/docs/fspi-nba-team-index-methodology-guide.pdf#page=21) sets the Points Attribution Table (PAT) for 2026–27 and the recalculated prelaunch history. The [first official close](https://futuresports.com/governance/announcements/fspi-nba-team-indexes-commence-publication) was for December 14, 2026, published December 15. A season replay includes games before launch. Applying these weights to earlier seasons is a retrospective exercise.

**Scope of the study.** The [research specification](SPEC.md) targets the sum of regular-season game contributions over 7 and 28 calendar days. Reconstructing a published close also requires separate qualification and title awards, reporting delays and the timing of corrections.

## Score one team in one game

For any statistic `X`, define `dX = team X − opponent X`. Include every overtime. The following expression combines all 14 statistical entries in the [PAT, pp. 11–14](https://futuresports.com/docs/fspi-nba-team-index-methodology-guide.pdf#page=13).

```text
shooting = 4 × d2PM + 6 × d3PM + 2 × dFTM
stats    = shooting + dAST + 3 × dBLK + 2 × dREB + 8 × STL − 5 × TOV
game     = stats + result
```

- Subtract made threes from total field goals made to get `2PM`. Count a basket through contact, any credited assist and any made free throw separately. Shooting equals **twice the point margin**. Use that identity as a check and count shooting once.
- Use assists, blocks and **player** rebounds for both teams. Exclude team rebounds. Include both individual and team turnovers in `TOV`, checking whether the feed already includes both.
- Steals and turnovers use **only the team being scored**. On a credited steal the defense earns 8 and the offense loses 5. An unforced turnover can cost 5 with no opposing credit.

Select exactly one result once the NBA confirms the outcome. The statistical formula stays the same throughout the playoffs. [NBA methodology explainer](https://futuresports.com/fspi-101/nba-methodology-explained)

| Game class | Win | Loss |
| --- | ---: | ---: |
| Regular season, Play-In, NBA Cup through semifinals | +50 | −50 |
| Playoffs including the Finals, NBA Cup Final | +100 | −25 |

**Worked check.** The [administrator’s 110–108 illustration](https://futuresports.com/fspi-101/nba-methodology-explained) gives `2×2 + 3 + 3×1 + 2×4 + 8×8 − 5×12 = 22` from statistics. The regular win brings the change to `+72`, taking 7,500 to 7,572.00 before further milestones.

**Check both sides.** Scoring margin, assists, blocks and rebounds cancel when adding the two teams’ changes. Before qualification or titles the sum must equal `8 × combined steals − 5 × combined turnovers`, plus 75 for playoffs or the Cup Final. Score each side independently because this sum can be nonzero.

## Add qualification and titles once

FutureSports applies these at **8 a.m. Central time** on the calendar day after the trigger. The NBA has no monthly milestones. [Publication schedule, §7 and Appendix A](https://futuresports.com/docs/fspi-index-calculation-and-publication-schedule.pdf#page=4) · [NBA stacking rules, pp. 15–17](https://futuresports.com/docs/fspi-nba-team-index-methodology-guide.pdf#page=17)

| Trigger | Adjustment | Check before statistics |
| --- | --- | --- |
| League finishes the regular season | Outside the Play-In, +150 for a playoff berth or −150 for missing out | Wait for the league’s last game even if the team clinched earlier. |
| A Play-In game decides the team’s status | +150 for qualifying or −150 for elimination | With the result, +200 or −200. A team still in the Play-In gets only its game result. |
| NBA Cup Final | +250 to the champion | Winner +350, runner-up −25 |
| NBA Finals clincher | +750 to the champion | Winner +850, runner-up −25 |

A team gets only one qualification decision. A subsequent playoff elimination leaves the berth award intact. Each title award is independent.

## Build the daily close

Use Central time (`America/Chicago`) for cutoffs. Every calendar day counts, including weekends and holidays. At **9 a.m. on T+1** FutureSports publishes the close labelled **T**. Live values can move during play and remain indicative. [Publication schedule, §§1–7](https://futuresports.com/docs/fspi-index-calculation-and-publication-schedule.pdf#page=2)

For a completed game on the morning its milestone is due, test when the NBA marked it official.

| Official time CT | Eligible for that morning’s milestone decision? | Game in that morning’s close? |
| --- | --- | --- |
| Before 8 a.m. | Yes | Yes |
| From 8 a.m. to just before 9 a.m. | No | Yes |
| At or after 9 a.m. | No | No, first subsequent eligible close |

If a deciding game misses the earlier cutoff, flag the award for reconciliation. The schedule specifies exclusion from that decision and gives no automatic catch-up time.

For each publication, start from the previous unrounded level. Add newly eligible games and milestones, then any new statistical corrections not already reflected in those inputs. Keep eight decimal places internally. Round only for publication to two decimals, with ties away from zero.

### Dates, delays and corrections

- **Game date.** Use the venue’s local start date even across midnight. An international game already official before the morning cutoff can enter that publication. Keep the game date, official timestamp, close label and publication timestamp separate. [NBA guide, §3E](https://futuresports.com/docs/fspi-nba-team-index-methodology-guide.pdf#page=11)
- **Interrupted play.** A postponement before tip moves the game to its actual start. Cancellation without play contributes zero. A suspended game moves in full to the resumption date. For a replay use only statistics the NBA retains. Count the game once. [NBA FAQ, question 9](https://futuresports.com/fspi-101/nba-faq)
- **Missing data.** Withhold affected entries until verified NBA inputs arrive. Never fill gaps with estimates. Unofficial games alone do not delay publication. Operational delays exceeding an hour trigger a public notice. [Data hierarchy, §1D](https://futuresports.com/docs/fspi-nba-team-index-methodology-guide.pdf#page=5) · [Publication schedule, §6](https://futuresports.com/docs/fspi-index-calculation-and-publication-schedule.pdf#page=3)
- **NBA amendment.** Apply only the signed difference to each affected team when announced, using the same strict 9 a.m. cutoff for the next close. Preserve earlier closes and milestone decisions. A final box score alone cannot recover when a correction arrived. [Publication schedule, §4](https://futuresports.com/docs/fspi-index-calculation-and-publication-schedule.pdf#page=2)
- **Administrator error.** FutureSports may restate material calculation or methodology errors, normally within the same season. Corrections beyond that window require governance approval. Intraday history stays unchanged. Keep original and revised releases separately. [Maintenance policy, §3](https://futuresports.com/docs/fspi-index-maintenance-error-management-and-methodology-changes.pdf#page=3)

## Reset and verification

Find the month after the last NBA Finals game. Use its sixth day, moving Saturday or Sunday to the following Monday. That day’s publication returns continuing teams to 7,500. New franchises begin at 7,500. A move or rename preserves the reset cycle even if the ticker changes. A departing franchise continues until reset, ending with the preceding calculation day’s close. [NBA guide, §§3C and 4](https://futuresports.com/docs/fspi-nba-team-index-methodology-guide.pdf#page=10)

For a historical check, retain season, team and game identifiers, input versions, timestamps and separate contributions. Reject incomplete boxes for research. Compare reconstructions with authorized publications and check [administrator notices](https://futuresports.com/governance/announcements) for discrepancies. Weights stay fixed during a season. Without the original release history, label the result an estimate.

The [launch notice](https://futuresports.com/governance/announcements/fspi-nba-team-indexes-commence-publication) describes CME licensing. The [FSPI data terms](https://futuresports.com/docs/fspi-data-terms-of-use.pdf) restrict use of website data in software, models and redistribution.
