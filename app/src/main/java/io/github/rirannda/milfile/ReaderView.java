package io.github.rirannda.milfile;

import android.app.AlertDialog;
import android.graphics.Typeface;
import android.text.*;
import android.text.style.BackgroundColorSpan;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import static io.github.rirannda.milfile.Screen.*;

final class ReaderView {
    private static final int MAX_BYTES=Document.MB, HEX_PAGE=4096;
    private final ViewerActivity a;
    private final Document doc;
    private final Format mode;
    private String encoding="自動", actual="";
    private boolean partial;
    private int fontSize=16;
    private String query="";
    private int last=-1;

    ReaderView(ViewerActivity a,Document doc,Format mode) {
        this.a=a;
        this.doc=doc;
        this.mode=mode;
    }
    void read() {
        switch (mode) {
            case FONT: a.load(()->Typeface.createFromFile(doc.file()),this::font); break;
            case OFFICE:
                if (doc.ext().startsWith("xl") || doc.ext().equals("ods")) sheet(0);
                else a.load(()->{
                    try (Office office=new Office(doc)) {return office.text();}
                }, s->text(s,false));
                break;
            case DATABASE: sheet(0); break;
            case TABLE: a.load(()->GridData.csv(raw(),doc.ext().equals("csv")?',':'\t'),grid->table(grid,null,0)); break;
            default:
                a.load(()->{
                    String value=raw();
                    if (mode==Format.MARKDOWN) value=TextData.markdown(value);
                    if (mode==Format.HTML || mode==Format.MARKDOWN) {
                        // Spans only. No WebView, URL fetching or JavaScript.
                        return Html.fromHtml(value,Html.FROM_HTML_MODE_COMPACT);
                    }
                    if (doc.ext().equals("json") && doc.kind==mode) value=TextData.pretty(value);
                    if (mode==Format.TEXT) return Syntax.paint(value,doc.ext());
                    return value;
                },s->text(s,mode==Format.TEXT));
        }
    }
    private String raw() throws IOException {
        byte[] data;
        try (InputStream in=doc.stream(a)) { data=Document.read(in,MAX_BYTES+1); }
        partial=data.length>MAX_BYTES;
        if (partial) data=Arrays.copyOf(data,MAX_BYTES);
        actual=encoding.equals("自動") ? TextData.detect(data) : encoding;
        return TextData.decode(data,actual);
    }
    private void charset(LinearLayout tools) {
        TextView change=a.button(actual.equals("windows-31j") ? "Shift_JIS" : actual,()->
                new AlertDialog.Builder(a).setTitle("文字コード")
                        .setItems(TextData.ENCODINGS,(d,i)->{encoding=TextData.ENCODINGS[i]; read();}).show());
        a.oneLine(change);
        tools.addView(change,a.flex());
    }
    private void text(CharSequence value,boolean mono) {
        if (partial) a.notice("先頭 1 MB を表示しています");
        if (mode==Format.OFFICE) a.notice("本文の簡易表示");
        ScrollView scroll=new ScrollView(a);
        scroll.setBackgroundColor(WHITE);
        TextView v=a.label(value.length()==0 ? "（表示するテキストがありません）" : value,fontSize,INK,false);
        v.setTextIsSelectable(true);
        v.setLineSpacing(a.dp(4),1.08f);
        if (mono) v.setTypeface(Typeface.MONOSPACE);
        a.pad(v,18,20);
        scroll.addView(v,F,W);
        a.body.addView(scroll,a.fill());
        LinearLayout tools=a.tools();
        if (mode!=Format.OFFICE) charset(tools);
        else tools.addView(new Space(a),a.flex());
        a.tool(tools,R.drawable.ic_find,"本文を検索",()->search(v,scroll,value));
        sizes(tools,v);
    }
    private void sizes(LinearLayout tools,TextView v) {
        for (int delta:new int[]{-2,2}) {
            TextView size=a.button(delta<0?"A−":"A＋",()->{
                fontSize=Math.min(48,Math.max(10,fontSize+delta));
                v.setTextSize(fontSize);
            });
            size.setContentDescription(delta<0?"文字を小さく":"文字を大きく");
            tools.addView(size);
            a.gap(tools,4);
        }
    }
    private void search(TextView view,ScrollView scroll,CharSequence source) {
        EditText input=new EditText(a);
        input.setSingleLine();
        input.setText(query);
        input.selectAll();
        input.setHint("検索する文字列");
        new AlertDialog.Builder(a).setTitle("本文を検索").setView(input)
                .setNegativeButton("閉じる",null).setNeutralButton("解除",(d,i)->{
                    view.setText(source);last=-1;query="";
                }).setPositiveButton("次を検索",(d,i)->{
                    String next=input.getText().toString();
                    if (next.isEmpty()) return;
                    if (!next.equals(query)) last=-1;
                    query=next;
                    String text=source.toString();
                    last=text.indexOf(query,last+1);
                    if (last<0) last=text.indexOf(query);
                    if (last<0) {a.toast("見つかりませんでした");view.setText(source);return;}
                    SpannableString marked=new SpannableString(source);
                    marked.setSpan(new BackgroundColorSpan(0xffffdc76),last,last+query.length(),Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                    view.setText(marked);
                    view.post(()->{
                        Layout layout=view.getLayout();
                        if (layout!=null) scroll.scrollTo(0,layout.getLineTop(layout.getLineForOffset(last)));
                    });
                }).show();
    }
    void hex(long offset) {
        a.load(()->{
            try (InputStream in=doc.stream(a)) {
                long skipped=0;
                while (skipped<offset) {
                    long n=in.skip(offset-skipped);
                    if (n<=0) throw new EOFException();
                    skipped+=n;
                }
                byte[] data=Document.read(in,HEX_PAGE+1);
                partial=data.length>HEX_PAGE;
                return TextData.hex(partial ? Arrays.copyOf(data,HEX_PAGE) : data,offset);
            }
        }, dump->{
            ScrollView vertical=new ScrollView(a);
            HorizontalScrollView horizontal=new HorizontalScrollView(a);
            TextView v=a.label(dump.isEmpty()?"空のファイル":dump,12,INK,false);
            v.setTypeface(Typeface.MONOSPACE);
            v.setTextIsSelectable(true);
            a.pad(v,12,16);
            horizontal.addView(v,W,W);
            vertical.addView(horizontal,F,W);
            a.body.addView(vertical,a.fill());
            LinearLayout tools=a.tools();
            a.tool(tools,R.drawable.ic_left,"前の範囲",()->hex(offset-HEX_PAGE)).setEnabled(offset>0);
            TextView range=a.label(String.format(Locale.ROOT,"0x%08X",offset),14,TEAL,true);
            range.setGravity(Gravity.CENTER);
            tools.addView(range,a.flex());
            a.tool(tools,R.drawable.ic_right,"次の範囲",()->hex(offset+HEX_PAGE)).setEnabled(partial);
        });
    }
    private void font(Typeface face) {
        ScrollView scroll=new ScrollView(a);
        EditText sample=new EditText(a);
        sample.setTypeface(face);
        sample.setTextColor(INK);
        sample.setTextSize(fontSize=32);
        sample.setText("明日はきっと晴れる。\nひらがな カタカナ\n\nAa Bb Cc\nThe quick brown fox jumps over the lazy dog.\n\n0123456789\n!? @#$% &*");
        a.pad(sample,18,22);
        sample.setBackground(null);
        scroll.addView(sample,F,W);
        a.notice("タップして見本の文章を変更できます");
        a.body.addView(scroll,a.fill());
        sizes(a.tools(),sample);
    }
    private void sheet(int index) {
        a.load(()->{
            if (mode==Format.DATABASE) {
                List<String> names=GridData.tables(doc.file());
                if (names.isEmpty()) throw new Document.Limit("表示できるテーブルがありません。");
                return new Sheet(names,GridData.table(doc.file(),names.get(index)));
            }
            try (Office office=new Office(doc)) {
                GridData data=office.sheet(index);
                return new Sheet(office.names,data);
            }
        },result->table(result.data(),result.names(),index));
    }
    private record Sheet(List<String> names,GridData data) {}
    private void table(GridData grid,List<String> names,int index) {
        a.notice(grid.rows.size()+" 行   ×   "+grid.cols+" 列"+(partial||grid.clipped ? "　（先頭部分のみ）":"")+"　 ·  セルをタップで全文表示");
        HorizontalScrollView horizontal=new HorizontalScrollView(a);
        ListView rows=new ListView(a);
        int cellWidth=a.dp(Math.max(130,Math.min(250,(a.widthDp()-44)/Math.max(1,grid.cols))));
        rows.setDividerHeight(a.dp(1));
        rows.setAdapter(new BaseAdapter(){
            public int getCount() {return grid.rows.size();}
            public List<String> getItem(int i){return grid.rows.get(i);}
            public long getItemId(int i){return i;}
            public View getView(int i,View reuse,ViewGroup parent){
                LinearLayout line=(LinearLayout)reuse;
                if (line==null) {
                    line=a.row();
                    for (int col=-1;col<grid.cols;col++) {
                        TextView value=a.label("",14,INK,false);
                        a.pad(value,9,13);
                        value.setMaxLines(2);
                        value.setEllipsize(TextUtils.TruncateAt.END);
                        value.setGravity(Gravity.CENTER_VERTICAL);
                        line.addView(value,col<0?a.dp(44):cellWidth,W);
                    }
                }
                line.setBackgroundColor(i==0 ? MINT : i%2==1 ? WHITE : BG);
                List<String> data=getItem(i);
                for (int col=-1;col<grid.cols;col++) {
                    TextView value=(TextView)line.getChildAt(col+1);
                    String s=col<0 ? String.valueOf(i+1) : col<data.size() ? data.get(col) : "";
                    value.setText(s);
                    value.setTextColor(col<0?SUB:i==0?TEAL:INK);
                    value.setTypeface(i==0?Typeface.DEFAULT_BOLD:Typeface.DEFAULT);
                    int x=col+1;
                    if (col>=0) value.setOnClickListener(v->a.explain((i+1)+" 行  "+x+" 列",s));
                }
                return line;
            }
        });
        LinearLayout holder=a.row();
        holder.addView(rows,cellWidth*grid.cols+a.dp(44),F);
        horizontal.addView(holder,W,F);
        a.body.addView(horizontal,a.fill());
        LinearLayout tools=a.tools();
        if (names==null) charset(tools);
        else {
            TextView select=a.button(names.get(index)+"   ▾",()->new AlertDialog.Builder(a)
                    .setTitle(mode==Format.DATABASE?"テーブルを選択":"シートを選択")
                    .setItems(names.toArray(new String[0]),(d,i)->sheet(i)).show());
            a.oneLine(select);
            tools.addView(select,a.flex());
        }
    }
}
