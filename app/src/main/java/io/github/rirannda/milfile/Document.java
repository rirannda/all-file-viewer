package io.github.rirannda.milfile;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;
import java.util.Arrays;

final class Document {
    static final int MB = 1024*1024;
    final String name, mime;
    final Uri uri;
    long size;
    Format kind;
    private File file;

    Document(String name, String mime, Uri uri, long size) {
        this.name = name;
        this.mime = mime;
        this.uri = uri;
        this.size = size;
        this.kind = Format.guess(name, mime);
    }

    static Document fromUri(Context ctx, Uri uri) throws IOException {
        if (uri == null || !"content".equals(uri.getScheme())) throw new IOException();
        ContentResolver resolver = ctx.getContentResolver();
        String mime = resolver.getType(uri);
        String name = uri.getLastPathSegment();
        long size = -1;
        try (Cursor c = resolver.query(uri, new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE},
                null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int title = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                int len = c.getColumnIndex(OpenableColumns.SIZE);
                if (title >= 0 && !c.isNull(title)) name = c.getString(title);
                if (len >= 0 && !c.isNull(len)) size = c.getLong(len);
            }
        } catch (IllegalArgumentException ignored) { }
        if (name == null || name.isEmpty()) name = "ファイル";
        return new Document(name, mime == null ? "" : mime, uri, size);
    }

    static Document local(String name, File file) throws IOException {
        Document doc = new Document(name, "", null, file.length());
        doc.file = file;
        doc.detect();
        return doc;
    }

    InputStream stream(Context ctx) throws IOException {
        if (file != null) return new FileInputStream(file);
        InputStream input = ctx.getContentResolver().openInputStream(uri);
        if (input == null) throw new IOException();
        return input;
    }

    android.content.res.AssetFileDescriptor descriptor(Context ctx) throws IOException {
        if (file != null) return new android.content.res.AssetFileDescriptor(
                ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY), 0, file.length());
        android.content.res.AssetFileDescriptor fd = ctx.getContentResolver().openAssetFileDescriptor(uri, "r");
        if (fd == null) throw new IOException();
        return fd;
    }

    File file() throws IOException {
        if (file == null) throw new IOException();
        return file;
    }
    void prepare(Context ctx, File dir) throws IOException {
        if (file != null || kind == Format.AUDIO) return;
        if (kind == Format.VIDEO && !ext().equals("ts") &&
                (!ext().matches("mpeg|mpg") || size < 0 || size > LocalPreview.MEDIA_MAX)) return;
        if (size > 512L*MB) {
            if (kind == Format.HEX || kind == Format.TEXT) return;
            throw new Limit("この形式では 512 MB 以下のファイルを選択してください。");
        }
        try (InputStream in = stream(ctx)) {
            file = copy(dir, in, 512L*MB);
        }
        size = file.length();
        detect();
    }
    private void detect() throws IOException {
        try (InputStream in = new FileInputStream(file)) {
            kind = Format.sniff(read(in, 512), kind);
        }
    }
    String ext() {
        String ext=Format.ext(name);
        return ext.isEmpty() && mime.equals("application/vnd.oasis.opendocument.text") ? "odt" : ext;
    }
    static byte[] read(InputStream in, int limit) throws IOException {
        byte[] data = new byte[limit];
        int pos = 0;
        while (pos < limit) {
            int n = in.read(data, pos, limit - pos);
            if (n <= 0) break;
            pos += n;
        }
        return pos == limit ? data : Arrays.copyOf(data, pos);
    }
    static File copy(File dir, InputStream in, long limit) throws IOException {
        // Names supplied by a provider or archive are only used for display.
        File out = File.createTempFile("view-", ".bin", dir);
        try (OutputStream sink = new FileOutputStream(out)) {
            long count = 0;
            byte[] buf = new byte[32768];
            int n;
            while ((n=in.read(buf)) != -1) {
                if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
                if ((count+=n)>limit) throw new Limit("ファイルが大きすぎるため展開できません。");
                sink.write(buf,0,n);
            }
        } catch (IOException e) {
            out.delete();
            throw e;
        }
        return out;
    }
    void discard() { if (file != null) file.delete(); }

    static final class Limit extends IOException {
        Limit(String msg) { super(msg); }
    }
}
