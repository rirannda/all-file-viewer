"""Build and test the standalone OS WebView hosts."""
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


def digest(path):
    sha = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            sha.update(block)
    return sha.hexdigest()


# WebView2 is shared with the OS. Only the signed loader and .NET binding ship.
SDK_VERSION = "1.0.3405.78"
SDK_SHA256 = "d035807b2aaba871e8c014759626f566e96934e6ce6f0587056ee81d5228c373"
TYPES = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
    ".css": "text/css", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml",
    ".json": "application/json", ".webmanifest": "application/manifest+json",
    ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8",
    ".ttf": "font/ttf", ".otf": "font/otf", ".pdf": "application/pdf"
}


def windows_host(app, exe, archive):
    filename = f"microsoft.web.webview2.{SDK_VERSION}.nupkg"
    if not archive:
        archive = app.parent / filename
        subprocess.run(["curl.exe", "--fail", "--retry", "3", "-sSL", "-o", archive,
                        f"https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/{SDK_VERSION}/{filename}"],
                       check=True)
    if digest(archive) != SDK_SHA256:
        raise RuntimeError("WebView2 SDK checksum mismatch")
    refs = ["Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll"]
    with zipfile.ZipFile(archive) as z:
        for name in refs:
            (app / name).write_bytes(z.read("lib/net462/" + name))
        (app / "WebView2Loader.dll").write_bytes(z.read("runtimes/win-x64/native/WebView2Loader.dll"))
        (app / "WebView2-LICENSE.txt").write_bytes(z.read("LICENSE.txt"))
    csc = Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    subprocess.run([csc, "/nologo", "/target:winexe", "/platform:x64", "/optimize+", "/codepage:65001",
                    "/out:" + str(exe), "/win32icon:" + str(app / "dist/icon.ico"),
                    "/reference:System.Drawing.dll", "/reference:System.Windows.Forms.dll",
                    *["/reference:" + str(app / name) for name in refs], SOURCE / "native/Windows.cs"], check=True)


def linux_host(exe):
    flags = subprocess.check_output(["pkg-config", "--cflags", "--libs",
                                     "webkit2gtk-4.1", "libsoup-3.0"], text=True).split()
    subprocess.run(["cc", "-O2", "-Wall", "-Werror=implicit-function-declaration",
                    "-o", exe, SOURCE / "native/linux.c", *flags], check=True)


def write_manifest(app):
    root = app / "dist"
    with (app / "assets.tsv").open("w", encoding="utf-8", newline="\n") as out:
        for path in sorted(root.rglob("*")):
            if path.is_file():
                mime = TYPES.get(path.suffix, "application/octet-stream")
                out.write(path.relative_to(root).as_posix() + "\t" + mime + "\n")


def package(tmp, archive, output):
    windows = sys.platform == "win32"
    target = "windows" if windows else "linux"
    app = tmp / NAME
    exe = app / (NAME + (".exe" if windows else ""))
    shutil.copytree(SOURCE / "dist", app / "dist",
                    ignore=shutil.ignore_patterns(".git", ".nojekyll", "sw.js", "manifest.webmanifest"))
    page = app / "dist/index.html"
    html = page.read_text("utf-8").replace('<html lang="ja">', '<html lang="ja" data-desktop>')
    html = html.replace('<link rel="manifest" href="manifest.webmanifest">', '')
    if windows:
        windows_host(app, exe, archive)
    else:
        linux_host(exe)
    resources = app

    # Supply the full media corpus only during the installed-app test.
    examples = []
    dest = resources / "dist" / "demo"
    samples = SOURCE.parent / "samples"
    media = []
    for group in ("images", "video", "audio", "adobe"):
        for fixture in sorted((samples / group).iterdir()):
            ext = fixture.suffix[1:]
            kind = "special" if ext in ("mid", "midi", "psd", "psb", "idml") else group
            media.append([ext, kind])
            examples.append(shutil.copyfile(fixture, dest / ("house." + ext)))
    manifest = dest / "checks.json"
    manifest.write_text(json.dumps(media), encoding="utf-8")
    examples.append(manifest)
    for source in ("documents/house.doc", "documents/house.odt", "text/milfile.gpx",
                   "scores/morning.mxl", "games/opening.kif", "science/light.npz"):
        examples.append(shutil.copyfile(samples / source, dest / ("house" + Path(source).suffix)))
    smoke = app / "dist/smoke.js"
    shutil.copyfile(SOURCE / "native/smoke.js", smoke)
    startup = tmp / "起動 テスト.py"
    shutil.copyfile(samples / "sources/milfile.py", startup)
    page.write_text(html.replace("</body>", '<script type="module" src="smoke.js"></script></body>'), "utf-8")
    write_manifest(app)
    log = app / "test.log"
    try:
        with (tmp / "host.log").open("w") as console:
            result = subprocess.run([exe, startup], cwd=tmp, timeout=360, stdout=console,
                                    stderr=subprocess.STDOUT, env={**os.environ, "AFV_SELF_TEST": "1"})
    finally:
        report = (tmp / "host.log").read_text("utf-8", errors="replace")
        if log.exists():
            report += log.read_text("utf-8-sig", errors="replace")
            log.unlink()
        print(report if not windows else ascii(report), flush=True)
    if result.returncode or "AFV PASS " not in report:
        raise RuntimeError("Host smoke test failed")
    smoke.unlink()
    page.write_text(html, "utf-8")
    for file in examples:
        file.unlink()
    write_manifest(app)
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
    parser.add_argument("--webview2-sdk", type=Path, help="Offline WebView2 SDK .nupkg")
    parser.add_argument("--output", type=Path, default=Path.cwd())
    args = parser.parse_args()
    if sys.platform not in ("win32", "linux") or platform.machine().lower() not in ("x86_64", "amd64"):
        raise SystemExit("Run on x64 Windows or Linux")
    if not (SOURCE / "dist" / "index.html").is_file():
        raise SystemExit("Run npm run build in desktop/ first")
    with tempfile.TemporaryDirectory() as work:
        package(Path(work), args.webview2_sdk, args.output.resolve())
