package local.viewerqa;
import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.BitmapDrawable;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.WebView;
import android.widget.*;
import java.io.*;
import java.lang.reflect.Field;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;

public class Run extends Instrumentation {
    public void onCreate(Bundle args){super.onCreate(args);start();}
    private void log(String s){
        Bundle b=new Bundle();b.putString("stream","\nQA "+s.replace('\n',' ')+"\n");
        sendStatus(1,b);
    }
    private static Object field(Object o,String key) throws Exception{
        Field f=o.getClass().getDeclaredField(key);f.setAccessible(true);return f.get(o);
    }
    private <T>T ui(Callable<T> task) throws Exception {
        FutureTask<T> f=new FutureTask<>(task);runOnMainSync(f);return f.get();
    }
    private static void scan(View v,StringBuilder text){
        if(v instanceof TextView)text.append(((TextView)v).getText()).append(' ');
        if(v instanceof ViewGroup){
            ViewGroup g=(ViewGroup)v;
            for(int i=0;i<g.getChildCount();i++)scan(g.getChildAt(i),text);
        }
    }
    private static View find(View v,Class<?> c){
        if(c.isInstance(v))return v;
        if(v instanceof ViewGroup){
            ViewGroup g=(ViewGroup)v;
            for(int i=0;i<g.getChildCount();i++){
                View found=find(g.getChildAt(i),c);if(found!=null)return found;
            }
        }
        return null;
    }
    private static String picture(ImageView view,String ext) {
        Drawable d=view.getDrawable();
        int w=d.getIntrinsicWidth(),h=d.getIntrinsicHeight();
        if(view.getWidth()<1||view.getHeight()<1||w<1||h<1)return null;
        if(Arrays.asList("heic","heif","wbmp","dng").contains(ext)){
            if(w!=400||h!=240)return "FAIL dimensions "+w+"x"+h;
            Bitmap raw=((BitmapDrawable)d).getBitmap();
            Bitmap readable=raw.copy(Bitmap.Config.ARGB_8888,false);
            Bitmap preview=Bitmap.createScaledBitmap(readable,100,60,true);
            if(preview!=readable)readable.recycle();
            int low=255,high=0;
            for(int x=0;x<100;x++)for(int y=0;y<60;y++){
                int red=Color.red(preview.getPixel(x,y));low=Math.min(low,red);high=Math.max(high,red);
            }
            preview.recycle();
            if(high-low<40)return "FAIL blank";
        }
        return "PASS "+w+"x"+h;
    }
    private String playback(Activity a,Object player,boolean video)throws Exception{
        MediaPlayer media=(MediaPlayer)field(player,"media");
        int total=ui(()->media.getDuration());
        if(!video)return "PASS audio loaded "+total;
        ui(()->((View)field(player,"play")).performClick());
        int pos=0;
        for(int i=0;i<28;i++){
            Thread.sleep(100);pos=ui(()->media.getCurrentPosition());if(pos>130)break;
        }
        if(pos<=130)return "FAIL no playback "+pos;
        int w=ui(()->media.getVideoWidth()),h=ui(()->media.getVideoHeight());
        if(w!=400||h!=240)return "FAIL video dimensions "+w+"x"+h;
        TextureView v=(TextureView)field(player,"video");
        boolean frame=false;
        for(int i=0;i<8&&!frame;i++){
            Thread.sleep(75);
            frame=ui(()->{
                Bitmap b=v.getBitmap(64,40);if(b==null)return false;
                int low=255,high=0;
                for(int x=0;x<64;x++)for(int y=0;y<40;y++){
                    int value=Color.red(b.getPixel(x,y));
                    low=Math.min(low,value);high=Math.max(high,value);
                }
                b.recycle();return high-low>40;
            });
        }
        if(!frame)return "FAIL blank video";
        if(total<=0)return "FAIL duration "+total;
        CountDownLatch latch=new CountDownLatch(1);
        ui(()->{
            if(media.isPlaying())((View)field(player,"play")).performClick();
            media.setOnSeekCompleteListener(p->latch.countDown());
            SeekBar seek=(SeekBar)field(player,"seek");
            Bundle args=new Bundle();
            args.putFloat(android.view.accessibility.AccessibilityNodeInfo.ACTION_ARGUMENT_PROGRESS_VALUE,1500f);
            seek.performAccessibilityAction(android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction.ACTION_SET_PROGRESS.getId(),args);
            return true;
        });
        if(!latch.await(3500,TimeUnit.MILLISECONDS))return "FAIL seek timeout";
        Thread.sleep(250);
        int landing=ui(()->media.getCurrentPosition());
        String precise=Math.abs(landing-1500)<=150?"exact":"approximate";
        ui(()->((View)field(player,"play")).performClick());
        Thread.sleep(250);
        int afterResume=ui(()->media.getCurrentPosition());
        CountDownLatch playing=new CountDownLatch(1);
        boolean sent=ui(()->{
            if(!media.isPlaying())return false;
            media.setOnSeekCompleteListener(p->playing.countDown());
            SeekBar seek=(SeekBar)field(player,"seek");
            Bundle args=new Bundle();
            args.putFloat(android.view.accessibility.AccessibilityNodeInfo.ACTION_ARGUMENT_PROGRESS_VALUE,1250f);
            return seek.performAccessibilityAction(android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction.ACTION_SET_PROGRESS.getId(),args);
        });
        boolean notified=sent&&playing.await(3500,TimeUnit.MILLISECONDS);
        int immediate=notified?ui(()->media.getCurrentPosition()):-1;
        Thread.sleep(250);
        int delayed=notified?ui(()->media.getCurrentPosition()):-1;
        return "PASS "+w+"x"+h+" seek "+landing+" "+precise+" duration "+total
                +" resume "+afterResume+" playing "+immediate+" delayed "+delayed;
    }
    private String check(String ext) throws Exception{
        String pkg="io.github.rirannda.milfile";
        String file=ext.startsWith("extra")?ext+".ts":"check."+ext;
        Intent request=new Intent(Intent.ACTION_VIEW,Uri.parse("content://local.viewerqa.samples/"+file));
        request.setClassName(pkg,pkg+".ViewerActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Activity a=startActivitySync(request);
        try{
            long deadline=SystemClock.elapsedRealtime()+45000;
            String last="";
            while(SystemClock.elapsedRealtime()<deadline){
                Thread.sleep(160);
                ViewGroup body=ui(()->(ViewGroup)field(a,"body"));
                String text=ui(()->{StringBuilder b=new StringBuilder();scan(body,b);return b.toString();});
                last=text;
                if(text.contains("表示できませんでした"))return "FAIL "+text.substring(0,Math.min(100,text.length()));
                if(ext.equals("py")&&text.contains("print("))return "PASS code";
                if(ext.equals("csv")&&text.contains("交通費"))return "PASS cells";
                View main=ui(()->body.getChildAt(0));
                if(main instanceof ImageView){
                    String s=ui(()->picture((ImageView)main,ext));
                    if(s!=null)return s;
                }
                Object player=ui(()->field(a,"player"));
                if(player!=null&&ui(()->(boolean)field(player,"ready"))){
                    try{return playback(a,player,field(player,"video")!=null);}
                    catch(ExecutionException e){
                        Thread.sleep(400);
                        String status=ui(()->{StringBuilder b=new StringBuilder();scan(body,b);return b.toString();});
                        return "FAIL "+e.getCause()+" "+status.substring(0,Math.min(status.length(),95));
                    }
                }
                if(main instanceof WebView){
                    CountDownLatch done=new CountDownLatch(1);
                    AtomicReference<String> state=new AtomicReference<>();
                    ui(()->{
                        ((WebView)main).evaluateJavascript("document.body && (document.body.dataset.state || (document.querySelector('#toolbar:not([hidden])')?'ready':''))",s->{state.set(s);done.countDown();});
                        return true;
                    });
                    done.await(1200,TimeUnit.MILLISECONDS);
                    if("\"ready\"".equals(state.get()))return "PASS webview";
                    if("\"error\"".equals(state.get()))return "FAIL webview";
                }
            }
            return "FAIL timeout "+last.substring(0,Math.min(last.length(),70));
        }finally{
            ui(()->{a.finish();return true;});
            waitForIdleSync();
        }
    }
    public void onStart(){
        try{
            String s=new BufferedReader(new InputStreamReader(getContext().getAssets().open("manifest.json"))).readLine();
            Iterator<String> it=new JSONObject(s).keys();
            while(it.hasNext()){
                String ext=it.next();
                log("START "+ext);
                try{log(ext+" "+check(ext));}catch(Throwable t){log(ext+" FAIL "+t);}
            }
            for(String ext:new String[]{"extraAVC","extraMPEG2"}){
                try{log(ext+" "+check(ext));}catch(Throwable t){log(ext+" FAIL "+t);}
            }
            finish(Activity.RESULT_OK,new Bundle());
        }catch(Throwable e){log("FATAL "+e);finish(Activity.RESULT_CANCELED,new Bundle());}
    }
}
