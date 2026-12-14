package io.github.rirannda.milfile;

import android.app.AlertDialog;
import android.content.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.widget.*;
import org.json.JSONArray;
import java.util.Arrays;

public class MainActivity extends Screen {
    static final String[] SAMPLES = {"湖の朝.svg", "旅の予算.csv", "旅のメモ.md", "森の家・平面図.dxf", "森の家・立体模型.glb",
            "森の家・設計メモ.docx", "森の家・面積計算.typ"};
    private static final int PICK = 101;
    private LinearLayout recent;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        ScrollView scroll = new ScrollView(this);
        LinearLayout content = column();
        int margin = dp(Math.max(20, (widthDp()-620)/2));
        content.setPadding(margin, dp(8), margin, dp(28));
        scroll.addView(content, F, W);
        root.addView(scroll, F, F);
        LinearLayout head = row();
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.mark);
        logo.setBackground(round(TEAL, 11));
        head.addView(logo, dp(37), dp(37));
        gap(head, 10);
        head.addView(label("all-file-viewer", 21, INK, true), flex());
        tool(head, R.drawable.ic_info, "対応形式と使い方", this::about);
        content.addView(head);
        gap(content, 16);

        LinearLayout hero = row();
        hero.setPadding(dp(21), dp(22), dp(4), dp(22));
        GradientDrawable tint = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{0xff075663, 0xff008675});
        tint.setCornerRadius(dp(24));
        hero.setBackground(tint);
        LinearLayout message = column();
        message.addView(label("ファイルを開く", widthDp() < 365 ? 19 : 23, WHITE, true));
        gap(message, 6);
        message.addView(label("端末やクラウドから選択", 12, 0xffccf3f0, false));
        gap(message, 20);
        TextView choose = button("ファイルを選ぶ", this::pick);
        choose.setTextColor(INK);
        choose.setCompoundDrawablesWithIntrinsicBounds(icon(R.drawable.ic_folder, TEAL).getDrawable().mutate(), null, null, null);
        choose.getCompoundDrawables()[0].setTint(TEAL);
        choose.setCompoundDrawablePadding(dp(8));
        action(choose, WHITE, 15, this::pick);
        message.addView(choose, W, W);
        hero.addView(message, flex());
        ImageView art = new ImageView(this);
        art.setImageResource(R.drawable.stack);
        int edge = dp(Math.min(162, Math.round((widthDp()-40)*0.415f)));
        if (widthDp() > 310) hero.addView(art, edge, edge);
        hero.setOnClickListener(v -> pick());
        content.addView(hero);
        recent = column();
        content.addView(recent);
        gap(content, 24);
        content.addView(label("サンプルで試す", 17, INK, true));
        gap(content, 12);
        for (int i : new int[]{3, 4, 5, 6, 0, 1, 2}) {
            String name = SAMPLES[i];
            content.addView(item(name, Format.guess(name, "").label, Format.guess(name, ""), () ->
                    startActivity(new Intent(this, ViewerActivity.class).putExtra("sample", name))));
            gap(content, 7);
        }
        gap(content, 12);
        TextView details = button("対応形式と使い方", this::about);
        content.addView(details, F, W);
        gap(content, 20);
        LinearLayout privacy = row();
        privacy.setGravity(Gravity.CENTER);
        privacy.addView(icon(R.drawable.ic_shield, SUB), dp(16), dp(16));
        gap(privacy, 5);
        privacy.addView(label("ファイルの処理は端末内で完結します", 12, SUB, false));
        content.addView(privacy);
    }

    private void pick() {
        Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try { startActivityForResult(pick, PICK); }
        catch (ActivityNotFoundException ex) { toast("ファイルを選択できるアプリがありません"); }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == PICK && result == RESULT_OK && data != null && data.getData() != null) {
            Uri uri = data.getData();
            boolean saved = false;
            try {
                getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                saved = true;
            } catch (SecurityException ignored) { }
            open(uri, saved);
        }
    }
    private void open(Uri uri, boolean save) {
        startActivity(new Intent(this, ViewerActivity.class).setData(uri).putExtra("remember", save));
    }
    static JSONArray history(Context ctx) {
        try { return new JSONArray(ctx.getSharedPreferences("library",0).getString("recent","[]")); }
        catch (Exception ignored) { return new JSONArray(); }
    }
    static void remember(Context ctx, Uri uri, String name, String detail) {
        JSONArray list = new JSONArray().put(new JSONArray().put(uri.toString()).put(name).put(detail));
        JSONArray old = history(ctx);
        for (int i=0; i<old.length(); i++) {
            JSONArray entry = old.optJSONArray(i);
            if (entry != null && !uri.toString().equals(entry.optString(0))) {
                if (list.length()<12) list.put(entry);
                else release(ctx, entry.optString(0));
            }
        }
        save(ctx, list);
    }
    private static void save(Context ctx, JSONArray list) {
        ctx.getSharedPreferences("library",0).edit().putString("recent",list.toString()).apply();
    }
    private static void release(Context ctx, String uri) {
        try { ctx.getContentResolver().releasePersistableUriPermission(Uri.parse(uri), Intent.FLAG_GRANT_READ_URI_PERMISSION); }
        catch (SecurityException ignored) { }
    }
    @Override protected void onResume() {
        super.onResume();
        refresh();
    }
    private void refresh() {
        recent.removeAllViews();
        gap(recent, 22);
        JSONArray list = history(this);
        LinearLayout bar = row();
        bar.addView(label("最近開いたファイル", 17, INK, true), flex());
        if (list.length()>0) {
            TextView clear = button("履歴を消去", () -> new AlertDialog.Builder(this)
                    .setMessage("履歴をすべて消去しますか？ 元のファイルは残ります。")
                    .setNegativeButton("キャンセル", null).setPositiveButton("消去", (d,x) -> {
                        for (int i=0; i<list.length(); i++) release(this, list.optJSONArray(i).optString(0));
                        save(this, new JSONArray());
                        refresh();
                    }).show());
            clear.setBackground(null);
            bar.addView(clear);
        }
        recent.addView(bar);
        gap(recent, 12);
        if (list.length()==0) {
            LinearLayout empty = row();
            pad(empty, 16, 20);
            empty.setBackground(round(WHITE, 16));
            empty.addView(icon(R.drawable.ic_clock, SUB), dp(23), dp(23));
            gap(empty, 12);
            empty.addView(label("選んだファイルがここに表示されます", 13, SUB, false), flex());
            recent.addView(empty);
        }
        for (int i=0; i<list.length(); i++) {
            JSONArray item = list.optJSONArray(i);
            String name = item.optString(1);
            recent.addView(item(name, item.optString(2), Format.guess(name,""),
                    () -> open(Uri.parse(item.optString(0)), true)));
            gap(recent, 7);
        }
    }
    private void about() {
        FormatGuide guide;
        try {
            guide = new FormatGuide(getAssets().open("guide.tsv"));
        } catch (java.io.IOException e) {
            toast("対応形式一覧を開けませんでした");
            return;
        }
        LinearLayout content = column();
        pad(content, 22, 10);
        EditText search = new EditText(this);
        search.setSingleLine(true);
        search.setHint("拡張子・ファイル名・種類で検索");
        search.setTextSize(15);
        content.addView(search, F, W);
        ScrollView scroll = new ScrollView(this);
        TextView results = label("", 15, INK, false);
        results.setLineSpacing(dp(4), 1);
        pad(results, 2, 10);
        scroll.addView(results, F, W);
        content.addView(scroll, new LinearLayout.LayoutParams(F, W, 1));
        String help = "all-file-viewer  v1.4.0\\n\\n「ファイルを選ぶ」または他のアプリの「開く」「共有」から読み込めます。右上のメニューでテキスト・16進数表示にも切り替えられます。再度開く許可のあるファイルは履歴に最大12件保存します。\\n\\n最新の Android System WebView をご利用ください。専用表示は32 MiBまでで、展開後のサイズによっては表示を制限します。TS・MPG・MPEG の動画は128 MiBまで端末内で変換します。ODT は本文の簡易表示にも切り替えられます。\\n\\n";
        results.setText(help + guide.search(""));
        search.addTextChangedListener(new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            public void onTextChanged(CharSequence s, int start, int before, int count) {}
            public void afterTextChanged(android.text.Editable s) {
                String query = s.toString().trim();
                results.setText((query.isEmpty() ? help : "") + guide.search(query));
                scroll.scrollTo(0, 0);
            }
        });
        new AlertDialog.Builder(this).setTitle("対応形式と使い方").setView(content)
                .setPositiveButton("閉じる", null).show();
    }
}
