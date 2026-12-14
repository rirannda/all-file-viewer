package io.github.rirannda.milfile;

import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Consumer;

public class ViewerActivity extends Screen {
    final ArrayDeque<Document> parents = new ArrayDeque<>();
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private int generation;
    private Future<?> pending;
    private TextView title, detail;
    private ImageView options;
    private File scratch;
    private Document doc;
    private Format mode;
    private Player player;
    private LocalPreview preview;
    private File pages;
    LinearLayout body;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout bar = row();
        bar.setBackgroundColor(WHITE);
        pad(bar, 4, 7);
        tool(bar, R.drawable.ic_back, "戻る", this::back);
        LinearLayout headings = column();
        title = label("読み込み中…", 16, INK, true);
        oneLine(title);
        headings.addView(title);
        detail = label("", 12, SUB, false);
        oneLine(detail);
        gap(headings, 2);
        headings.addView(detail);
        bar.addView(headings, flex());
        tool(bar, R.drawable.ic_info, "ファイル情報", this::info);
        options = tool(bar, R.drawable.ic_more, "表示方法", this::menu);
        root.addView(bar);
        rule(root);
        body=column();
        root.addView(body, fill());
        if (android.os.Build.VERSION.SDK_INT>=33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::back);
        }
        scratch = new File(getCacheDir(),"open-"+UUID.randomUUID());
        Intent request=getIntent();
        Uri uri = Intent.ACTION_SEND.equals(request.getAction()) ? request.getParcelableExtra(Intent.EXTRA_STREAM) : request.getData();
        String sample = request.getStringExtra("sample");
        boolean remember = request.getAction()==null && request.getBooleanExtra("remember",false);
        load(() -> {
            cleanOld();
            if (!scratch.mkdir()) throw new IOException();
            if (sample!=null && Arrays.asList(MainActivity.SAMPLES).contains(sample)) {
                String path = switch (Format.ext(sample)) {
                    case "dxf" -> "cabin.dxf";
                    case "glb" -> "cabin.glb";
                    case "docx" -> "house.docx";
                    case "typ" -> "house.typ";
                    case "svg" -> "lake.svg";
                    case "csv" -> "budget.csv";
                    default -> "journal.md";
                };
                try (InputStream in=getAssets().open(path)) {
                    return Document.local(sample,Document.copy(scratch,in,Document.MB));
                }
            }
            Document opened = Document.fromUri(this,uri);
            opened.prepare(this,scratch);
            return opened;
        }, opened -> {
            if (remember && opened.uri!=null)
                MainActivity.remember(this,opened.uri,opened.name,opened.kind.label+"  ·  "+bytes(opened.size));
            display(opened,opened.kind);
        });
    }

    private void cleanOld() {
        File[] sessions=getCacheDir().listFiles((dir,name)->name.startsWith("open-"));
        if (sessions!=null) for (File session:sessions)
            if (session.lastModified() < System.currentTimeMillis()-86400000L) clean(session);
    }
    private static void clean(File session) {
        File[] files=session.listFiles();
        if (files!=null) for (File f:files) f.delete();
        session.delete();
    }
    private void closePreview() {
        if (player!=null) { player.close(); player=null; }
        if (preview!=null) { preview.close(); preview=null; }
        if (pages!=null) { pages.delete(); pages=null; }
    }
    void convertMedia() {
        preview=new LocalPreview(this,doc);
        preview.open();
    }
    void showConverted(File file,boolean video) {
        closePreview();
        pages=file;
        load(()->Document.local(video?"preview.mp4":"preview.png",file), converted->{
            if (video) {
                player=new Player(this,converted);
                player.start();
            } else new Pictures(this,converted).page(0);
        });
    }
    void showPdf(File file) {
        closePreview();
        pages=file;
        load(()->Document.local("preview.pdf", file), pdf->new Pictures(this,pdf).page(0));
    }
    private boolean hasSimpleView() {
        return doc!=null && doc.kind==Format.PRINT && doc.ext().matches("(doc|xls|ppt)[xm]|odt");
    }
    @Override protected void onPause() {
        if (player!=null) player.pause();
        if (preview!=null) preview.pauseMidi();
        super.onPause();
    }
    @Override protected void onDestroy() {
        closePreview();
        generation++;
        if (pending!=null) pending.cancel(true);
        worker.execute(()->clean(scratch));
        worker.shutdown();
        super.onDestroy();
    }
    @Override public void onBackPressed() { back(); }
    private void back() {
        if (doc!=null && mode!=doc.kind) display(doc,doc.kind);
        else if (!parents.isEmpty()) {
            doc.discard();
            Document parent=parents.pop();
            display(parent,parent.kind);
        } else finish();
    }

    private void info() {
        if (doc==null) return;
        explain("ファイル情報",doc.name+"\n\n種類　"+doc.kind.label+"\nサイズ　"+bytes(doc.size)+
                (doc.mime.isEmpty() ? "" : "\nMIME　"+doc.mime)+
                (parents.isEmpty() ? "" : "\n格納先　"+parents.peek().name));
    }
    private void menu() {
        if (doc==null) return;
        PopupMenu popup = new PopupMenu(this,options);
        popup.getMenu().add("標準表示").setOnMenuItemClickListener(x->{display(doc,doc.kind);return true;});
        if (hasSimpleView()) popup.getMenu().add("本文・セルの簡易表示")
                .setOnMenuItemClickListener(x->{display(doc,Format.OFFICE);return true;});
        popup.getMenu().add(doc.kind==Format.TYPST ? "Typst ソースを表示" : "テキストで表示").setOnMenuItemClickListener(x->{display(doc,Format.TEXT);return true;});
        popup.getMenu().add("16進数で表示").setOnMenuItemClickListener(x->{display(doc,Format.HEX);return true;});
        if (doc.kind==Format.OFFICE || hasSimpleView() || doc.ext().matches("xmind|npz|kmz|mxl")) popup.getMenu().add("内部ファイルを表示")
                .setOnMenuItemClickListener(x->{display(doc,Format.ARCHIVE);return true;});
        popup.show();
    }

    <T> void load(Callable<T> operation, Consumer<T> show) {
        int id=++generation;
        if (pending!=null) pending.cancel(true);
        body.removeAllViews();
        FrameLayout wait=new FrameLayout(this);
        wait.addView(new ProgressBar(this),new FrameLayout.LayoutParams(dp(40),dp(40),Gravity.CENTER));
        body.addView(wait,F,F);
        pending=worker.submit(()->{
            try {
                T result=operation.call();
                runOnUiThread(()->{
                    if (generation!=id || isFinishing()) return;
                    body.removeAllViews();
                    try { show.accept(result); }
                    catch (RuntimeException | OutOfMemoryError | StackOverflowError e) { fail(e); }
                });
            } catch (Exception | OutOfMemoryError | StackOverflowError | LinkageError error) {
                runOnUiThread(()->{ if (id==generation && !isFinishing()) fail(error); });
            }
        });
    }
    void fail(Throwable error) {
        closePreview();
        body.removeAllViews();
        LinearLayout box=column();
        pad(box,24,20);
        box.setGravity(Gravity.CENTER);
        box.addView(icon(R.drawable.ic_doc, SUB), dp(42), dp(42));
        gap(box,16);
        box.addView(label("表示できませんでした",18,INK,true));
        gap(box,10);
        String message=error instanceof Document.Limit ? error.getMessage() :
                doc==null ? "ファイルを選び直してください。アクセス権が切れているか、移動された可能性があります。" :
                "暗号化されたファイルや、端末で対応していない形式は開けません。";
        TextView note=label(message,14,SUB,false);
        note.setGravity(Gravity.CENTER);
        box.addView(note);
        gap(box,22);
        if (mode==Format.PRINT && hasSimpleView()) {
            box.addView(button("本文・セルの簡易表示",()->display(doc,Format.OFFICE)));
            gap(box,10);
        } else if (mode==Format.TYPST) {
            box.addView(button("Typst ソースを表示",()->display(doc,Format.TEXT)));
            gap(box,10);
        }
        if (doc!=null && mode!=Format.HEX) box.addView(button("16進数で確認",()->display(doc, Format.HEX)));
        gap(box,10);
        box.addView(button("戻る",this::back));
        body.addView(box,F,F);
    }
    LinearLayout tools() {
        rule(body);
        LinearLayout bar=row();
        bar.setBackgroundColor(WHITE);
        pad(bar,6,4);
        bar.setGravity(Gravity.CENTER);
        body.addView(bar,F,W);
        return bar;
    }
    void notice(String text) {
        TextView v=label(text,12,SUB,false);
        pad(v,14,7);
        body.addView(v,F,W);
    }
    private void display(Document opened, Format as) {
        generation++;
        if (pending!=null) pending.cancel(true);
        closePreview();
        doc=opened;
        mode=as;
        title.setText(doc.name);
        detail.setText(getString(R.string.detail,as.label,bytes(doc.size)));
        body.removeAllViews();
        switch (as) {
            case ADOBE: case MIDI: case MAP: case SCORE: case BOARD: case OUTLINE: case FAMILY: case CALENDAR: case CONTACT: case FINANCE: case ARRAY: case TRACE:
            case DRAWING: case MODEL: case PRINT: case TYPST:
                preview=new LocalPreview(this, doc);
                preview.open();
                break;
            case IMAGE: case SVG: case PDF: new Pictures(this,doc).page(0); break;
            case AUDIO: case VIDEO:
                if (as==Format.VIDEO && doc.ext().matches("ts|mpg|mpeg") && doc.size>=0 && doc.size<=LocalPreview.MEDIA_MAX) {
                    convertMedia();
                    break;
                }
                player=new Player(this,doc);
                player.start();
                break;
            case ARCHIVE: archive(opened); break;
            case HEX: new ReaderView(this,doc,as).hex(0); break;
            default: new ReaderView(this,doc,as).read();
        }
    }
    private void archive(Document opened) {
        load(()->Archives.list(opened), items->{
            if (items.isEmpty()) { notice("表示できる項目がありません");return; }
            TextView count=label(items.size()+" 件"+(items.size()>=Archives.MAX ? "（上限）":""),13,SUB,true);
            LinearLayout search=row();
            pad(search,12,6);
            search.addView(icon(R.drawable.ic_find,SUB),dp(21),dp(21));
            EditText field=new EditText(this);
            field.setHint("ファイル名を検索");
            field.setTextSize(15);
            field.setSingleLine();
            search.addView(field,flex());
            search.addView(count);
            body.addView(search);
            List<Archives.Entry> shown=new ArrayList<>(items);
            ListView list=new ListView(this);
            list.setDividerHeight(dp(4));
            pad(list,10,4);
            BaseAdapter adapter=new BaseAdapter(){
                public int getCount(){ return shown.size(); }
                public Archives.Entry getItem(int i){return shown.get(i);}
                public long getItemId(int i){return getItem(i).index();}
                public View getView(int i,View reuse,ViewGroup parent) {
                    Archives.Entry entry=getItem(i);
                    return item(entry.name(),bytes(entry.size()),Format.guess(entry.name(),""),()->{
                        if (parents.size()>=5) {toast("続けて開けるのは5階層までです");return;}
                        load(()->Archives.open(opened,entry,scratch),child->{
                            parents.push(opened);
                            display(child,child.kind);
                        });
                    });
                }
            };
            list.setAdapter(adapter);
            field.addTextChangedListener(new TextWatcher() {
                public void beforeTextChanged(CharSequence s,int start,int n,int after) {}
                public void onTextChanged(CharSequence s,int start,int before,int n) {}
                public void afterTextChanged(Editable s) {
                    shown.clear();
                    String match=s.toString().toLowerCase(Locale.ROOT);
                    for (Archives.Entry e:items) if (e.name().toLowerCase(Locale.ROOT).contains(match)) shown.add(e);
                    count.setText(getString(R.string.count,shown.size()));
                    adapter.notifyDataSetChanged();
                }
            });
            body.addView(list,fill());
        });
    }
}
