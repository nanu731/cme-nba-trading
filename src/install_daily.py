"""Install one user-scoped macOS LaunchAgent with pinned program files and private state."""
import os
import plistlib
import shutil
import subprocess
import sys
from pathlib import Path

from run_daily import PUBLIC, ROOT


LABEL = "com.nanu731.courtline.daily"
APP = Path.home()/"Library/Application Support/Courtline"
PLIST = Path.home()/"Library/LaunchAgents"/(LABEL+".plist")
PROGRAM = ("src/daily.py","src/run_daily.py","src/forecast.py","src/ingest.py","src/study.py","src/forward.py","src/compare_windows.py",
           "src/reconcile.py","src/pages_mcp.py",
           "data/forward.json","data/windows.csv","data/sources.json","data/basketball.json.gz","scripts/nba_sources.R",
           "scripts/paper.mjs","scripts/replay.mjs")


def configuration(app):
    def executable(name):
        path = shutil.which(name)
        if not path:
            raise FileNotFoundError(f"The optional Mac scheduler requires {name} on PATH")
        return Path(path)

    node = executable("node").parent
    r = executable("Rscript").parent
    return {
        "Label": LABEL,
        "ProgramArguments":[sys.executable, "-B", str(app/"src/run_daily.py"),
                            "--records", str(app/"private/records"),
                            "--cloudflare-mcp", str(executable("codex"))],
        "WorkingDirectory":str(app),
        "EnvironmentVariables":{"PATH":f"{node}:{r}:/usr/bin:/bin:/usr/sbin:/sbin",
                                "WRANGLER_SEND_METRICS":"false"},
        # The January 17 Manchester game tips at 10:30 Eastern.
        "StartCalendarInterval":[{"Hour":10,"Minute":15},{"Hour":11,"Minute":15},
                                 {"Month":1,"Day":17,"Hour":10,"Minute":5}],
        "StandardOutPath":str(app/"daily.log"),
        "StandardErrorPath":str(app/"errors.log"),
        "ProcessType":"Background",
    }


def install(wrangler_modules):
    if PLIST.exists() or APP.exists():
        raise SystemExit("Existing installation detected. Preserve it and inspect before updating.")
    os.umask(0o077)
    settings = configuration(APP)
    (APP/"web").mkdir(parents=True)
    for file in PROGRAM:
        (APP/file).parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(ROOT/file,APP/file)
    for file in (*PUBLIC,"daily.json"):
        shutil.copyfile(ROOT/"web"/file,APP/"web"/file)
    shutil.copytree(ROOT/"private/rlib",APP/"private/rlib",symlinks=True)
    shutil.copytree(wrangler_modules,APP/"node_modules",symlinks=True)
    shutil.copytree(ROOT/"private/records",APP/"private/records")
    commit = subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True)
    (APP/"revision.txt").write_text(commit)
    PLIST.parent.mkdir(exist_ok=True)
    with PLIST.open("xb") as f:
        plistlib.dump(settings,f)
    subprocess.run(["plutil","-lint",PLIST],check=True)
    service = f"gui/{os.getuid()}"
    subprocess.run(["launchctl","bootstrap",service,PLIST],check=True)
    subprocess.run(["launchctl","kickstart",service+"/"+LABEL],check=True)
    print("Loaded",LABEL,"from",APP)


if __name__ == "__main__":
    install(Path(sys.argv[1]).resolve(strict=True))
