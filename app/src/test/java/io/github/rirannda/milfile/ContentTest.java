package io.github.rirannda.milfile;

import android.database.sqlite.SQLiteDatabase;
import java.io.*;
import java.nio.charset.*;
import java.nio.file.Files;
import java.util.*;
import java.util.zip.*;
import org.junit.*;
import org.junit.rules.TemporaryFolder;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35)
public class ContentTest {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    private Document zip(String ext,String... pairs) throws Exception {
        File f=tmp.newFile();
        try (ZipOutputStream out=new ZipOutputStream(new FileOutputStream(f))) {
            for(int i=0; i<pairs.length; i+=2) {
                out.putNextEntry(new ZipEntry(pairs[i]));
                out.write(pairs[i+1].getBytes(StandardCharsets.UTF_8));
                out.closeEntry();
            }
        }
        return Document.local("data."+ext,f);
    }

    @Test public void typeScriptAndTransportStream() {
        byte[] binary=new byte[512];
        binary[0]=binary[188]=binary[376]=0x47;
        assertEquals(Format.VIDEO,Format.sniff(binary,Format.guess("sun.ts","text/typescript")));
        byte[] code="const name: string = '家';".getBytes(StandardCharsets.UTF_8);
        assertEquals(Format.TEXT,Format.sniff(code,Format.guess("code.ts","video/mp2t")));
        assertTrue(Syntax.supports("ts"));
    }

    @Test public void japanese() {
        String text="東京から大阪まで新幹線で旅行する。こんにちは、世界！";
        for (String name:new String[]{"UTF-8","windows-31j","EUC-JP","ISO-2022-JP","UTF-16"}) {
            byte[] bytes=text.getBytes(Charset.forName(name));
            assertEquals(name,text,TextData.decode(bytes,TextData.detect(bytes)));
        }
    }

    @Test public void quotedCsvAndTrailingColumns() {
        GridData grid=GridData.csv("商品,備考,数\r\nパン,\"A,B\nC\"\"D\",2\r\n水,なし,",',');
        assertEquals(3,grid.cols);
        assertEquals(3,grid.rows.size());
        assertEquals("A,B\nC\"D",grid.rows.get(1).get(1));
        assertEquals("",grid.rows.get(2).get(2));
        assertTrue(GridData.csv("a,b\n".repeat(2000),',').clipped);
    }

    @Test public void markdownAndHex() {
        assertTrue(TextData.markdown("**太字**").contains("<strong>太字</strong>"));
        assertFalse(TextData.markdown("<script>bad()</script>").contains("<script>"));
        assertTrue(TextData.hex(new byte[]{0,65,-1},256).contains("00000100  00 41 FF"));
    }

    @Test public void archiveNamesStayInsideCache() throws Exception {
        Document doc=zip("zip","dir/日本語.txt","テスト","../escape.txt","safe");
        List<Archives.Entry> entries=Archives.list(doc);
        assertEquals(2,entries.size());
        assertEquals("dir/日本語.txt",entries.get(0).name());
        Document nested=Archives.open(doc,entries.get(1),tmp.getRoot());
        assertEquals(tmp.getRoot(),nested.file().getParentFile());
        assertNotEquals("escape.txt",nested.file().getName());
        assertEquals("safe",new String(Files.readAllBytes(nested.file().toPath()),StandardCharsets.UTF_8));
    }

    @Test public void limitsCleanUp() throws Exception {
        try {
            Document.copy(tmp.getRoot(),new ByteArrayInputStream(new byte[999]),10);
            fail();
        } catch(Document.Limit expected) { assertEquals(0,tmp.getRoot().list().length); }
    }

    @Test public void docxAndSlides() throws Exception {
        Document word=zip("docx","word/document.xml","<w:document xmlns:w='word'><w:p><w:r><w:t>文書</w:t></w:r></w:p></w:document>");
        try (Office office=new Office(word)) {assertEquals("文書",office.text());}
        Document slides=zip("pptx","ppt/slides/slide10.xml","<p><t>後</t></p>","ppt/slides/slide2.xml","<p><t>先</t></p>");
        try (Office office=new Office(slides)) {
            String text=office.text();
            assertTrue(text.indexOf("先")>=0 && text.indexOf("先")<text.indexOf("後"));
        }
    }

    @Test public void workbook() throws Exception {
        Document book=zip("xlsx","xl/workbook.xml","<workbook xmlns:r='rels'><sheet name='商品' r:id='rel'/></workbook>",
                "xl/_rels/workbook.xml.rels","<Relationship Id='rel' Target='/xl/worksheets/data.xml'/>",
                "xl/sharedStrings.xml","<sst><si><t>りんご</t></si></sst>",
                "xl/worksheets/data.xml","<worksheet><row><c r='A1' t='s'><v>0</v></c><c r='C1'><v>120</v></c></row></worksheet>");
        try (Office office=new Office(book)) {
            GridData grid=office.sheet(0);
            assertEquals("商品",office.names.get(0));
            assertEquals(Arrays.asList("りんご","","120"),grid.rows.get(0));
        }
    }

    @Test public void openDocument() throws Exception {
        Document doc=zip("ods","content.xml","<table name='表'><table-row><table-cell number-columns-repeated='2'><p>月</p></table-cell></table-row></table>");
        try (Office office=new Office(doc)) {assertEquals(Arrays.asList("月","月"),office.sheet(0).rows.get(0));}
    }

    @Test public void epubUsesReadingOrder() throws Exception {
        Document book=zip("epub","META-INF/container.xml","<rootfile full-path='OPS/book.opf'/>",
                "OPS/book.opf","<package><item id='a' href='1.xhtml' media-type='application/xhtml+xml'/><itemref idref='a'/></package>",
                "OPS/1.xhtml","<html><head><title>見出し</title></head><body><p>小説</p><script>bad()</script></body></html>");
        try (Office office=new Office(book)) {assertEquals("小説",office.text());}
    }

    @Test public void sqliteCopyReadOnly() throws Exception {
        File file=tmp.newFile();
        try (SQLiteDatabase db=SQLiteDatabase.openOrCreateDatabase(file,null)) {
            db.execSQL("create table \"my table\" (x, y)");
            db.execSQL("insert into \"my table\" values ('日本', null)");
        }
        assertEquals(Collections.singletonList("my table"),GridData.tables(file));
        assertEquals(Arrays.asList("日本","NULL"),GridData.table(file,"my table").rows.get(1));
    }

    @Test public void storedCopyIsReadableAndLeavesOriginalIntact() throws Exception {
        Document original=zip("docx","word/document.xml","日本語","folder/test.txt","second");
        byte[] before=Files.readAllBytes(original.file().toPath());
        File copy=Office.storedCopy(original.file());
        try (ZipFile parts=new ZipFile(copy)) {
            assertEquals(2,parts.size());
            ZipEntry e=parts.getEntry("word/document.xml");
            assertEquals(ZipEntry.STORED,e.getMethod());
            try (InputStream in=parts.getInputStream(e)) {
                assertArrayEquals("日本語".getBytes(StandardCharsets.UTF_8),Document.read(in,20));
            }
        }
        assertArrayEquals(before, Files.readAllBytes(original.file().toPath()));
    }

    @Test public void syntaxPreservesSourceAndSeparatesTokens() {
        String code="const value = \"https://example.invalid\"; // 説明\nlet next = 15;";
        android.text.Spanned styled=(android.text.Spanned)Syntax.paint(code,"js");
        assertEquals(code,styled.toString());
        assertTrue(styled.getSpans(0,styled.length(),android.text.style.ForegroundColorSpan.class).length>=5);
        for(String ext:new String[]{"json","py","typ","xml","ts","sql","rs","cpp","kt"})
            assertTrue(Syntax.supports(ext));
        assertEquals("plain",Syntax.paint("plain","txt"));
        String large=new String(new char[300000]);
        assertSame(large,Syntax.paint(large,"java"));
    }
}
