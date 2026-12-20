source("scripts/injury_history.R")

# The archive encodes the printed Eastern clock in UTC calendar fields.
row <- function(time, id, status = "Out", date = "2026-01-15", method = "exact",
                team = "Boston Celtics", name = paste0("fixture-", id)) {
  data.frame(report_datetime = as.POSIXct(time, tz = "UTC"), game_date = as.Date(date),
             game_id = "0022500001", team, away_team_abbr = "ATL", home_team_abbr = "BOS",
             report_matchup = "ATL@BOS", report_player_name = name,
             person_id = as.integer(id), match_method = method, current_status = status,
             reason = ifelse(is.na(status), "NOT YET SUBMITTED", ""))
}

early <- "2026-01-15 09:45"
at <- "2026-01-15 10:00"
latest <- bind_rows(row(early, 1), row(early, 2), row(early, 3, team = "Atlanta Hawks"),
                    row(at, 1, "Available"), row("2026-01-15 10:15", 1))
got <- injury_snapshots(latest)
stopifnot(nrow(got) == 1, got$team == "BOS", got$opp == "ATL", identical(got$id, 1L),
          got$status == "Available", got$reported == "2026-01-15T10:00")

withdrawn <- injury_snapshots(bind_rows(latest, row(at, NA, NA)))
stopifnot(nrow(withdrawn) == 1, is.na(withdrawn$id), withdrawn$status == "Unsubmitted")
uncertain <- injury_snapshots(bind_rows(
  row(at, 1), row(at, 1, "Probable"), row(at, 2, method = "family"), row(at, NA),
  row(at, 3), row(at, 3, team = "Atlanta Hawks"), row(at, 4, name = "same"),
  row(at, 5, name = "same"), row(at, 6, "Doubtful")
))
stopifnot(identical(na.omit(uncertain$id) |> as.integer(), 6L),
          all(uncertain$status[is.na(uncertain$id)] == "Unknown"),
          sum(is.na(uncertain$id)) == 2)

ahead <- injury_snapshots(bind_rows(
  row(at, 1, date = "2026-01-16"), row(at, 2, date = "2026-01-17"),
  row(at, 3, date = "2026-01-18"), row("2026-01-16 00:00", 4, date = "2026-01-16")
))
stopifnot(identical(ahead$id, c(1L, 2L, 4L)), all((ahead$date - ahead$start) %in% 0:2))
for (stamp in c("2025-11-02 01:30", "2026-03-08 02:30")) {
  day <- substr(stamp, 1, 10)
  bad <- bind_rows(row(paste(day, "00:00"), 1, date = day), row(stamp, 2, date = day))
  stopifnot(nrow(injury_snapshots(bad)) == 0)
}
cat("Injury history checks passed\n")
