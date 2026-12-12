"""Build a native portable package from desktop/dist and verified Electron assets."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import tarfile
import tempfile
import zipfile

SOURCE = Path(__file__).resolve().parent
NAME = "all-file-viewer"
VERSION = json.loads((SOURCE / "package.json").read_text())["version"]
ELECTRON = "43.9.2"
CHECKSUMS = {
    "linux": "a5a09c7016fae5f4882d622cabc9360f5aa5198bd49fce820c4a68ddccb7501c",
    "win32": "fbb58f5b5d0d013079875225d875444ae0909d90218f7a394b3a4bb40e2ade2b",
}


def digest(path):
    sha = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            sha.update(block)
    return sha.hexdigest()


def package(tmp, archive, output):
    windows = sys.platform == "win32"
    target = "windows" if windows else "linux"
    suffix = ".exe" if windows else ""
    if not archive:
        file = f"electron-v{ELECTRON}-{sys.platform}-x64.zip"
        url = f"https://github.com/electron/electron/releases/download/v{ELECTRON}/{file}"
        archive = tmp / file
        subprocess.run(["curl.exe" if windows else "curl", "--fail", "-sSL", "--retry", "3", "-o", archive, url], check=True)
    if digest(archive) != CHECKSUMS[sys.platform]:
        raise RuntimeError("Incorrect Electron checksum")
    app = tmp / NAME
    with zipfile.ZipFile(archive) as bundle:
        for info in bundle.infolist():
            # Use Linux user namespaces. No root-owned or setuid binaries in a portable package.
            if info.filename in ("resources/default_app.asar", "chrome-sandbox"):
                continue
            path = Path(bundle.extract(info, app))
            if not windows and info.external_attr >> 16 & 0o111:
                path.chmod(0o755)
    exe = (app / ("electron" + suffix)).rename(app / (NAME + suffix))
    resources = app / "resources" / "app"
    resources.mkdir(parents=True, exist_ok=True)
    for file in ["package.json", "main.cjs", "preload.cjs"]:
        shutil.copyfile(SOURCE / file, resources / file)
    shutil.copytree(SOURCE / "dist", resources / "dist", ignore=shutil.ignore_patterns(".git"))
    # Supply the full media corpus only during the installed-app test.
    examples = []
    dest = resources / "dist" / "demo"
    samples = SOURCE.parent / "samples"
    media = []
    for group in ("images", "video", "audio"):
        for fixture in sorted((samples / group).iterdir()):
            ext = fixture.suffix[1:]
            kind = "special" if ext in ("mid", "midi") else group
            media.append([ext, kind])
            examples.append(shutil.copyfile(fixture, dest / ("house." + ext)))
    manifest = dest / "checks.json"
    manifest.write_text(json.dumps(media), encoding="utf-8")
    examples.append(manifest)
    for source in ("documents/house.doc", "documents/house.odt", "text/milfile.gpx",
                   "scores/morning.mxl", "games/opening.kif", "science/light.npz"):
        examples.append(shutil.copyfile(samples / source, dest / ("house" + Path(source).suffix)))
    flags = [] if windows else ["--ozone-platform=headless", "--disable-gpu"]
    subprocess.run([exe, *flags], check=True, timeout=180, env={**os.environ, "AFV_SELF_TEST": "1"})
    for file in examples:
        file.unlink()
    stem = f"{NAME}-{VERSION}-{target}-x64"
    output.mkdir(parents=True, exist_ok=True)
    if windows:
        result = Path(shutil.make_archive(str(output / stem), "zip", tmp, NAME))
    else:
        result = output / (stem + ".tar.gz")
        with tarfile.open(result, "w:gz", compresslevel=5) as out:
            out.add(app, arcname=NAME)
    line = digest(result) + "  " + result.name + "\n"
    result.with_name(result.name + ".sha256").write_bytes(line.encode())
    print(line)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--electron-zip", type=Path, help="Already downloaded Electron archive")
    parser.add_argument("--output", type=Path, default=Path.cwd())
    args = parser.parse_args()
    if sys.platform not in CHECKSUMS or platform.machine().lower() not in ("x86_64", "amd64"):
        raise SystemExit("Run on x64 Windows or Linux")
    if not (SOURCE / "dist" / "index.html").is_file():
        raise SystemExit("Run npm run build in desktop/ first")
    with tempfile.TemporaryDirectory() as work:
        package(Path(work), args.electron_zip, args.output.resolve())
