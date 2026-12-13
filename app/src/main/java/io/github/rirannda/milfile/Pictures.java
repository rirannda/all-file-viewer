package io.github.rirannda.milfile;

import android.app.AlertDialog;
import android.graphics.*;
import android.graphics.drawable.*;
import android.graphics.pdf.PdfRenderer;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import com.caverock.androidsvg.SVG;
import java.io.*;
import java.util.zip.GZIPInputStream;
import static io.github.rirannda.milfile.Screen.*;

final class Pictures {
    private final ViewerActivity a;
    private final Document doc;
    private int pages=1;
    private String dimensions="";
    private static final int EDGE=3000;

    Pictures(ViewerActivity a,Document doc) {
        this.a=a;
        this.doc=doc;
    }
    void page(int number) {
        a.load(()->switch (doc.kind) {
            case PDF -> pdf(number);
            case SVG -> svg();
            default -> {
                try { yield bitmap(); }
                catch (IOException | IllegalArgumentException e) {
                    if (!doc.ext().matches("avif|dng")) throw e;
                    yield null;
                }
            }
        },image->{
            if (image==null) { a.convertMedia();return; }
            Zoom view=new Zoom(a);
            view.setImageDrawable(image);
            view.setBackgroundColor(0xffe8edf0);
            view.setContentDescription(doc.name);
            a.body.addView(view,a.fill());
            if (image instanceof Animatable animation) animation.start();
            LinearLayout tools=a.tools();
            if (doc.kind==Format.PDF) {
                ImageView prev=a.tool(tools,R.drawable.ic_left,"前のページ",()->page(number-1));
                prev.setEnabled(number>0);
                prev.setAlpha(number>0?1f:0.3f);
                tools.addView(a.button((number+1)+" / "+pages,()->jump(number)),a.flex());
                ImageView next=a.tool(tools,R.drawable.ic_right,"次のページ",()->page(number+1));
                next.setEnabled(number+1<pages);
                next.setAlpha(number+1<pages?1f:0.3f);
            } else {
                TextView size=a.label(dimensions,13,SUB,false);
                a.pad(size,10,0);
                a.oneLine(size);
                tools.addView(size,a.flex());
            }
            a.tool(tools,R.drawable.ic_rotate,"右に回転",view::rotate);
            tools.addView(a.button("全体",view::reset));
        });
    }
    private void jump(int page) {
        EditText input=new EditText(a);
        input.setInputType(InputType.TYPE_CLASS_NUMBER);
        input.setText(String.valueOf(page+1));
        input.selectAll();
        new AlertDialog.Builder(a).setTitle("ページへ移動（1〜"+pages+"）").setView(input)
                .setNegativeButton("キャンセル",null).setPositiveButton("移動",(d,n)->{
                    try {
                        int target=Integer.parseInt(input.getText().toString());
                        if (target>=1 && target<=pages) {page(target-1);return;}
                    } catch (NumberFormatException ignored) {}
                    a.toast("ページ番号を確認してください");
                }).show();
    }
    private Drawable pdf(int n) throws IOException {
        try (ParcelFileDescriptor fd=ParcelFileDescriptor.open(doc.file(),ParcelFileDescriptor.MODE_READ_ONLY);
             PdfRenderer renderer=new PdfRenderer(fd);
             PdfRenderer.Page page=renderer.openPage(n)) {
            pages=renderer.getPageCount();
            float zoom=Math.min(4f,(float)EDGE/Math.max(page.getWidth(),page.getHeight()));
            Bitmap bmp=Bitmap.createBitmap(Math.max(1,Math.round(page.getWidth()*zoom)),
                    Math.max(1,Math.round(page.getHeight()*zoom)),Bitmap.Config.ARGB_8888);
            bmp.eraseColor(Color.WHITE);
            page.render(bmp,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            return new BitmapDrawable(a.getResources(),bmp);
        }
    }
    private Drawable svg() throws Exception {
        SVG.setInternalEntitiesEnabled(false);
        try (InputStream input=doc.stream(a);
             InputStream raw=doc.ext().equals("svgz") ? new GZIPInputStream(input) : input) {
            byte[] data=Document.read(raw,4*Document.MB+1);
            if (data.length>4*Document.MB) throw new Document.Limit("SVG は 4 MB まで表示できます。");
            SVG svg=SVG.getFromInputStream(new ByteArrayInputStream(data));
            float ratio=svg.getDocumentAspectRatio();
            if (!(ratio>0)) ratio=1;
            int w=ratio>=1?2048:Math.max(1,Math.round(2048*ratio));
            int h=ratio<=1?2048:Math.max(1,Math.round(2048/ratio));
            if (svg.getDocumentViewBox()==null && svg.getDocumentWidth()>0 && svg.getDocumentHeight()>0)
                svg.setDocumentViewBox(0,0,svg.getDocumentWidth(),svg.getDocumentHeight());
            svg.setDocumentWidth("100%");
            svg.setDocumentHeight("100%");
            Bitmap bmp=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            svg.renderToCanvas(new Canvas(bmp));
            dimensions="SVG";
            return new BitmapDrawable(a.getResources(),bmp);
        }
    }
    private Drawable bitmap() throws IOException {
        if (Build.VERSION.SDK_INT>=28) {
            return ImageDecoder.decodeDrawable(ImageDecoder.createSource(doc.file()),(decoder,info,source)->{
                int w=info.getSize().getWidth(), h=info.getSize().getHeight();
                dimensions=w+" × "+h;
                if (Math.max(w,h)>EDGE) {
                    float scale=(float)EDGE/Math.max(w,h);
                    decoder.setTargetSize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
                }
            });
        }
        BitmapFactory.Options opts=new BitmapFactory.Options();
        opts.inJustDecodeBounds=true;
        BitmapFactory.decodeFile(doc.file().getPath(),opts);
        dimensions=opts.outWidth+" × "+opts.outHeight;
        opts.inJustDecodeBounds=false;
        opts.inSampleSize=1;
        while (Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>EDGE) opts.inSampleSize*=2;
        Bitmap image=BitmapFactory.decodeFile(doc.file().getPath(),opts);
        if (image==null) throw new IOException();
        return new BitmapDrawable(a.getResources(),image);
    }

    private static final class Zoom extends ImageView {
        private final Matrix matrix=new Matrix();
        private final ScaleGestureDetector pinch;
        private final GestureDetector gestures;
        private float zoom=1;
        private int turns;

        Zoom(ViewerActivity a) {
            super(a);
            setScaleType(ScaleType.MATRIX);
            pinch=new ScaleGestureDetector(a,new ScaleGestureDetector.SimpleOnScaleGestureListener(){
                @Override public boolean onScale(ScaleGestureDetector d) {
                    scale(d.getScaleFactor(),d.getFocusX(),d.getFocusY());return true;
                }
            });
            gestures=new GestureDetector(a,new GestureDetector.SimpleOnGestureListener(){
                @Override public boolean onDown(MotionEvent e){return true;}
                @Override public boolean onScroll(MotionEvent e,MotionEvent other,float dx,float dy) {
                    if (!pinch.isInProgress()) {matrix.postTranslate(-dx,-dy);constrain();}
                    return true;
                }
                @Override public boolean onDoubleTap(MotionEvent e){
                    if (zoom>1.1f) reset(); else scale(2.5f,e.getX(),e.getY());
                    return true;
                }
            });
        }
        @Override protected void onSizeChanged(int w,int h,int oldW,int oldH) {super.onSizeChanged(w,h,oldW,oldH);reset();}
        void rotate() {turns=(turns+1)%4;reset();}
        void reset() {
            Drawable d=getDrawable();
            if (d==null || getWidth()==0 || getHeight()==0) return;
            int w=d.getIntrinsicWidth(),h=d.getIntrinsicHeight();
            float fit=Math.min((float)getWidth()/(turns%2==0?w:h),(float)getHeight()/(turns%2==0?h:w));
            matrix.setTranslate(-w/2f,-h/2f);
            matrix.postRotate(90*turns);
            matrix.postScale(fit,fit);
            matrix.postTranslate(getWidth()/2f,getHeight()/2f);
            zoom=1;
            setImageMatrix(matrix);
        }
        private void scale(float factor,float x,float y) {
            float next=Math.min(10,Math.max(1,zoom*factor));
            matrix.postScale(next/zoom,next/zoom,x,y);
            zoom=next;
            constrain();
        }
        private float shift(float start,float end,int limit) {
            if (end-start<=limit) return (limit-end-start)/2f;
            return start>0 ? -start : Math.max(0,limit-end);
        }
        private void constrain() {
            RectF bounds=new RectF(0,0,getDrawable().getIntrinsicWidth(),getDrawable().getIntrinsicHeight());
            matrix.mapRect(bounds);
            matrix.postTranslate(shift(bounds.left,bounds.right,getWidth()),shift(bounds.top,bounds.bottom,getHeight()));
            setImageMatrix(matrix);
        }
        @Override public boolean onTouchEvent(MotionEvent e) {
            pinch.onTouchEvent(e);
            gestures.onTouchEvent(e);
            if (e.getActionMasked()==MotionEvent.ACTION_UP) performClick();
            return true;
        }
        @Override public boolean performClick() {super.performClick();return true;}
        @Override protected void onDetachedFromWindow(){
            if (getDrawable() instanceof Animatable animation) animation.stop();
            super.onDetachedFromWindow();
        }
    }
}
