"""Fetch the public R2 catalog without any credentials."""

import hashlib
import json
import shutil
import subprocess
import urllib.request
from pathlib import Path

url = "https://datagov.whu.edu.cn/scidas/catalog-r2.json"
if shutil.which("curl"):
    buf = subprocess.check_output(
        [
            "curl",
            "-q",
            "--fail",
            "--silent",
            "--show-error",
            "--max-time",
            "90",
            "--retry",
            "2",
            "--max-filesize",
            "16000000",
            url,
        ]
    )
else:
    with urllib.request.urlopen(url, timeout=90) as response:
        buf = response.read(16_000_000)
if (
    hashlib.sha256(buf).hexdigest()
    != "8decd78c9338119475591ced7c579758680b470ea9c7936920edae21e77c2489"
):
    raise SystemExit(
        "Catalog version changed or download incomplete. Local data unchanged."
    )
dest = Path(__file__).resolve().parents[1] / "web" / "catalog.json"
tmp = dest.with_suffix(".tmp")
tmp.write_bytes(buf)
tmp.replace(dest)
print(len(json.loads(buf)["nodes"]), "nodes")
