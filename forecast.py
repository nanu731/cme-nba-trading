"""Forecast regular-season basketball contributions independently of market data."""


def contributions(team, opponent):
    """NBA v1.01, regular games only. See MECHANICS.md for the published rules."""
    for box in (team, opponent):
        for key in ("pts", "ast", "blk", "reb", "stl", "tov"):
            if type(box.get(key)) is not int or box[key] < 0:
                raise ValueError(f"Invalid {key} in team box")
    if team["pts"] == opponent["pts"]:
        raise ValueError("Regular-season games must be final and untied")
    return {
        "Scoring": 2 * (team["pts"] - opponent["pts"]),
        "Assists": team["ast"] - opponent["ast"],
        "Blocks": 3 * (team["blk"] - opponent["blk"]),
        "Rebounds": 2 * (team["reb"] - opponent["reb"]),
        "Steals": 8 * team["stl"],
        "Turnovers": -5 * team["tov"],
        "Result": 50 if team["pts"] > opponent["pts"] else -50,
    }
