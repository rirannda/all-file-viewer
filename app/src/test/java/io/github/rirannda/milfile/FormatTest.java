package io.github.rirannda.milfile;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35)
public class FormatTest {
    @Test public void dispatch() {
        assertEquals(Format.ARCHIVE, Format.guess("BOOK.CBZ", ""));
        assertEquals(Format.TEXT, Format.guess("main.ts", "text/typescript"));
        assertEquals(Format.OFFICE, Format.sniff("PK\003\004".getBytes(), Format.OFFICE));
        assertEquals(Format.PDF, Format.sniff("%PDF-1.7".getBytes(), Format.HEX));
        assertEquals(Format.HEX, Format.sniff(new byte[]{0,1,2}, Format.HEX));
    }

    @Test public void previewFormats() {
        for (String ext : "doc docm docx xls xlsm xlsx ppt pptm pptx odt".split(" "))
            assertEquals(Format.PRINT,Format.guess("test."+ext,""));
        assertEquals(Format.PRINT,Format.guess("word","application/msword"));
        assertEquals(Format.TYPST,Format.guess("式.TYP","text/plain"));
        Document odt = new Document("文書","application/vnd.oasis.opendocument.text",null,1024);
        assertEquals(Format.PRINT,odt.kind);
        assertEquals("odt",odt.ext());
        assertEquals(Format.PRINT,Format.sniff("PK\003\004".getBytes(),Format.guess("sample.odt","application/zip")));
        assertEquals(Format.OFFICE,Format.guess("data.ods","application/zip"));
        assertEquals(Format.DRAWING,Format.guess("CAD.JWW",""));
        assertEquals(Format.MODEL,Format.guess("tool.STEP",""));
        assertEquals(Format.MODEL,Format.sniff("glTF".getBytes(), Format.HEX));
        assertEquals(Format.DRAWING,Format.sniff("AC1027".getBytes(), Format.HEX));
        for (Format kind:new Format[]{Format.PRINT,Format.DRAWING,Format.MODEL})
            assertEquals(kind,Format.sniff("PK\003\004".getBytes(),kind));
    }

    @Test public void specializedPreviews() {
        int count=0;
        for (Format kind:Format.values()) {
            if (!kind.special()) continue;
            for (String ext:kind.extensions.split(" ")) {
                assertEquals(kind, Format.guess("test."+ext, "text/plain"));
                count++;
            }
        }
        assertEquals(47,count);
        assertEquals(Format.MIDI,Format.guess("music","audio/midi"));
        assertEquals(Format.MIDI,Format.sniff("MThd".getBytes(),Format.HEX));
        for (String ext:"idml kmz xmind mxl npz".split(" ")) {
            Format kind=Format.guess("test."+ext,"application/zip");
            assertTrue(kind.special());
            assertEquals(kind,Format.sniff("PK\003\004".getBytes(),kind));
        }
    }

    @Test public void noDuplicateExtensions() {
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (Format kind:Format.values()) {
            if (kind.extensions.isEmpty()) continue;
            for (String ext:kind.extensions.split(" ")) assertTrue(ext, seen.add(ext));
        }
        assertEquals(226,seen.size());
    }

    @Test public void searchByNameOrTopic() throws Exception {
        FormatGuide guide = new FormatGuide(new java.io.FileInputStream("src/main/assets/guide.tsv"));
        assertTrue(guide.search("").startsWith("226 "));
        assertTrue(guide.search("見積書.XLSX").contains("Excel"));
        assertTrue(guide.search(".HEIC").startsWith("1 "));
        assertTrue(guide.search("図面").contains("dwg"));
        assertTrue(guide.search("Photoshop").contains("psb"));
        assertTrue(guide.search("x.unlisted").startsWith("該当"));
        assertEquals(Format.PDF,Format.sniff("%PDF-1.6".getBytes(), Format.ADOBE));
    }
}
