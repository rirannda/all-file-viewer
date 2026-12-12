package io.github.rirannda.milfile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.*;
import java.util.Locale;

abstract class Screen extends Activity {
    static final int F = -1, W = -2;
    static final int BG = 0xfff6f8fa, INK = 0xff142f39, SUB = 0xff536974, TEAL = 0xff00776e,
            MINT = 0xffdef4ee, WHITE = Color.WHITE, RULE = 0xffe3e9ed;
    LinearLayout root;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = column();
        root.setBackgroundColor(BG);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets pad = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(pad.left, pad.top, pad.right, pad.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
    }

    int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    int widthDp() { return getResources().getConfiguration().screenWidthDp; }

    LinearLayout column() {
        LinearLayout view = new LinearLayout(this);
        view.setOrientation(LinearLayout.VERTICAL);
        return view;
    }
    LinearLayout row() {
        LinearLayout view = new LinearLayout(this);
        view.setGravity(Gravity.CENTER_VERTICAL);
        return view;
    }
    void pad(View v, int h, int y) { v.setPadding(dp(h), dp(y), dp(h), dp(y)); }
    TextView label(CharSequence text, int size, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setTextSize(size);
        v.setTextColor(color);
        v.setText(text);
        v.setIncludeFontPadding(false);
        if (bold) v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }
    void oneLine(TextView text) {
        text.setSingleLine(true);
        text.setEllipsize(TextUtils.TruncateAt.MIDDLE);
    }
    GradientDrawable round(int color, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(radius));
        return d;
    }
    void action(View v, int bg, int radius, Runnable run) {
        v.setBackground(new RippleDrawable(ColorStateList.valueOf(0x24007872), round(bg, radius), round(WHITE, radius)));
        v.setFocusable(true);
        v.setOnClickListener(x -> run.run());
    }
    TextView button(String title, Runnable run) {
        TextView v = label(title, 14, TEAL, true);
        v.setGravity(Gravity.CENTER);
        v.setMinHeight(dp(46));
        pad(v, 12, 8);
        action(v, MINT, 14, run);
        return v;
    }
    ImageView icon(int id, int color) {
        ImageView v = new ImageView(this);
        v.setImageResource(id);
        v.setColorFilter(color);
        return v;
    }
    ImageView tool(LinearLayout bar, int id, String description, Runnable run) {
        ImageView v = icon(id, INK);
        v.setContentDescription(description);
        v.setTooltipText(description);
        pad(v, 12, 12);
        action(v, 0, 24, run);
        bar.addView(v, dp(48), dp(48));
        return v;
    }
    LinearLayout.LayoutParams fill() { return new LinearLayout.LayoutParams(F, 0, 1); }
    LinearLayout.LayoutParams flex() { return new LinearLayout.LayoutParams(0, W, 1); }
    void gap(LinearLayout parent, int size) { parent.addView(new Space(this), dp(size), dp(size)); }
    void rule(LinearLayout parent) {
        View v = new View(this);
        v.setBackgroundColor(RULE);
        parent.addView(v, F, Math.max(1, dp(0.7f)));
    }
    LinearLayout item(String name, String detail, Format kind, Runnable run) {
        LinearLayout r = row();
        pad(r, 14, 13);
        action(r, WHITE, 14, run);
        String ext = Format.ext(name).toUpperCase(Locale.ROOT);
        if (ext.isEmpty() || ext.length() > 5) ext = "FILE";
        TextView badge = label(ext, ext.length() >= 4 ? 11 : 13, kind.color, true);
        badge.setBackground(round(kind.color & 0xffffff | 0x19000000, 12));
        badge.setGravity(Gravity.CENTER);
        r.addView(badge, dp(46), dp(46));
        gap(r, 14);
        LinearLayout labels = column();
        TextView title = label(name, 15, INK, true);
        oneLine(title);
        labels.addView(title);
        gap(labels, 4);
        TextView sub = label(detail, 12, SUB, false);
        oneLine(sub);
        labels.addView(sub);
        r.addView(labels, flex());
        gap(r, 6);
        r.addView(icon(R.drawable.ic_right, SUB), dp(19), dp(19));
        return r;
    }
    String bytes(long len) {
        return len < 0 ? "サイズ不明" : android.text.format.Formatter.formatFileSize(this, len);
    }
    void explain(String title, String text) {
        new AlertDialog.Builder(this).setTitle(title).setMessage(text).setPositiveButton("閉じる", null).show();
    }
    void toast(String message) { Toast.makeText(this, message, Toast.LENGTH_SHORT).show(); }
}
