"""End-to-end checks for the desktop build. Requires Python Playwright and Chromium."""
import http.server
import json
import os
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
dist = root / "desktop" / "dist"
catalog = json.loads((dist / "formats.json").read_text(encoding="utf8"))
fixtures = {p.suffix[1:]: p for p in (root / "samples").glob("*/*") if p.is_file()}
selectors = {
    "MIDI": ".player .timeline", "MAP": ".track polyline", "SCORE": ".score svg", "BOARD": ".board .tile, .board circle",
    "OUTLINE": "summary", "FAMILY": ".panel button", "CALENDAR": ".event",
    "CONTACT": ".cards dl", "FINANCE": "tbody tr", "ARRAY": "canvas", "TRACE": "svg", "ADOBE": "canvas, .story",
}


class Local(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=dist, **kwargs)

    def log_message(self, *args):
        pass


def check_interactions(frame, ext):
    def click(text):
        frame.get_by_text(text, exact=True).click()

    if ext in ("mid", "midi"):
        control = frame.locator(".play")
        control.click()
        frame.get_by_text("再生中", exact=True).wait_for()
        assert control.evaluate("""async () => {
            const samples = new Float32Array(probe.fftSize)
            for (let i = 0; i < 60; i++) {
                await new Promise(resolve => setTimeout(resolve, 20))
                probe.getFloatTimeDomainData(samples)
                if (samples.some(v => Math.abs(v) > 0.001)) return true
            }
            return false
        }""")
        control.click()
        frame.get_by_text("一時停止", exact=True).wait_for()
        assert control.evaluate("() => probe.context.state === 'suspended'")
        frame.locator(".roll canvas").click()
        slider = frame.locator(".timeline")
        assert abs(float(slider.input_value()) - float(slider.get_attribute("max")) / 2) < .05
        control.click()
        frame.get_by_text("再生中", exact=True).wait_for()
        control.evaluate("() => window.dispatchEvent(new Event('afv-pause'))")
        frame.get_by_text("一時停止", exact=True).wait_for()
    elif ext == "gpx":
        assert "km" in frame.locator(".stats").inner_text()
        click("＋")
        assert frame.locator(".bar strong").inner_text() == "150%"
        click("全体")
    elif ext in ("kif", "sgf", "pgn"):
        click("最初")
        assert frame.locator("input").input_value() == "0"
        click("次の手")
        assert frame.locator("input").input_value() == "1"
        click("最後")
    elif ext in ("musicxml", "mxl", "abc"):
        click("＋")
        assert frame.locator(".score svg").count()
    elif ext == "xmind":
        click("折りたたむ")
        assert frame.locator("details[open]").count() == 0
        click("すべて展開")
    elif ext == "ged":
        click("Nagi Mori")
        assert frame.locator(".panel h2").first.inner_text() == "Nagi Mori"
    elif ext == "ics":
        frame.locator(".month button").first.click()
        assert frame.locator(".event").count() == 1
        click("月の予定")
        assert frame.locator(".event").count() == 2
    elif ext == "vcf":
        frame.locator("input").fill("aoi")
        assert frame.locator(".cards dl").count() == 1
    elif ext in ("ofx", "qif", "qfx"):
        assert "1,810" in frame.locator(".stats").inner_text()
    elif ext == "npz":
        frame.locator("select").select_option(index=1)
        click("暗部を強調")
        frame.locator("canvas").click()
        assert "値 =" in frame.locator(".muted").inner_text()


with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Local) as server, sync_playwright() as p:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    page = browser.new_page(viewport={"width": 390, "height": 790}, is_mobile=True, has_touch=True)
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: errors.append(r.url) if not r.url.startswith(("http://127.0.0.1:", "blob:", "data:")) else None)
    # Tap the compressor output in the test process only, without a physical speaker.
    page.add_init_script("""
        const compressor = AudioContext.prototype.createDynamicsCompressor
        AudioContext.prototype.createDynamicsCompressor = function() {
            const node = compressor.call(this)
            window.probe = this.createAnalyser()
            node.connect(window.probe)
            return node
        }
    """)
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    for kind, selector in selectors.items():
        for ext in catalog[kind]["list"]:
            try:
                page.set_input_files("#picker", fixtures[ext])
                if ext == "ai":
                    page.locator("#stage canvas").wait_for()
                    print("OK", ext, flush=True)
                    page.locator("#back").click()
                    continue
                frame = page.frame_locator("iframe")
                body = frame.locator("body[data-state]")
                body.wait_for()
                assert body.get_attribute("data-state") == "ready", body.inner_text()
                assert frame.locator("#format").inner_text() == ext.upper()
                assert frame.locator(selector).count() > 0
                if os.getenv("AFV_SCREENSHOTS"):
                    page.screenshot(path=str(Path(os.environ["AFV_SCREENSHOTS"]) / (ext + ".png")))
                if ext in ("psd", "psb"):
                    assert frame.locator("canvas").evaluate("c=>Array.from(c.getContext('2d').getImageData(273,70,1,1).data)") == [255,185,91,255]
                    frame.get_by_text("原寸", exact=True).click()
                if ext == "idml":
                    assert frame.locator(".story p").all_text_contents() == ["旅の記録\n湖畔の朝", "山の向こうに太陽が昇った。"]
                check_interactions(frame, ext)
                print("OK", ext, flush=True)
            except Exception as exc:
                print("FAIL", ext, str(exc)[:300], flush=True)
                errors.append(ext)
            page.locator("#back").click()
            page.locator("#home").wait_for()
    for ext, data in [("psd", b"8BPS"), ("idml", b"PK"), ("ai", b"%!PS-Adobe"), ("mid", b"MThd"), ("npy", b"invalid"), ("kml", b"<oops>"), ("mxl", b"PK\x03\x04")]:
        page.set_input_files("#picker", {"name": "broken." + ext, "mimeType": "application/octet-stream", "buffer": data})
        page.frame_locator("iframe").locator("body[data-state=error]").wait_for()
        page.locator("#back").click()
    browser.close()
    assert not errors, errors
    print("Preview, interaction and invalid file checks passed")
