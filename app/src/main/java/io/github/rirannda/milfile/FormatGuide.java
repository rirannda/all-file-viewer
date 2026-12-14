package io.github.rirannda.milfile;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.EnumMap;
import java.util.Locale;

final class FormatGuide {
    private final EnumMap<Format, String> tips = new EnumMap<>(Format.class);

    FormatGuide(InputStream source) throws IOException {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(source, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                String[] pair = line.split("\t", 2);
                if (pair.length == 2) tips.put(Format.valueOf(pair[0]), pair[1]);
            }
        }
    }

    String search(String input) {
        String text = input.trim().toLowerCase(Locale.ROOT);
        String key = Format.ext(text);
        if (key.isEmpty()) key = text;
        Format exact = Format.guess("file." + key, "");
        StringBuilder result = new StringBuilder();
        int count = 0;
        for (Format type : Format.values()) {
            if (type == Format.HEX || (exact != Format.HEX && type != exact)) continue;
            String guide = tips.getOrDefault(type, "");
            boolean group = exact == Format.HEX && (type.label + " " + guide).toLowerCase(Locale.ROOT).contains(text);
            StringBuilder extensions = new StringBuilder();
            for (String ext : type.extensions.split(" ")) {
                if (group || (exact == type ? ext.equals(key) : ext.contains(key))) {
                    if (extensions.length() != 0) extensions.append(" ・ ");
                    extensions.append(ext);
                    count++;
                }
            }
            if (extensions.length() == 0) continue;
            result.append("\n\n■ ").append(type.label).append("\n").append(extensions).append("\n").append(guide);
        }
        return count == 0 ? "該当する形式はありません。テキストや16進数で確認できます。" : count + " 拡張子" + result;
    }
}
