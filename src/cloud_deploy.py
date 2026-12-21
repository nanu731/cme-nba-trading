"""Release only the Courtline scheduled Worker using the existing signed-in Wrangler."""
import hashlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess

ROOT=Path(__file__).resolve().parents[1]


def frozen(path, digest):
    raw=(ROOT/path).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=digest:
        raise ValueError("Changed migration source "+path)
    return json.loads(raw)


def modules():
    initial=dict(
        playerSeed=frozen("private/rotation-seed.json","6f888a413028e01c8461329a0d6a9dc6359045e04b9a40c9f617347ab2f4e236"),
        issue=frozen("private/records/2026-12-20/forecast.json","175da509f35d4123db5b88fc53bef2b73c035cfe86bfcc14d9d434021d220574"),
        paper=frozen("private/records/paper.jsonl","294dc05895cf3c37485b9db67e0d0c95af3a28f17deb771bfcf4b2c98e15955e"),
        daily=frozen("web/daily.json","647e2eee82475fcbb8e88c4ba7bae31fce37667b71a4a34f790fb1a758342444"),
        forward=frozen("data/forward.json","c7e96f65545c408f62664053f3d3c9d6b87f84ffe8ec2263b19c283bf7ba6d2b"),
        rotation=frozen("web/rotation-forward.json","8dd73a8c600b17ff7ab87886465ebbc15ceeacd92cfad536788f21400cfeef5a"))
    depth=frozen("private/depth-seed.json","8201946ba845d80ecb263e9ab24db826c7f82bd541cb95828d6f8027b650e9ad")
    depth.pop("reference")
    initial["playerSeed"]["depth"]=depth
    files={name:(ROOT/"worker"/name).read_text() for name in ("cloud_worker.mjs","cloud_data.mjs",
           "cloud_index.mjs","cloud_model.mjs","cloud_seed.mjs","cloud_job.mjs","cloud_score.mjs",
           "cloud_players.mjs","cloud_rotation.mjs","cloud_depth.mjs","cloud_trial.mjs","cloud_market.mjs","cloud_market_trial.mjs")}
    files["initial.mjs"]="export default "+json.dumps(initial,separators=(",",":"))
    return files


def deploy():
    wrangler=Path.home()/"Library/Application Support/Courtline/node_modules/.bin/wrangler"
    config=dict(name="courtline-nba-daily",main="cloud_worker.mjs",compatibility_date="2026-06-01",
                workers_dev=True,preview_urls=False,
                compatibility_flags=["global_fetch_strictly_public"],
                durable_objects=dict(bindings=[dict(name="DESK",class_name="Courtline")]),
                migrations=[dict(tag="v1",new_sqlite_classes=["Courtline"])])
    with TemporaryDirectory() as tmp:
        folder=Path(tmp)
        for name,body in modules().items():
            (folder/name).write_text(body)
        (folder/"wrangler.json").write_text(json.dumps(config))
        subprocess.run([wrangler,"deploy","--config","wrangler.json"],cwd=folder,timeout=150,
                       env=dict(os.environ,WRANGLER_SEND_METRICS="false"),check=True)


if __name__=="__main__":
    deploy()
