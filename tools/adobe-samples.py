"""Generate small, reproducible reader fixtures. No vendor software required."""
from pathlib import Path
from struct import pack
from zipfile import ZipFile, ZipInfo

folder = Path(__file__).resolve().parents[1] / "samples" / "adobe"
folder.mkdir(exist_ok=True)


def landscape(x, y):
    if y > 190:
        return (31, 66, 94)
    if y > 66 + abs(x - 128) * .85 or y > 115 + abs(x - 318) * .6:
        return (42, 118, 115)
    if (x - 273)**2 + (y - 70)**2 < 35**2:
        return (255, 185, 91)
    return (204, 232, 242)


def photoshop(version):
    width, height = 400, 240
    header = pack(">4sH6xHIIHH", b"8BPS", version, 3, height, width, 8, 3)
    header += bytes(12 if version == 1 else 16)
    rows = [bytes(landscape(x, y)[c] for x in range(width))
            for c in range(3) for y in range(height)]
    if version == 1:
        return header + b"\0\0" + b"".join(rows)
    # PackBits repeat packets, one 32-bit row length per scanline in PSB.
    packed = []
    for row in rows:
        r = bytearray()
        i = 0
        while i < width:
            n = 1
            while n < 128 and i+n < width and row[i+n] == row[i]:
                n += 1
            r.extend((257-n if n > 1 else 0, row[i]))
            i += n
        packed.append(r)
    sizes = b"".join(pack(">I", len(r)) for r in packed)
    return header + b"\0\1" + sizes + b"".join(packed)


def illustration():
    # Only the public PDF portion that the viewer uses. No private Illustrator data.
    art = b"""0.8 0.91 0.95 rg 0 0 400 240 re f
1 0.72 0.36 rg 240 135 70 70 re f
0.16 0.46 0.45 rg 0 53 m 128 174 l 246 69 l 318 125 l 400 51 l 400 0 l 0 0 l h f
0.12 0.26 0.37 rg 0 0 400 50 re f
"""
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>",
               b"<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
               b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 240] /Resources <<>> /Contents 4 0 R >>",
               b"<< /Length %d >>\nstream\n" % len(art) + art + b"endstream"]
    pdf = b"%PDF-1.5\n%\xe2\xe3\xcf\xd3\n"
    xref = b"xref\n0 5\n0000000000 65535 f \n"
    for i, obj in enumerate(objects, 1):
        xref += b"%010d 00000 n \n" % len(pdf)
        pdf += b"%d 0 obj\n" % i + obj + b"\nendobj\n"
    return pdf + xref + b"trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % len(pdf)


(folder / "mountain.psd").write_bytes(photoshop(1))
(folder / "mountain.psb").write_bytes(photoshop(2))
(folder / "mountain.ai").write_bytes(illustration())
namespace = 'xmlns:idPkg="http://ns.adobe.com/AdobeInDesign/idml/1.0/packaging" DOMVersion="8.0"'
mime = "application/vnd.adobe.indesign-idml-package"
with ZipFile(folder / "journal.idml", "w") as archive:
    archive.writestr(ZipInfo("mimetype"), mime)
    archive.writestr(ZipInfo("META-INF/container.xml"),
                     f'<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles>'
                     f'<rootfile full-path="designmap.xml" media-type="{mime}"/></rootfiles></container>')
    archive.writestr(ZipInfo("designmap.xml"),
                     f'<Document {namespace} Self="d"><idPkg:Story src="Stories/Story_u2.xml"/>'
                     '<idPkg:Story src="Stories/Story_u1.xml"/></Document>')
    for index, content in [(1, "山の向こうに太陽が昇った。"), (2, "旅の記録</Content><Br/><Content>湖畔の朝")]:
        archive.writestr(ZipInfo(f"Stories/Story_u{index}.xml"),
                         f'<idPkg:Story {namespace}><Story Self="u{index}"><ParagraphStyleRange>'
                         f'<CharacterStyleRange><Content>{content}</Content></CharacterStyleRange>'
                         '</ParagraphStyleRange></Story></idPkg:Story>')
