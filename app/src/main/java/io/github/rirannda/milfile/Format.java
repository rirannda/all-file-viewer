package io.github.rirannda.milfile;

import java.util.Locale;

enum Format {
    IMAGE("画像", 0xff3868c1, "jpg jpeg jpe png gif bmp webp heic heif avif wbmp ico dng"),
    SVG("ベクター画像", 0xff3868c1, "svg svgz"),
    DRAWING("2D図面", 0xff175e93, "dxf dwg dwfx jww jwc sfc p21 sfz p2z icd gbr ger gtl gbl gto gbo gts gbs gm1 drl"),
    MODEL("3Dモデル", 0xff00776e, "step stp stpz iges igs ifc ifczip skp ipt glb gltf obj stl 3ds fbx"),
    PDF("PDF", 0xffcc4b49, "pdf"),
    ADOBE("Adobe", 0xffbe3949, "psd psb ai idml"),
    MIDI("MIDI", 0xff8054c5, "mid midi"),
    AUDIO("音声", 0xff8054c5, "mp3 m4a aac flac wav ogg oga opus amr rtttl imy"),
    VIDEO("動画", 0xff8054c5, "mp4 m4v webm mkv 3gp 3gpp ts mpeg mpg mov"),
    MARKDOWN("Markdown", 0xff2769b0, "md markdown mkd"),
    HTML("HTML", 0xffbc591e, "html htm xhtml"),
    TABLE("表", 0xff007b62, "csv tsv"),
    PRINT("Office プレビュー", 0xff3367b8, "doc docx docm xls xlsx xlsm ppt pptx pptm odt"),
    TYPST("Typst", 0xff00776e, "typ"),
    OFFICE("文書・電子書籍", 0xff3367b8, "ods odp epub"),
    ARCHIVE("アーカイブ", 0xffa96a12, "zip jar apk apks aab xapk war cbz 7z cb7 tar tgz gz gzip bz2 tbz2 xz txz"),
    DATABASE("SQLite", 0xff007b62, "sqlite sqlite3 db db3"),
    FONT("フォント", 0xff8154ba, "ttf otf ttc"),
    MAP("地図・活動記録", 0xff00776e, "gpx kml kmz geojson shp tcx igc nmea plt"),
    SCORE("楽譜", 0xff8054c5, "abc musicxml mxl"),
    BOARD("棋譜・局面", 0xff925013, "kif kifu ki2 ki2u csa jkf sfen pgn fen sgf"),
    OUTLINE("マインドマップ・目次", 0xff2769b0, "xmind mm opml xbel"),
    FAMILY("家系図", 0xff2769b0, "ged gedcom"),
    CALENDAR("カレンダー", 0xff00776e, "ics vcs"),
    CONTACT("連絡先", 0xff00776e, "vcf vcard"),
    FINANCE("取引明細", 0xff007b62, "ofx qfx qif"),
    ARRAY("数値配列・天体画像", 0xff8154ba, "npy npz fits fts"),
    TRACE("通信・波形", 0xff326d89, "har vcd"),
    TEXT("テキスト", 0xff326d89, "txt log text json jsonl ndjson xml xsd yaml yml toml ini cfg conf properties env sql " +
            "css scss js jsx tsx mjs vue java kt kts go rs sh bash zsh py rb php c h cc cpp hpp cs swift dart " +
            "lua r pl bat ps1 gradle diff patch tex rst srt vtt ass lrc eml m3u m3u8"),
    HEX("バイナリ", 0xff516071, "");

    final String label;
    final int color;
    final String extensions;

    Format(String label, int color, String extensions) {
        this.label = label;
        this.color = color;
        this.extensions = extensions;
    }

    boolean special() {
        return switch (this) {
            case ADOBE, MIDI, MAP, SCORE, BOARD, OUTLINE, FAMILY, CALENDAR, CONTACT, FINANCE, ARRAY, TRACE -> true;
            default -> false;
        };
    }

    static String ext(String name) {
        int dot = name.lastIndexOf('.');
        if (dot < 0 || dot < name.lastIndexOf('/')) return "";
        return name.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    static Format guess(String name, String mime) {
        String ext = ext(name);
        if (ext.equals("ts") && (mime.startsWith("text/") || mime.contains("typescript"))) return TEXT;
        if (ext.matches("[a-z0-9]+")) {
            for (Format type : values()) {
                if ((" " + type.extensions + " ").contains(" " + ext + " ")) return type;
            }
        }
        if (mime.equals("application/vnd.oasis.opendocument.text") || mime.equals("application/msword") || mime.equals("application/vnd.ms-excel") ||
                mime.equals("application/vnd.ms-powerpoint") || mime.startsWith("application/vnd.openxmlformats-officedocument.")) return PRINT;
        if (mime.equals("text/typst") || mime.equals("application/typst")) return TYPST;
        if (mime.equals("application/dxf") || mime.equals("image/vnd.dxf") ||
                mime.equals("image/vnd.dwg") || mime.equals("application/acad")) return DRAWING;
        if (mime.startsWith("model/gltf") || mime.equals("model/stl") ||
                mime.equals("model/obj") || mime.equals("model/step")) return MODEL;
        if (mime.equals("image/svg+xml")) return SVG;
        if (mime.startsWith("image/")) return IMAGE;
        if (mime.startsWith("video/")) return VIDEO;
        if (mime.equals("audio/midi") || mime.equals("audio/x-midi") || mime.equals("audio/mid")) return MIDI;
        if (mime.startsWith("audio/")) return AUDIO;
        if (mime.equals("application/pdf")) return PDF;
        if (mime.equals("application/zip")) return ARCHIVE;
        if (mime.startsWith("text/") || mime.endsWith("json") || mime.endsWith("xml")) return TEXT;
        return HEX;
    }

    static Format sniff(byte[] data, Format suggested) {
        String head = new String(data, java.nio.charset.StandardCharsets.ISO_8859_1);
        // A TypeScript MIME type can also be supplied for MPEG transport streams.
        if ((suggested == VIDEO || suggested == TEXT) && data.length >= 377 &&
                data[0] == 0x47 && data[188] == 0x47 && data[376] == 0x47 &&
                head.matches("(?s).*[\\x00-\\x08\\x0e-\\x1f].*")) return VIDEO;
        if (head.startsWith("MThd")) return MIDI;
        if (head.startsWith("%PDF-")) return PDF;
        if (head.startsWith("SQLite format 3\0")) return DATABASE;
        if (head.startsWith("PK\003\004") && suggested != OFFICE && suggested != PRINT && suggested != DRAWING && suggested != MODEL &&
                suggested != ADOBE && suggested != MAP && suggested != SCORE && suggested != OUTLINE && suggested != ARRAY) return ARCHIVE;
        if (head.startsWith("GIF8") || head.startsWith("\211PNG") || head.startsWith("\377\330\377")) return IMAGE;
        if (suggested == HEX) {
            if (head.startsWith("glTF") || head.startsWith("Kaydara FBX Binary")) return MODEL;
            if (head.startsWith("jw_cad(c)data") || head.startsWith("JwwData.") || head.startsWith("AutoCAD Binary DXF")
                    || head.matches("(?s)^AC10[0-9]{2}.*")) return DRAWING;
        }
        if (suggested == HEX || suggested == VIDEO) {
            if (head.startsWith("\377\376") || head.startsWith("\376\377")) return TEXT;
            if (!head.isEmpty() && !head.matches("(?s).*[\\x00-\\x08\\x0e-\\x1f].*")
                    && !new String(data, java.nio.charset.StandardCharsets.UTF_8).contains("\ufffd")) return TEXT;
        }
        return suggested;
    }
}
