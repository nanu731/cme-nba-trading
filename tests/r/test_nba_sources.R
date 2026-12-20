source("scripts/nba_sources.R")

# Synthetic finals. One ESPN score disagrees, one NBA score disagrees,
# and the first two plays in every game describe the same possession.
schedule <- data.frame(
  game_id = 1:3, season_type = 2, game_date = "2026-12-01",
  status_type_name = "STATUS_FINAL", status_type_completed = "true",
  notes_headline = "", home_id = 11, away_id = 12, home_score = 99,
  away_score = 96, status_period = 4
)
boxes <- data.frame(
  game_id = rep(1:3, each = 2), game_date = "2026-12-01", team_id = 11:12,
  team_home_away = c("home", "away"), team_score = c(99, 96)
)
plays <- data.frame(
  game_id = rep(1:3, each = 3), v3_game_id = rep(c("01", "02", "03"), each = 3),
  possession_number = c(1, 1, 2), offense_team_id = c(11, 11, 12),
  type_text = c("Foul", "Free Throw", "End Game"),
  home_score = rep(c(99, 97, 99), each = 3), away_score = 96
)
nba <- data.frame(
  game_id = c("01", "03"), action_type = "period", sub_type = "end",
  order_index = 7, period = 4, score_home = c(99, 98), score_away = 96
)
checked <- check_finals(schedule, boxes, plays, nba)
stopifnot(identical(checked$games$espn_ok, c(TRUE, FALSE, TRUE)),
          identical(checked$games$nba_ok, c(TRUE, NA, FALSE)),
          identical(checked$teams$game_id, c(1L, 1L)), all(checked$teams$poss == 1))
stopifnot(nrow(check_finals(schedule, boxes, plays)$teams) == 4)

# An overtime game has no NBA final yet if the last posted period is regulation.
overtime <- schedule
overtime$status_period[3] <- 5
regulation <- nba
regulation$score_home[2] <- 96
partial <- check_finals(overtime, boxes, plays, regulation)
stopifnot(is.na(partial$games$nba_ok[3]), nrow(partial$teams) == 4)
completed <- rbind(regulation, transform(nba[2, ], period = 5, order_index = 8))
stopifnot(identical(check_finals(overtime, boxes, plays, completed)$games$nba_ok[3], FALSE))

fails <- function(expr) inherits(try(expr, silent = TRUE), "try-error")
stopifnot(fails(check_finals(schedule, boxes[-1, ], plays)),
          fails(check_finals(schedule, boxes, rbind(plays, plays[3, ]))))
plays$offense_team_id[2] <- 12
stopifnot(fails(check_finals(schedule, boxes, plays)))
cat("Source audit checks passed\n")
