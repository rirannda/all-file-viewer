package io.github.rirannda.milfile;

import android.content.Intent;
import android.net.Uri;
import android.os.Looper;
import android.view.*;
import android.widget.*;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35, qualifiers="ja-rJP-w390dp-h844dp-xhdpi")
public class ActivityTest {
    private static boolean contains(View v, String text) {
        if (v instanceof TextView tv && tv.getText().toString().contains(text)) return true;
        if (v instanceof ViewGroup group) for (int i=0;i<group.getChildCount();i++)
            if (contains(group.getChildAt(i),text)) return true;
        return false;
    }

    @Test public void home() {
        try (ActivityController<MainActivity> controller=Robolectric.buildActivity(MainActivity.class).setup()) {
            MainActivity home=controller.get();
            assertTrue(contains(home.root,"ファイルを選ぶ"));
            for (String name:MainActivity.SAMPLES) assertTrue(contains(home.root,name));
            for (int n=0;n<14;n++) MainActivity.remember(home,Uri.parse("content://docs/"+n),"name","file");
            assertEquals(12,MainActivity.history(home).length());
        }
    }

    private void opens(Intent intent,String expected) throws Exception {
        try (ActivityController<ViewerActivity> controller=Robolectric.buildActivity(ViewerActivity.class,intent).setup()) {
            ViewerActivity a=controller.get();
            for (int i=0; i<200 && a.body.getChildAt(0) instanceof FrameLayout && a.body.getChildCount()==1; i++) {
                Thread.sleep(15);
                Shadows.shadowOf(Looper.getMainLooper()).idle();
            }
            assertTrue("Missing "+expected,contains(a.body,expected));
        }
    }
    @Test public void samples() throws Exception {
        opens(new Intent().putExtra("sample",MainActivity.SAMPLES[0]),"SVG");
        opens(new Intent().putExtra("sample",MainActivity.SAMPLES[1]),"4 列");
        opens(new Intent().putExtra("sample",MainActivity.SAMPLES[2]),"湖畔の散歩");
    }
    @Test public void rejectsFileScheme() throws Exception {
        opens(new Intent(Intent.ACTION_VIEW,Uri.parse("file:///etc/hosts")),"表示できませんでした");
    }

    @Test public void localPreviewIsRestricted() throws Exception {
        try (ActivityController<ViewerActivity> controller=Robolectric.buildActivity(ViewerActivity.class,
                new Intent().putExtra("sample",MainActivity.SAMPLES[3])).setup()) {
            ViewerActivity a=controller.get();
            java.io.File sample=java.io.File.createTempFile("preview", ".typ",a.getCacheDir());
            try {
                java.nio.file.Files.write(sample.toPath(),new byte[]{65});
                try (LocalPreview preview=new LocalPreview(a, Document.local("a.typ",sample))) {
                    String base=LocalPreview.ORIGIN;
                    for (String url:new String[]{"file:///etc/hosts","https://elsewhere.invalid/data",
                            base+"/../data",base+"/%64ata",base+"/fonts/file",base+"@example.org/data"})
                        assertEquals(url,404,preview.response(Uri.parse(url),"GET").getStatusCode());
                    assertEquals(404,preview.response(Uri.parse(base+"/data"),"POST").getStatusCode());
                    for (String path:new String[]{"/data","/print.html","/print.js","/typst.js","/office.js",
                            "/special.html","/special.js","/special.css","/score.js",
                            "/index.html","/reader.js","/viewer.js","/fonts/BIZUDPGothic-Regular.ttf","/compiler.wasm"}) {
                        android.webkit.WebResourceResponse response=preview.response(Uri.parse(base+path),"GET");
                        assertEquals(path,200,response.getStatusCode());
                        assertFalse(response.getResponseHeaders().get("Content-Security-Policy").contains("'unsafe-eval'"));
                        try (java.io.InputStream in=response.getData()) {
                            int first = in.read();
                            if (path.equals("/data")) assertEquals(65,first);
                            else assertTrue(first>=0);
                        }
                    }
                }
            } finally { sample.delete(); }
        }
    }
}
