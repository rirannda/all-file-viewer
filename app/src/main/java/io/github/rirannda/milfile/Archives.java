package io.github.rirannda.milfile;

import org.apache.commons.compress.archivers.sevenz.*;
import org.apache.commons.compress.archivers.tar.*;
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream;
import org.tukaani.xz.XZInputStream;
import java.io.*;
import java.nio.charset.Charset;
import java.util.*;
import java.util.zip.*;

final class Archives {
    static final int MAX = 5000;
    private static final long LIMIT = 96L*Document.MB;
    record Entry(String name, long size, int index) { }

    static List<Entry> list(Document doc) throws IOException {
        List<Entry> items = new ArrayList<>();
        scan(doc, items, -1, null);
        return items;
    }

    static Document open(Document doc, Entry item, File dir) throws IOException {
        if (item.size() > LIMIT) throw new Document.Limit("アーカイブ内のファイルは 96 MB まで開けます。");
        File result = scan(doc, null, item.index(), dir);
        if (result == null) throw new IOException();
        return Document.local(item.name(), result);
    }

    static ZipFile zip(File file) throws IOException {
        try { return new ZipFile(file); }
        catch (ZipException | IllegalArgumentException e) {
            return new ZipFile(file, Charset.forName("windows-31j"));
        }
    }

    private static File scan(Document doc, List<Entry> list, int selected, File dir) throws IOException {
        String ext = doc.ext();
        int idx = 0;
        switch (ext) {
            case "gz": case "gzip": case "tgz": case "bz2": case "tbz2": case "txz": case "xz":
                if (selected == -1) {
                    String base = doc.name.substring(0, doc.name.lastIndexOf('.'));
                    if (ext.startsWith("t")) base += ".tar";
                    list.add(new Entry(base, -1, 0));
                    return null;
                }
                try (InputStream in = new BufferedInputStream(new FileInputStream(doc.file()));
                     InputStream decoded = ext.endsWith("xz") ? new XZInputStream(in, 32768)
                             : ext.endsWith("bz2") ? new BZip2CompressorInputStream(in) : new GZIPInputStream(in)) {
                    return Document.copy(dir, decoded, LIMIT);
                }
            case "tar":
                try (TarArchiveInputStream tar = new TarArchiveInputStream(new BufferedInputStream(new FileInputStream(doc.file())))) {
                    TarArchiveEntry e;
                    while (idx < MAX && (e=tar.getNextEntry())!=null) {
                        if (e.isDirectory() || !e.isFile() || e.isLink() || e.isSymbolicLink()) continue;
                        if (idx == selected) return Document.copy(dir, tar, LIMIT);
                        if (list!=null) list.add(new Entry(e.getName(), e.getSize(), idx));
                        idx++;
                    }
                }
                break;
            case "7z": case "cb7":
                try (SevenZFile archive = SevenZFile.builder().setFile(doc.file()).setMaxMemoryLimitKiB(32768).get()) {
                    for (SevenZArchiveEntry e : archive.getEntries()) {
                        if (idx >= MAX) break;
                        if (e.isDirectory()) continue;
                        if (idx == selected) {
                            try (InputStream in = archive.getInputStream(e)) { return Document.copy(dir, in, LIMIT); }
                        }
                        if (list!=null) list.add(new Entry(e.getName()==null ? "file" : e.getName(), e.getSize(), idx));
                        idx++;
                    }
                }
                break;
            default:
                try (ZipFile archive = zip(doc.file())) {
                    Enumeration<? extends ZipEntry> entries = archive.entries();
                    while (idx < MAX && entries.hasMoreElements()) {
                        ZipEntry e = entries.nextElement();
                        if (e.isDirectory()) continue;
                        if (idx == selected) {
                            try (InputStream in = archive.getInputStream(e)) { return Document.copy(dir, in, LIMIT); }
                        }
                        if (list!=null) list.add(new Entry(e.getName(), e.getSize(), idx));
                        idx++;
                    }
                }
        }
        return null;
    }
}
