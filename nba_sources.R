# Offline source checks. Never edit the forecasts or the captured inputs.
.libPaths(c("private/rlib", .libPaths()))
suppressPackageStartupMessages(library(dplyr))

check_finals <- function(schedule, boxes, plays, nba = NULL) {
  finals <- schedule |>
    filter(season_type == 2, status_type_name == "STATUS_FINAL",
           status_type_completed == "true",
           !grepl("All-Star|NBA Cup Championship|In-Season Tournament Championship", notes_headline))
  stopifnot(nrow(finals) > 0, !anyDuplicated(finals$game_id))
  scores <- bind_rows(
    transmute(finals, game_id, game_date, team_id = home_id, team_home_away = "home",
              score = home_score, periods = status_period),
    transmute(finals, game_id, game_date, team_id = away_id, team_home_away = "away",
              score = away_score, periods = status_period)
  ) |>
    left_join(boxes, by = c("game_id", "game_date", "team_id", "team_home_away"),
              relationship = "one-to-one")
  stopifnot(all(scores$score == scores$team_score), all(scores$periods >= 4))

  # A trailing replay can appear after the end marker in the repaired ordering.
  ends <- plays |>
    filter(type_text == "End Game") |>
    transmute(game_id, pbp_home = home_score, pbp_away = away_score, v3_game_id)
  games <- finals |>
    select(game_id, game_date, home_score, away_score, status_period) |>
    left_join(ends, by = "game_id", relationship = "one-to-one") |>
    mutate(espn_ok = pbp_home == home_score & pbp_away == away_score, nba_ok = NA)
  if (!is.null(nba)) {
    last <- nba |>
      filter(action_type == "period", sub_type == "end", period >= 4) |>
      slice_max(order_index, n = 1, by = game_id) |>
      transmute(v3_game_id = game_id, nba_period = period, nba_home = as.integer(score_home),
                nba_away = as.integer(score_away))
    games <- games |>
      left_join(last, by = "v3_game_id", relationship = "one-to-one", na_matches = "never") |>
      mutate(nba_ok = case_when(
        nba_period < status_period & nba_home == nba_away ~ NA,
        TRUE ~ nba_period == status_period & nba_home == home_score & nba_away == away_score
      ))
  }
  # Optional NBA coverage is reported separately. Withhold any observed conflict.
  eligible <- games |> filter(espn_ok, is.na(nba_ok) | nba_ok)
  possessions <- plays |>
    semi_join(eligible, by = "game_id") |>
    filter(!is.na(possession_number)) |>
    distinct(game_id, possession_number, offense_team_id)
  stopifnot(!anyDuplicated(possessions[c("game_id", "possession_number")]))
  teams <- scores |>
    semi_join(eligible, by = "game_id") |>
    left_join(count(possessions, game_id, team_id = offense_team_id, name = "poss"),
              by = c("game_id", "team_id"), relationship = "one-to-one") |>
    arrange(game_id, team_home_away)
  stopifnot(nrow(teams) > 0, all(teams$poss > 0), sum(teams$poss) == nrow(possessions))
  list(games = games, teams = teams)
}

compare_metrics <- function(teams) {
  team <- teams |>
    transmute(Team = factor(team_abbreviation),
              P3A = three_point_field_goals_attempted, P3M = three_point_field_goals_made,
              P2A = field_goals_attempted - P3A, P2M = field_goals_made - P3M,
              FTA = free_throws_attempted, FTM = free_throws_made,
              OREB = offensive_rebounds, DREB = defensive_rebounds,
              TOV = total_turnovers, MIN = 48 + 5 * (periods - 4))
  opponent <- team[match(paste(teams$game_id, teams$opponent_team_id),
                         paste(teams$game_id, teams$team_id)), ]
  stopifnot(!anyNA(opponent), all(opponent$Team != team$Team))
  opponent$Team <- team$Team
  factors <- BasketballAnalyzeR::fourfactors(team, opponent)
  # nbastatR 0.1.153 declares overlapping imports. Only use its named export.
  withCallingHandlers(loadNamespace("nbastatR"), warning = function(w) {
    if (startsWith(conditionMessage(w), "replacing previous import")) invokeRestart("muffleWarning")
  })
  efg <- with(teams, nbastatR::calculate_efg_pct(field_goals_made,
                                               three_point_field_goals_made,
                                               field_goals_attempted))
  # BasketballAnalyzeR returns percentages rounded to two decimals.
  stopifnot(all(abs(100 * efg - factors$F1.Off) <= 0.005 + 1e-10))
  teams |>
    transmute(game_id, team_abbreviation, efg, assigned = poss,
              estimated = factors$POSS.Off, difference = estimated - assigned)
}

check_summary <- function(path) {
  raw <- paste(readLines(path, warn = FALSE), collapse = "\n")
  header <- jsonlite::fromJSON(raw, simplifyVector = FALSE)$header
  if (!isTRUE(header$competitions[[1]]$status$type$completed)) return(NULL)
  plays <- as_tibble(hoopR::helper_espn_nba_pbp(raw))
  box <- as_tibble(hoopR::helper_espn_nba_team_box(raw))
  end <- filter(plays, type_text == "End Game")
  stopifnot(nrow(end) == 1, nrow(box) == 2, all(plays$game_id == header$id),
            all(box$game_id == header$id), !anyDuplicated(plays$id),
            setequal(box$team_home_away, c("home", "away")),
            end$home_score == box$team_score[box$team_home_away == "home"],
            end$away_score == box$team_score[box$team_home_away == "away"])
  cat("Final summary", header$id, nrow(plays), "plays\n")
}

audit_sources <- function(directory) {
  files <- list.files(directory, pattern = "^play_by_play_[0-9]{4}[.]rds$")
  if (length(files) != 1) stop("Expected one season of ESPN play-by-play")
  path <- function(prefix, extension = "rds") {
    year <- sub("^play_by_play_([0-9]{4})[.]rds$", "\\1", files)
    file.path(directory, paste0(prefix, "_", year, ".", extension))
  }
  schedule <- read.csv(path("nba_schedule", "csv"))
  boxes <- read.csv(path("team_box", "csv"))
  plays <- as_tibble(readRDS(path("play_by_play")))
  nba <- if (file.exists(path("nba_play_by_play"))) as_tibble(readRDS(path("nba_play_by_play")))
  result <- check_finals(schedule, boxes, plays, nba)
  games <- result$games
  cat("ESPN season plays", nrow(plays), "through", as.character(max(plays$game_date)), "\n")
  cat("Regular finals", nrow(games), "ESPN scores matched", sum(games$espn_ok, na.rm = TRUE),
      "NBA scores compared", sum(!is.na(games$nba_ok)), "matched", sum(games$nba_ok, na.rm = TRUE), "\n")
  print(filter(games, is.na(espn_ok) | !espn_ok | (!is.na(nba_ok) & !nba_ok)))
  if (file.exists(path("injury_report"))) {
    injuries <- readRDS(path("injury_report"))
    # These UTC calendar fields encode Eastern wall time in the publisher's RDS.
    cat("Latest injury report (Eastern)", format(max(injuries$report_datetime),
        "%Y-%m-%d %H:%M:%S", tz = "UTC"), "versions", n_distinct(injuries$report_datetime), "\n")
  }
  metrics <- compare_metrics(result$teams)
  cat("Team games", nrow(metrics), "eFG checks passed. Mean assigned possessions",
      mean(metrics$assigned), "mean absolute box estimate gap", mean(abs(metrics$difference)), "\n")
  for (file in list.files(directory, "^summary_[0-9]+[.]json$", full.names = TRUE)) check_summary(file)
  invisible(metrics)
}

if (sys.nframe() == 0) {
  args <- commandArgs(trailingOnly = TRUE)
  audit_sources(if (length(args)) args[[1]] else "private/capture")
}
