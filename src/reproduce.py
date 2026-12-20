"""Rebuild the frozen study offline, independently of future upstream revisions."""
import gzip
import hashlib
import json
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from compare_windows import compare
from cloud_model_seed import render as render_cloud_seed
from game_ranges import replay as replay_ranges


ROOT = Path(__file__).resolve().parents[1]


def verify():
    if replay_ranges()[0] != (ROOT / "web/ranges.mjs").read_text():
        raise ValueError("Scanner game-count scenarios differ from the frozen replay")
    if render_cloud_seed().encode() != (ROOT / "worker/cloud_seed.mjs").read_bytes():
        raise ValueError("Cloud model seed differs from the frozen inputs. Check the numerical runtime.")
    if [r for r in compare() if r["split"] == "test"] != json.loads(
            (ROOT/"web/comparisons.json").read_bytes()):
        raise ValueError("Benchmark comparison differs from archived forecasts")
    with TemporaryDirectory() as temp:
        folder = Path(temp)
        (folder / "private").mkdir()
        for subdir in ("web", "docs", "data"):
            (folder / subdir).mkdir()
        raw = gzip.decompress((ROOT / "data/basketball.json.gz").read_bytes())
        manifest = (ROOT / "data/sources.json").read_bytes()
        if hashlib.sha256(raw).hexdigest() != json.loads(manifest)["games_sha256"]:
            raise ValueError("Source hash mismatch")
        (folder / "private/games.json").write_bytes(raw)
        (folder / "private/sources.json").write_bytes(manifest)
        (folder / "data/forward.json").write_bytes((ROOT / "data/forward.json").read_bytes())
        for script in ("study.py", "team_analysis.py", "web_forward.py"):
            subprocess.run([sys.executable, ROOT / "src" / script], cwd=folder, check=True)
        for artifact in ["docs/TEAMS.md", "data/windows.csv", "web/study.json", "web/issued.json"]:
            if (folder / artifact).read_bytes() != (ROOT / artifact).read_bytes():
                raise ValueError(f"Byte difference in {artifact}. Check inputs and numerical runtime.")
        subprocess.run([sys.executable, ROOT / "src/forward.py", "verify"], cwd=folder, check=True)
    print("Reproduced the cloud seed, team report, historical windows and both public snapshots byte for byte")


if __name__ == "__main__":
    verify()
