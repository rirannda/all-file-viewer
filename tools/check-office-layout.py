"""Check the shipped PDF generator's output, not just the file signature.

Requires Node.js 24, Python 3.10+ and PyMuPDF. Run after preview/npm run build.
"""
from pathlib import Path
import os
import subprocess
import tempfile

import fitz

ROOT = Path(__file__).resolve().parents[1]
RENDER = """
import fs from 'node:fs'
import {fixture} from './preview/odt-fixture.mjs'
const assets='app/src/main/assets/preview/'
globalThis.self=globalThis
const fonts=['Regular','Bold'].map(x=>fs.readFileSync(assets+'fonts/BIZUDPGothic-'+x+'.ttf'))
await import('./'+assets+'office.js')
for (const name of ['doc','docx','odt','extra']){
  const input=name==='extra'?fixture():fs.readFileSync('samples/documents/house.'+name)
  self.postMessage=({pdf,error})=>{
    if(error)throw Error(error)
    fs.writeFileSync(process.argv[1]+'/'+name+'.pdf',pdf)
  }
  await self.onmessage({data:{input,fonts,ext:name==='extra'?'odt':name}})
}
"""


def spans(page):
    return [span for block in page.get_text("dict")["blocks"]
            for line in block.get("lines", []) for span in line.get("spans", [])]


def check(path):
    with fitz.open(path) as doc:
        assert len(doc) == 1, path
        page = doc[0]
        assert abs(page.rect.width - 411) < 1 and abs(page.rect.height - 555.6) < 1
        parts = spans(page)
        by_text = {span["text"].strip(): span for span in parts}
        assert by_text["森の家　設計メモ"]["size"] >= 20
        assert by_text["関連資料"]["color"] == 0x00776E
        assert by_text["項目"]["color"] == 0xFFFFFF
        assert by_text["設計内容"]["bbox"][0] - by_text["項目"]["bbox"][0] > 150
        row_y = [by_text[label]["bbox"][1] for label in
                 ("項目", "構造", "室内面積", "テラス", "屋根")]
        assert all(27 < b - a < 30 for a, b in zip(row_y, row_y[1:])), row_y
        assert all(not any(ch in s["text"] for ch in ("\u200b", "\ufffd")) for s in parts)
        assert sum(1 for draw in page.get_drawings() if draw.get("fill")) >= 5
        print(path.name, "heading, colours, columns, row heights and page size OK")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        subprocess.run([os.getenv("CODEX_PRIMARY_RUNTIME_NODE", "node"),
                        "--input-type=module", "-e", RENDER, folder], check=True, cwd=ROOT)
        for ext in ["doc", "docx", "odt"]:
            check(Path(folder) / (ext + ".pdf"))
        with fitz.open(Path(folder) / "extra.pdf") as doc:
            assert len(doc) == 2
            assert len(doc[0].get_image_info()) == 1
            assert "面積表" in doc[0].get_text()
            assert "次のページ" in doc[1].get_text()
            for num, page in enumerate(doc, 1):
                assert f"{num} / 2" in page.get_text()
            print("ODT embedded image, merged table, page break and footer OK")
