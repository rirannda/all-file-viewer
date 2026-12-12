package io.github.rirannda.milfile;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import java.io.*;
import java.util.*;

final class GridData {
    static final int ROWS = 1000, COLS = 64, CELLS = 16000;
    final List<List<String>> rows = new ArrayList<>();
    int cols;
    boolean clipped;
    private int cells, chars;

    boolean add(List<String> row) {
        if (rows.size()>=ROWS || (cells+=row.size())>CELLS || chars>1000000) {
            clipped = true;
            return false;
        }
        if (row.size()>COLS) clipped = true;
        List<String> copy = new ArrayList<>();
        for (String s : row) {
            if (copy.size()==COLS) break;
            copy.add(s.length() > 2048 ? s.substring(0,2048) + "…" : s);
            chars += Math.min(s.length(),2048);
        }
        cols = Math.max(cols,copy.size());
        rows.add(copy);
        return true;
    }

    static GridData csv(String text, char separator) {
        GridData grid = new GridData();
        List<String> row = new ArrayList<>();
        StringBuilder cell = new StringBuilder();
        boolean quoted = false;
        for (int i=0; i<text.length(); i++) {
            char ch = text.charAt(i);
            if (quoted) {
                if (ch!='"') cell.append(ch);
                else if (i+1<text.length() && text.charAt(i+1)=='"') { cell.append(ch); i++; }
                else quoted=false;
            } else if (ch=='"' && cell.length()==0) quoted=true;
            else if (ch==separator || ch=='\r' || ch=='\n') {
                if (row.size()<COLS) row.add(cell.toString());
                else grid.clipped=true;
                cell.setLength(0);
                if (ch!=separator) {
                    if (!grid.add(row)) return grid;
                    row.clear();
                    if (ch=='\r' && i+1<text.length() && text.charAt(i+1)=='\n') i++;
                }
            } else cell.append(ch);
        }
        if (cell.length()>0 || !row.isEmpty() || (!text.isEmpty() && !text.endsWith("\n") && !text.endsWith("\r"))) {
            row.add(cell.toString());
            grid.add(row);
        }
        return grid;
    }

    static List<String> tables(File file) {
        List<String> tables = new ArrayList<>();
        try (SQLiteDatabase db = database(file);
             Cursor c = db.rawQuery("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'android_metadata' ORDER BY name LIMIT 200", null)) {
            while (c.moveToNext()) tables.add(c.getString(0));
        }
        return tables;
    }

    private static SQLiteDatabase database(File file) {
        return SQLiteDatabase.openDatabase(file.getAbsolutePath(),null,
                SQLiteDatabase.OPEN_READONLY | SQLiteDatabase.NO_LOCALIZED_COLLATORS);
    }

    static GridData table(File file, String name) {
        GridData grid = new GridData();
        String sql = "SELECT * FROM \"" + name.replace("\"", "\"\"") + "\" LIMIT " + ROWS;
        try (SQLiteDatabase db = database(file); Cursor c = db.rawQuery(sql, null)) {
            grid.add(Arrays.asList(c.getColumnNames()));
            while (c.moveToNext()) {
                List<String> row = new ArrayList<>();
                for (int i=0; i<Math.min(COLS,c.getColumnCount()); i++) {
                    row.add(c.isNull(i) ? "NULL" : c.getType(i)==Cursor.FIELD_TYPE_BLOB ? "[BLOB]" : c.getString(i));
                }
                if (!grid.add(row)) break;
            }
        }
        return grid;
    }
}
