package io.github.rirannda.milfile;

import android.content.res.AssetFileDescriptor;
import android.graphics.*;
import android.media.*;
import android.view.*;
import android.widget.*;
import java.util.Locale;
import static io.github.rirannda.milfile.Screen.*;

final class Player implements TextureView.SurfaceTextureListener {
    private final ViewerActivity a;
    private final Document doc;
    private final MediaPlayer media=new MediaPlayer();
    private Surface surface;
    private TextureView video;
    private ImageView play;
    private TextView clock;
    private SeekBar seek;
    private boolean ready,closed;
    private int duration;

    Player(ViewerActivity a,Document doc) {this.a=a;this.doc=doc;}
    void start() {
        FrameLayout stage=new FrameLayout(a);
        if (doc.kind==Format.VIDEO) {
            stage.setBackgroundColor(Color.BLACK);
            video=new TextureView(a);
            video.setSurfaceTextureListener(this);
            stage.addView(video,F,F);
        } else {
            LinearLayout album=a.column();
            album.setGravity(Gravity.CENTER);
            ImageView sound=a.icon(R.drawable.ic_sound,TEAL);
            sound.setBackground(a.round(MINT,60));
            a.pad(sound,30,30);
            album.addView(sound,a.dp(120),a.dp(120));
            a.gap(album,18);
            TextView title=a.label(doc.name,19,INK,true);
            title.setGravity(Gravity.CENTER);
            a.oneLine(title);
            a.pad(title,18,0);
            album.addView(title,F,W);
            stage.addView(album,F,F);
        }
        a.body.addView(stage,a.fill());
        LinearLayout tools=a.tools();
        play=a.tool(tools,R.drawable.ic_play,"再生",this::toggle);
        play.setEnabled(false);
        seek=new SeekBar(a);
        seek.setEnabled(false);
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            public void onProgressChanged(SeekBar bar,int pos,boolean user){
                if (user && ready) {media.seekTo(pos,MediaPlayer.SEEK_CLOSEST);updateTime(pos);}
            }
            public void onStartTrackingTouch(SeekBar bar){}
            public void onStopTrackingTouch(SeekBar bar){}
        });
        tools.addView(seek,a.flex());
        clock=a.label("準備中…",12,INK,false);
        a.pad(clock,6,0);
        tools.addView(clock);
        media.setOnPreparedListener(mp->{
            if (closed) return;
            ready=true;
            duration=Math.max(0,mp.getDuration());
            play.setEnabled(true);
            seek.setMax(duration);
            seek.setEnabled(duration>0);
            fit();
            updateTime(0);
        });
        media.setOnCompletionListener(mp->{ if (!closed) {showButton(false);seek.setProgress(duration);updateTime(duration);} });
        media.setOnVideoSizeChangedListener((mp,w,h)->fit());
        media.setOnErrorListener((mp,what,extra)->{if (!closed) a.fail(null);return true;});
        media.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build());
        try (AssetFileDescriptor fd=doc.descriptor(a)) {
            media.setDataSource(fd);
            media.prepareAsync();
        } catch (Exception e) {a.fail(e);}
    }
    private String time(int ms) {return String.format(Locale.ROOT,"%d:%02d",ms/60000,ms/1000%60);}
    private void updateTime(int pos) {clock.setText(a.getString(R.string.position,time(pos),time(duration)));}
    private void showButton(boolean playing) {
        play.setImageResource(playing?R.drawable.ic_pause:R.drawable.ic_play);
        play.setContentDescription(playing?"一時停止":"再生");
        play.setTooltipText(play.getContentDescription());
        a.body.setKeepScreenOn(playing);
    }
    private void toggle() {
        if (!ready) return;
        if (media.isPlaying()) pause();
        else {
            if (seek.getProgress()==duration && duration>0) media.seekTo(0);
            media.start();
            showButton(true);
            seek.removeCallbacks(tick);
            seek.post(tick);
        }
    }
    private final Runnable tick=new Runnable() {
        @Override public void run() {
            if (!ready || !media.isPlaying()) return;
            int pos=media.getCurrentPosition();
            seek.setProgress(pos);
            updateTime(pos);
            seek.postDelayed(this,300);
        }
    };
    void pause() {
        if (ready && media.isPlaying()) {media.pause();showButton(false);}
    }
    void close() {
        closed=true;
        ready=false;
        a.body.setKeepScreenOn(false);
        if (seek!=null) seek.removeCallbacks(tick);
        media.release();
        if (surface!=null) {surface.release();surface=null;}
    }
    private void fit() {
        if (video==null || !ready || video.getHeight()==0 || video.getWidth()==0 || media.getVideoHeight()==0) return;
        float ratio=(float)media.getVideoWidth()/media.getVideoHeight()*video.getHeight()/video.getWidth();
        Matrix matrix=new Matrix();
        matrix.setScale(Math.min(1,ratio),Math.min(1,1/ratio),video.getWidth()/2f,video.getHeight()/2f);
        video.setTransform(matrix);
    }
    public void onSurfaceTextureAvailable(SurfaceTexture texture,int w,int h) {
        if (closed) return;
        surface=new Surface(texture);
        media.setSurface(surface);
        fit();
    }
    public void onSurfaceTextureSizeChanged(SurfaceTexture texture,int w,int h) {fit();}
    public boolean onSurfaceTextureDestroyed(SurfaceTexture texture) {
        if (!closed) media.setSurface(null);
        if (surface!=null) {surface.release();surface=null;}
        return true;
    }
    public void onSurfaceTextureUpdated(SurfaceTexture texture) {}
}
