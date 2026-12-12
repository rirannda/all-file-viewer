package io.github.rirannda.milfile;

import org.commonmark.parser.Parser;
import org.commonmark.renderer.html.HtmlRenderer;
import org.json.*;
import java.nio.charset.*;
import java.util.*;

final class TextData {
    static final String[] ENCODINGS = {"自動", "UTF-8", "windows-31j", "EUC-JP", "ISO-2022-JP",
            "UTF-16LE", "UTF-16BE", "ISO-8859-1", "GB18030", "Big5", "EUC-KR"};
    static String detect(byte[] bytes) {
        if (bytes.length>=2) {
            if (bytes[0]==-1 && bytes[1]==-2) return "UTF-16LE";
            if (bytes[0]==-2 && bytes[1]==-1) return "UTF-16BE";
        }
        String utf8 = new String(bytes, StandardCharsets.UTF_8);
        if (utf8.indexOf("\033$")>=0) return "ISO-2022-JP";
        if (utf8.indexOf('\ufffd')<0) return "UTF-8";
        byte[] sample=Arrays.copyOf(bytes,Math.min(65536,bytes.length));
        String sjis=decode(sample,"windows-31j"), euc=decode(sample,"EUC-JP");
        return penalty(euc)<penalty(sjis) ? "EUC-JP" : "windows-31j";
    }
    // Prefer valid multibyte Japanese over replacement characters and stray half-width kana.
    private static int penalty(String value) {
        int score=0;
        for (int i=0; i<value.length(); i++) {
            char c=value.charAt(i);
            if (c==0xfffd) score+=12;
            if (c>=0xff61 && c<=0xff9f) score++;
        }
        return score;
    }
    static String decode(byte[] data, String enc) {
        String text = new String(data, Charset.forName(enc));
        return text.startsWith("\ufeff") ? text.substring(1) : text;
    }
    static String markdown(String text) {
        return HtmlRenderer.builder().escapeHtml(true).sanitizeUrls(true).build()
                .render(Parser.builder().build().parse(text));
    }
    static String pretty(String raw) {
        if (raw.length() > 120000) return raw;
        try {
            if (raw.trim().startsWith("{")) return new JSONObject(raw).toString(2);
            if (raw.trim().startsWith("[")) return new JSONArray(raw).toString(2);
        } catch (JSONException ignored) { }
        return raw;
    }
    static String hex(byte[] data, long offset) {
        final String digits = "0123456789ABCDEF";
        StringBuilder out = new StringBuilder();
        for (int i=0; i<data.length; i+=8) {
            out.append(String.format(Locale.ROOT,"%08X  ",offset+i));
            for (int j=i; j<i+8; j++) {
                if (j<data.length) out.append(digits.charAt(data[j]>>4 & 15)).append(digits.charAt(data[j]&15)).append(' ');
                else out.append("   ");
            }
            out.append(" ");
            for (int j=i; j<Math.min(data.length,i+8); j++) {
                int b = data[j]&255;
                out.append(b>=32 && b<=126 ? (char)b : '.');
            }
            out.append('\n');
        }
        return out.toString();
    }
}
