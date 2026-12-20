"""Match the NBA's four dated opening-night sheets to earlier NBA IDs.

private/opening_names.txt is a checked transcription of every column, including
inactive and two-way lists. PDF text positions (2022/23/25) and manually
reviewed OCR (2024) supplied names. To reproduce, use one "YEAR TEAM NAME"
per line in sorted order, omitting two-way asterisks. Use team tricodes from
ingest. Membership is evidence from the day before tip-off, not availability.
Raw NBA Communications releases, in date order:
https://bloximages.chicago2.vip.townnews.com/tucson.com/content/tncms/assets/v3/editorial/4/78/478ce2c8-4e70-11ed-9499-37242ad5c1f5/634ddff91abf0.pdf.pdf
https://bloximages.chicago2.vip.townnews.com/tucson.com/content/tncms/assets/v3/editorial/b/52/b52fd976-71ff-11ee-8fbf-d7479459d4aa/653708216e38d.pdf.pdf
https://x.com/NBAPR/status/1848488220805198060 (Oct 21, 2024, 22:15 UTC)
https://bloximages.chicago2.vip.townnews.com/tucson.com/content/tncms/assets/v3/editorial/4/ff/4ff8d6d8-1df5-4f17-aadb-dacba08d7860/68f6d1c879bf0.pdf.pdf
ID source: https://stats.nba.com/js/data/playermovement/NBA_Player_Movement.json
"""
import csv
import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict

from ingest import PRIVATE, TEAMS


RELEASES = {2022: "2022-10-17", 2023: "2023-10-23", 2024: "2024-10-21", 2025: "2025-10-20"}
# Published spellings and nicknames paired to the NBA's transaction slugs.
ALIASES = {
    "Dorian Finney-Smtih": "Dorian Finney-Smith",
    "Kenyon Martin Jr.": "KJ Martin", "Chis Livingston": "Chris Livingston",
    "Ishmail Wainright": "Ish Wainright", "Aleksandar Vezenkov": "Sasha Vezenkov",
    "Cam Johnson": "Cameron Johnson", "Cui Yongxi": "Yongxi Cui",
    "Ron Holland II": "Ronald Holland II", "Eli Ndiaye": "Eli John Ndiaye",
    "Nikola Durisic": "Nikola Djurisic", "Yang Hansen": "Hansen Yang",
}


def key(name):
    name = unicodedata.normalize("NFD", name).lower()
    name = re.sub(r"(?:[ -](?:jr|sr|ii|iii|iv)\.?)$", "", name)
    return re.sub("[^a-z]", "", name)


def match(day, roster, moves):
    """Use only IDs already observed by the end of the publication date."""
    ids = defaultdict(set)
    for move in moves:
        if move["TRANSACTION_DATE"][:10] <= day and move["PLAYER_SLUG"] and move["PLAYER_ID"]:
            ids[key(move["PLAYER_SLUG"])].add(int(move["PLAYER_ID"]))
    people = {}
    for team, name in roster:
        options = ids[key(ALIASES.get(name, name))]
        # OKC signed this Jaylin Williams on July 19, 2022. The other
        # (1642444) was waived by Denver in 2024 and Sacramento in 2025.
        if (team, name) == ("OKC", "Jaylin Williams"):
            options = options & {1631119}
        if not options and (day, team, name) == ("2025-10-20", "NYK", "Mohamed Diawara"):
            continue  # No prior ID in the movement feed.
        if team not in TEAMS or len(options) != 1:
            raise ValueError(f"Unresolved opening roster entry: {day} {team} {name}")
        pid, = options
        if pid <= 0 or pid in people:
            raise ValueError(f"Invalid or repeated player {pid} on {day}")
        people[pid] = team
    return sorted((day, pid, team) for pid, team in people.items())


def checked(filename, digest):
    raw = (PRIVATE / filename).read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f"Changed opening roster input: {filename}")
    return raw.decode()


def main():
    names = checked("opening_names.txt", "2fe26d83a0cf40d4d35123b7aeae23981121809adfa87e53314e2ac050c39de0")
    data = checked("trade_stats.raw", "cb5761c71314e98f2f657cd3c678594601ff4cf8bd12a95083831e65b53efc66")
    moves = json.loads(data)["NBA_Player_Movement"]["rows"]
    rosters = defaultdict(list)
    for line in names.splitlines():
        year, team, name = line.split(" ", 2)
        rosters[RELEASES[int(year)]].append((team, name))
    rows = []
    for day in RELEASES.values():
        matched = match(day, rosters[day], moves)
        counts = Counter(team for _, _, team in matched)
        if counts.keys() != TEAMS or not all(14 <= n <= 18 for n in counts.values()):
            raise ValueError(f"Incomplete opening roster {day}")
        print(day, len(matched), "of", len(rosters[day]))
        rows.extend(matched)
    with (PRIVATE.parent / "data/opening.csv").open("w", newline="") as output:
        writer = csv.writer(output, lineterminator="\n")
        writer.writerow(("date", "id", "team"))
        writer.writerows(rows)


if __name__ == "__main__":
    main()
