"""Public subset of the original issued artifact. Omit input identifiers and schedule."""
import json
from pathlib import Path

from forward import read_freeze


if __name__ == "__main__":
    frozen = read_freeze()
    subset = {k: frozen[k] for k in ("issuedUtc", "model", "start", "through", "windows")}
    Path("web/issued.json").write_text(json.dumps(subset, separators=(",", ":")) + "\n")
