package io.github.rirannda.milfile;

import android.util.Xml;
import org.xmlpull.v1.XmlPullParser;
import java.io.*;
import java.util.*;
import java.util.zip.*;
import static org.xmlpull.v1.XmlPullParser.*;

final class Office implements Closeable {
    private final ZipFile zip;
    private int budget = 20*Document.MB;
    private static final int MAX_TEXT = 400000;
    final ArrayList<String> names = new ArrayList<>();
    private final ArrayList<String> paths = new ArrayList<>();
    private final String ext;

    // Old WebViews can fail to inflate otherwise valid OOXML archives. Supply
    // stored entries on these devices, with a budget on actual bytes read.
    static File storedCopy(File original) throws IOException {
        File tmp = File.createTempFile("parts-", ".zip", original.getParentFile());
        try (ZipFile source=Archives.zip(original);
             ZipOutputStream out=new ZipOutputStream(new BufferedOutputStream(new FileOutputStream(tmp)))) {
            long left=48L*Document.MB;
            if (source.size()>4000) throw new Document.Limit("文書内のファイルが多すぎます。");
            byte[] buf=new byte[32768];
            for (Enumeration<? extends ZipEntry> en=source.entries(); en.hasMoreElements();) {
                ZipEntry entry=en.nextElement();
                if (entry.isDirectory()) continue;
                if (entry.getSize()<0 || entry.getSize()>left) throw new Document.Limit("文書の展開後のサイズが大きすぎます。");
                ZipEntry copy=new ZipEntry(entry.getName());
                copy.setMethod(ZipEntry.STORED);
                copy.setSize(entry.getSize());
                copy.setCompressedSize(entry.getSize());
                copy.setCrc(entry.getCrc());
                out.putNextEntry(copy);
                try (InputStream in=source.getInputStream(entry)) {
                    int n;
                    while ((n=in.read(buf))!=-1) {
                        left-=n;
                        if (left<0 || Thread.interrupted()) throw new IOException();
                        out.write(buf,0,n);
                    }
                }
                out.closeEntry();
            }
        } catch (Exception e) { tmp.delete(); throw e; }
        return tmp;
    }

    Office(Document doc) throws IOException {
        zip = Archives.zip(doc.file());
        ext = doc.ext();
    }
    @Override public void close() throws IOException { zip.close(); }

    private XmlPullParser xml(String path) throws Exception {
        ZipEntry entry = zip.getEntry(path);
        if (entry==null) throw new IOException();
        int limit = Math.min(8*Document.MB, budget);
        if (entry.getSize()>limit || entry.getSize()<0) throw new Document.Limit("文書内のデータが大きすぎます。");
        budget -= (int)entry.getSize();
        byte[] bytes;
        try (InputStream in=zip.getInputStream(entry)) {
            bytes = Document.read(in,(int)entry.getSize());
        }
        XmlPullParser parser = Xml.newPullParser();
        parser.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL, false);
        parser.setInput(new ByteArrayInputStream(bytes),null);
        return parser;
    }
    private static String attr(XmlPullParser p, String name) {
        for (int i=0; i<p.getAttributeCount(); i++) if (p.getAttributeName(i).equals(name)) return p.getAttributeValue(i);
        return "";
    }
    private static int number(String text, int fallback) {
        try {return Integer.parseInt(text);} catch (NumberFormatException e) {return fallback;}
    }

    String text() throws Exception {
        List<String> chapters = new ArrayList<>();
        if (ext.startsWith("doc")) chapters.add("word/document.xml");
        else if (ext.startsWith("ppt")) {
            for (Enumeration<? extends ZipEntry> en = zip.entries(); en.hasMoreElements();) {
                String path = en.nextElement().getName();
                if (path.matches("ppt/slides/slide[0-9]+\\.xml")) chapters.add(path);
            }
            chapters.sort(Comparator.comparingInt(String::length).thenComparing(String::compareTo));
        } else if (ext.equals("epub")) chapters = epub();
        else chapters.add("content.xml");
        StringBuilder result = new StringBuilder();
        int part = 0;
        for (String path : chapters) {
            if (++part>250 || result.length()>=MAX_TEXT) {result.append("\n…（以下省略）"); break;}
            if (ext.startsWith("ppt")) result.append("—  ").append(part).append("  —\n");
            XmlPullParser p = xml(path);
            int body = 0, skip = 0;
            boolean book = ext.equals("epub");
            boolean od = ext.startsWith("od");
            for (int event=p.next(); event!=END_DOCUMENT; event=p.next()) {
                if (result.length()>MAX_TEXT) return result.substring(0,MAX_TEXT)+"\n…（以下省略）";
                String tag = p.getName();
                if (event==START_TAG) {
                    if ("script".equals(tag)||"style".equals(tag)) skip=p.getDepth();
                    if ((book && "body".equals(tag)) || (od && ("p".equals(tag)||"h".equals(tag)))
                            || (!book && !od && "t".equals(tag))) body=p.getDepth();
                    if ("br".equals(tag)||"line-break".equals(tag)) result.append('\n');
                    if ("tab".equals(tag)) result.append('\t');
                } else if (event==TEXT && body>0 && skip==0) {
                    result.append(p.getText());
                } else if (event==END_TAG) {
                    if ("p".equals(tag) || "h".equals(tag) || "li".equals(tag) || (book && tag.matches("h[1-6]"))) result.append('\n');
                    if (p.getDepth()==body) body=0;
                    if (p.getDepth()==skip) skip=0;
                }
            }
            result.append("\n");
        }
        return result.toString().trim();
    }

    private List<String> epub() throws Exception {
        XmlPullParser c = xml("META-INF/container.xml");
        String opf = "";
        while (c.next()!=END_DOCUMENT) if (c.getEventType()==START_TAG && "rootfile".equals(c.getName())) {
            opf = attr(c,"full-path"); break;
        }
        XmlPullParser p = xml(opf);
        String base = opf.substring(0,opf.lastIndexOf('/')+1);
        Map<String,String> files = new HashMap<>();
        List<String> spine = new ArrayList<>();
        while (p.next()!=END_DOCUMENT) if (p.getEventType()==START_TAG) {
            if ("item".equals(p.getName()) && attr(p,"media-type").contains("html")) {
                files.put(attr(p,"id"), android.net.Uri.decode(base+attr(p,"href")));
            } else if ("itemref".equals(p.getName())) {
                String path=files.get(attr(p,"idref"));
                if (path!=null && zip.getEntry(path)!=null) spine.add(path);
            }
        }
        return spine;
    }

    void sheets() throws Exception {
        boolean ods = ext.equals("ods");
        Map<String,String> rels = new HashMap<>();
        if (!ods && zip.getEntry("xl/_rels/workbook.xml.rels")!=null) {
            XmlPullParser r = xml("xl/_rels/workbook.xml.rels");
            while (r.next()!=END_DOCUMENT) if (r.getEventType()==START_TAG && "Relationship".equals(r.getName())) {
                String path=attr(r,"Target");
                rels.put(attr(r,"Id"),path.startsWith("/") ? path.substring(1) : "xl/"+path);
            }
        }
        XmlPullParser p = xml(ods ? "content.xml" : "xl/workbook.xml");
        while (p.next()!=END_DOCUMENT && names.size()<200) if (p.getEventType()==START_TAG && (ods?"table":"sheet").equals(p.getName())) {
            names.add(attr(p,"name"));
            paths.add(rels.getOrDefault(attr(p,"id"),"xl/worksheets/sheet"+names.size()+".xml"));
        }
    }

    GridData sheet(int index) throws Exception {
        sheets();
        if (index>=names.size()) throw new IOException();
        if (ext.equals("ods")) return ods(index);
        List<String> shared = new ArrayList<>();
        if (zip.getEntry("xl/sharedStrings.xml")!=null) {
            XmlPullParser p = xml("xl/sharedStrings.xml");
            StringBuilder value = new StringBuilder();
            while (p.next()!=END_DOCUMENT && shared.size()<100000) {
                if (p.getEventType()==START_TAG && "t".equals(p.getName())) value.append(p.nextText());
                if (p.getEventType()==END_TAG && "si".equals(p.getName())) {
                    shared.add(value.toString()); value.setLength(0);
                }
            }
        }
        GridData grid = new GridData();
        XmlPullParser p = xml(paths.get(index));
        List<String> row = new ArrayList<>();
        String type = "", value = "";
        while (p.next()!=END_DOCUMENT) {
            String tag = p.getName();
            if (p.getEventType()==START_TAG) {
                if ("c".equals(tag)) {
                    type=attr(p,"t");
                    value="";
                    String ref=attr(p,"r");
                    int col=0;
                    for (int i=0; i<ref.length() && ref.charAt(i)>='A' && ref.charAt(i)<='Z' && col<=GridData.COLS; i++)
                        col=col*26+(ref.charAt(i)-'A'+1);
                    while (row.size()<col-1 && row.size()<GridData.COLS) row.add("");
                } else if ("v".equals(tag) || "t".equals(tag)) value+=p.nextText();
            } else if (p.getEventType()==END_TAG) {
                if ("c".equals(tag)) {
                    int n=number(value,-1);
                    if (type.equals("s") && n>=0 && n<shared.size()) value=shared.get(n);
                    if (row.size()<GridData.COLS) row.add(value);
                    else grid.clipped=true;
                } else if ("row".equals(tag)) {
                    if (!grid.add(row)) break;
                    row.clear();
                }
            }
        }
        return grid;
    }

    private GridData ods(int index) throws Exception {
        XmlPullParser p = xml("content.xml");
        GridData grid = new GridData();
        int sheet=-1, repeats=1, rowRepeat=1;
        List<String> row = new ArrayList<>();
        StringBuilder value=new StringBuilder();
        while (p.next()!=END_DOCUMENT) {
            String tag=p.getName();
            if (p.getEventType()==START_TAG && "table".equals(tag)) sheet++;
            if (sheet!=index) continue;
            if (p.getEventType()==START_TAG) {
                if ("table-row".equals(tag)) rowRepeat=number(attr(p,"number-rows-repeated"),1);
                if ("table-cell".equals(tag) || "covered-table-cell".equals(tag)) {
                    repeats=number(attr(p,"number-columns-repeated"),1);
                    value.setLength(0);
                }
            } else if (p.getEventType()==TEXT) {
                if (!p.isWhitespace()) value.append(p.getText());
            } else if (p.getEventType()==END_TAG) {
                if ("table-cell".equals(tag)||"covered-table-cell".equals(tag)) {
                    for (int i=0; i<repeats && row.size()<GridData.COLS; i++) row.add(value.toString());
                } else if ("table-row".equals(tag)) {
                    while (!row.isEmpty() && row.get(row.size()-1).isEmpty()) row.remove(row.size()-1);
                    for (int i=0; !row.isEmpty() && i<rowRepeat; i++) if (!grid.add(row)) return grid;
                    row.clear();
                } else if ("table".equals(tag)) break;
            }
        }
        return grid;
    }
}
