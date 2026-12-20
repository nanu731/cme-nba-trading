# SportsDataverse NBA Stats injury reports, CC BY 4.0. Retrospective only.
# https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/nba_stats_injury_report
# The printed edition doesn't prove first availability. Even exact publisher
# IDs can be retrospective. Intersect only with the team's prior rotation.
.libPaths(c("private/rlib", .libPaths()))
suppressPackageStartupMessages(library(dplyr))

team_codes <- c(
  "Atlanta Hawks" = "ATL", "Boston Celtics" = "BOS", "Brooklyn Nets" = "BKN",
  "Charlotte Hornets" = "CHA", "Chicago Bulls" = "CHI", "Cleveland Cavaliers" = "CLE",
  "Dallas Mavericks" = "DAL", "Denver Nuggets" = "DEN", "Detroit Pistons" = "DET",
  "Golden State Warriors" = "GSW", "Houston Rockets" = "HOU", "Indiana Pacers" = "IND",
  "LA Clippers" = "LAC", "Los Angeles Lakers" = "LAL", "Memphis Grizzlies" = "MEM",
  "Miami Heat" = "MIA", "Milwaukee Bucks" = "MIL", "Minnesota Timberwolves" = "MIN",
  "New Orleans Pelicans" = "NOP", "New York Knicks" = "NYK", "Oklahoma City Thunder" = "OKC",
  "Orlando Magic" = "ORL", "Philadelphia 76ers" = "PHI", "Phoenix Suns" = "PHX",
  "Portland Trail Blazers" = "POR", "Sacramento Kings" = "SAC", "San Antonio Spurs" = "SAS",
  "Toronto Raptors" = "TOR", "Utah Jazz" = "UTA", "Washington Wizards" = "WAS"
)

injury_snapshots <- function(x) {
  stopifnot(inherits(x$report_datetime, "POSIXct"), all(is.finite(x$report_datetime)),
            inherits(x$game_date, "Date"), is.integer(x$person_id))
  # The RDS stores printed Eastern clocks in UTC calendar fields. Index each
  # edition by its first eligible 10:00 issue. Select globally before joining
  # teams so a withdrawal cannot revive an older player, team or matchup.
  fmt <- "%Y-%m-%dT%H:%M"
  zone <- "America/New_York"
  editions <- x |>
    distinct(report_datetime) |>
    mutate(day = as.Date(report_datetime, tz = "UTC"),
           start = day + as.integer(report_datetime > as.POSIXct(day, tz = "UTC") + 10 * 3600)) |>
    slice_max(report_datetime, n = 1, by = start) |>
    mutate(reported = format(report_datetime, fmt, tz = "UTC"),
           eastern = as.POSIXct(reported, format = fmt, tz = zone)) |>
    # Withhold a nonexistent or repeated Eastern hour without falling back.
    filter(as.numeric(report_datetime) %% 60 == 0,
           format(eastern, fmt, tz = zone) == reported,
           format(eastern - 3600, fmt, tz = zone) != reported,
           format(eastern + 3600, fmt, tz = zone) != reported)

  rows <- x |>
    inner_join(editions, by = "report_datetime", relationship = "many-to-one") |>
    filter(startsWith(game_id, "002"), game_date >= start, game_date <= start + 2) |>
    mutate(team = unname(team_codes[team]),
           opp = if_else(team == home_team_abbr, away_team_abbr, home_team_abbr))
  stopifnot(all(rows$report_matchup == paste0(rows$away_team_abbr, "@", rows$home_team_abbr)),
            all(rows$team == rows$home_team_abbr | rows$team == rows$away_team_abbr),
            all(rows$opp %in% team_codes), all(rows$team != rows$opp))

  valid <- c("Out", "Doubtful", "Questionable", "Probable", "Available")
  rows |>
    # Some trade-day editions list the same player for two teams.
    add_count(start, game_date, person_id, name = "id_rows") |>
    add_count(start, game_date, team, report_player_name, name = "name_rows") |>
    mutate(unsubmitted = any(reason %in% "NOT YET SUBMITTED"),
           .by = c(start, game_date, team, opp)) |>
    mutate(status = case_when(
      unsubmitted ~ "Unsubmitted",
      match_method == "exact" & person_id > 0 & id_rows == 1 & name_rows == 1 &
        !is.na(report_player_name) & trimws(report_player_name) != "" &
        current_status %in% valid ~ current_status,
      TRUE ~ "Unknown"
    )) |>
    transmute(start, date = game_date, team, opp, reported,
              id = if_else(status %in% valid, person_id, NA_integer_), status) |>
    distinct() |>
    arrange(start, date, team, opp, id)
}

# SHA-256 of injury_report_YEAR.rds in ending-year order, 2022 through 2027.
seed_hashes <- c(
  "4ed87d05ed6e085b1a4d2505678a30099f8a9ee4027171737b429717f7c9996d",
  "d315da099c563748e2af2642a7fdb8ac494cb62002408aa9f0d784dec0bb4e7d",
  "d00e68e61d68e8f19f8abb98b8ea0df7217f243a102f7b9ecab01b690ab29a16",
  "d386cda644fccd2341935c2d55f04e284b6caa4269f2725141826a61640d4574",
  "6a0063cf5600513147c037c801fc7f572f7ac10126a10d9886c9f99a0a4298f6",
  "b60b4d4ad107600130b23d8c8961cd46c1d8b2d1a3cc700e184bae7f25a3e598"
)

if (sys.nframe() == 0) {
  years <- 2022:2027
  files <- paste0("injury_report_", years, ".rds")
  cache <- "../nba-match-predictor/data/cache"
  fallback <- c(rep(file.path(cache, "upset_pregame/availability"), 2),
                rep(file.path(cache, "availability_history"), 3), "private/capture")
  local <- file.path("private", files)
  paths <- ifelse(file.exists(local), local, file.path(fallback, files))
  hashes <- unname(tools::sha256sum(paths))
  stopifnot(!anyNA(hashes))
  if (any(hashes != seed_hashes)) warning("Revised RDS inputs: ", paste(files[hashes != seed_hashes], collapse = ", "))
  history <- bind_rows(lapply(seq_along(paths), function(i) {
    x <- readRDS(paths[i])
    stopifnot(nrow(x) > 0, all(x$season == years[i]))
    injury_snapshots(x)
  }))
  write.csv(history, "private/injuries.csv", row.names = FALSE, na = "")
  write.csv(data.frame(files, sha256 = hashes), "private/injury_sources.csv", row.names = FALSE)
  print(count(history, days_ahead = as.integer(date - start), status))
}
