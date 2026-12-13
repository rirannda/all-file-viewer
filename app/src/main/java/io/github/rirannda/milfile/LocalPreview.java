package io.github.rirannda.milfile;

import android.annotation.SuppressLint;
import android.net.Uri;
import android.util.Base64;
import android.webkit.*;
import org.json.JSONTokener;
import java.io.*;
import java.util.*;

/** Serves only packaged renderer code and the selected byte stream. Never navigate to user input. */
final class LocalPreview implements AutoCloseable {
    static final long MAX_BYTES = 32L * Document.MB;
    static final long MEDIA_MAX = 128L * Document.MB;
    static final String ORIGIN = "https://milfile.invalid";
    private final ViewerActivity activity;
    private final Document doc;
    private final boolean print,media;
    private WebView view;
    private File pdf;
    private volatile File stored;
    private OutputStream output;
    private long written;
    private boolean started;

    LocalPreview(ViewerActivity activity, Document doc) {
        this.activity = activity;
        this.doc = doc;
        this.media = doc.kind == Format.VIDEO || doc.kind == Format.IMAGE;
        this.print = doc.kind == Format.PRINT || doc.kind == Format.TYPST;
    }

    void open() {
        int limit = doc.kind == Format.TYPST ? 2 : media ? (doc.kind==Format.VIDEO ? 128 : 96) : 32;
        if (doc.size > limit * Document.MB) {
            activity.fail(new Document.Limit("この形式のプレビューは" + limit + " MiBまでです。"));
            return;
        }
        if (doc.kind == Format.PRINT && doc.ext().matches("(doc|xls|ppt)[xm]|odt") && android.os.Build.VERSION.SDK_INT <= 28) {
            activity.load(() -> Office.storedCopy(doc.file()), file -> { stored=file; launch(); });
        } else launch();
    }

    @SuppressLint("SetJavaScriptEnabled") // Static, packaged code only. No JS bridge or file URL access.
    private void launch() {
        try {
            view = new WebView(activity);
            // Old WebViews may leave an accelerated canvas blank even after successful rendering.
            boolean legacy = !print && android.os.Build.VERSION.SDK_INT <= 28;
            if (legacy) view.setLayerType(android.view.View.LAYER_TYPE_SOFTWARE, null);
            WebSettings settings = view.getSettings();
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setBlockNetworkLoads(true);
            settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            settings.setJavaScriptEnabled(true);
            view.setWebViewClient(new WebViewClient() {
                @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                    return true;
                }
                @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                    return response(req.getUrl(), req.getMethod());
                }
                @Override public void onPageFinished(WebView v, String url) {
                    if ((print || media) && !started && v == view && url.startsWith(ORIGIN + (media?"/media.html":"/print.html"))) {
                        started = true;
                        poll(v);
                    }
                }
                @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                    if (v == view) activity.fail(new Document.Limit("描画を続けられませんでした。小さなファイルでお試しください。"));
                    return true;
                }
            });
            activity.body.addView(view, Screen.F, Screen.F);
            String ext = doc.kind == Format.TYPST ? "typ" : doc.ext();
            if (doc.kind == Format.MIDI && !ext.equals("midi")) ext = "mid";
            if (!ext.matches("[a-z0-9]{1,8}")) ext = "";
            String page = media ? "/media.html" : print ? "/print.html" : doc.kind.special() ? "/special.html" : "/index.html" + (legacy ? "?cpu" : "");
            view.loadUrl(ORIGIN + page + "#" + ext);
            if (print || media) view.postDelayed(timeout, 210000);
        } catch (RuntimeException | LinkageError e) {
            activity.fail(new Document.Limit("Android System WebView を更新してから開き直してください。"));
        }
    }

    private final Runnable timeout = this::onTimeout;
    private void onTimeout() {
        if (view != null) activity.fail(new Document.Limit("変換がタイムアウトしました。Android System WebView の更新をご確認ください。"));
    }

    // Pull bounded chunks to avoid binder transaction limits. Never evaluate document content.
    private void poll(WebView current) {
        if (current != view) return;
        current.evaluateJavascript("window.nextBlock ? window.nextBlock() : null", value -> {
            if (current != view) return;
            try {
                if (value == null || value.equals("null")) {
                    current.postDelayed(() -> poll(current), 180);
                    return;
                }
                if (value.length() > 300000) throw new IOException();
                String block = (String)new JSONTokener(value).nextValue();
                if (block.startsWith("error:")) throw new Document.Limit(block.substring(6, Math.min(block.length(), 300)));
                if ("done".equals(block)) {
                    if (output == null) throw new IOException();
                    output.close();
                    output = null;
                    File complete = pdf;
                    pdf = null;
                    if (media) activity.showConverted(complete,doc.kind==Format.VIDEO);
                    else activity.showPdf(complete);
                    return;
                }
                byte[] bytes = Base64.decode(block, Base64.DEFAULT);
                written += bytes.length;
                if (written > (media ? MEDIA_MAX : MAX_BYTES) || bytes.length == 0) throw new IOException();
                if (output == null) {
                    if (!validHeader(bytes)) throw new IOException();
                    pdf = File.createTempFile("preview-", ".bin", doc.file().getParentFile());
                    output = new BufferedOutputStream(new FileOutputStream(pdf));
                }
                output.write(bytes);
                current.post(() -> poll(current));
            } catch (Exception e) { activity.fail(e); }
        });
    }

    private boolean validHeader(byte[] b) {
        if (b.length<12) return false;
        if (!media) return b[0]=='%' && b[1]=='P' && b[2]=='D' && b[3]=='F' && b[4]=='-';
        if (doc.kind==Format.VIDEO) return b[4]=='f' && b[5]=='t' && b[6]=='y' && b[7]=='p';
        return (b[0]==(byte)137 && b[1]=='P' && b[2]=='N' && b[3]=='G') ||
                (b[0]==(byte)255 && b[1]==(byte)216);
    }

    WebResourceResponse response(Uri uri, String method) {
        String type = null;
        String path = uri.getEncodedPath();
        if ("GET".equals(method) && "https".equals(uri.getScheme()) &&
                "milfile.invalid".equals(uri.getEncodedAuthority()) && path != null) {
            type = media ? switch(path) {
                case "/media.html" -> "text/html";
                case "/media.js", "/transcode.js", "/ffmpeg-core.js", "/avif_dec.js" -> "application/javascript";
                case "/ffmpeg-core.wasm", "/avif_dec.wasm" -> "application/wasm";
                case "/data" -> "application/octet-stream";
                default -> null;
            } : switch (path) {
                case "/special.html", "/index.html", "/print.html" -> "text/html";
                case "/special.css", "/viewer.css" -> "text/css";
                case "/special.js", "/score.js", "/viewer.js", "/reader.js", "/print.js", "/office.js", "/typst.js" -> "application/javascript";
                case "/compiler.wasm" -> "application/wasm";
                case "/data", "/fonts/BIZUDPGothic-Regular.ttf", "/fonts/BIZUDPGothic-Bold.ttf",
                    "/fonts/LibertinusSerif-Regular.otf", "/fonts/LibertinusSerif-Bold.otf",
                    "/fonts/LibertinusSerif-Italic.otf", "/fonts/LibertinusSerif-BoldItalic.otf",
                    "/fonts/NewCMMath-Regular.otf", "/fonts/DejaVuSansMono.ttf" -> "application/octet-stream";
                default -> null;
            };
        }
        if (type != null) {
            try {
                InputStream stream = "/data".equals(path) ? new FileInputStream(stored == null ? doc.file() : stored) :
                        activity.getAssets().open((media ? "media" : "preview") + path);
                Map<String,String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-store");
                headers.put("X-Content-Type-Options", "nosniff");
                String wasm = doc.kind == Format.TYPST ? " 'wasm-unsafe-eval'" : "";
                // WebView before Chromium 97 cannot express a WASM-only exception.
                // Only this isolated page with fixed packaged scripts can use it.
                if (media) {
                    android.content.pm.PackageInfo engine=WebView.getCurrentWebViewPackage();
                    String version=engine==null || engine.versionName==null ? "" : engine.versionName;
                    wasm=version.matches("[0-9]{1,2}\\..*") ? " 'unsafe-eval'" : " 'wasm-unsafe-eval'";
                }
                headers.put("Content-Security-Policy", "default-src 'none'; script-src 'self'" + wasm +
                        "; style-src 'self'" + (doc.kind.special() ? " 'unsafe-inline'" : "") +
                        "; worker-src blob:; child-src blob:; connect-src 'self'; base-uri 'none'; form-action 'none'");
                String encoding = type.startsWith("text/") || type.endsWith("javascript") ? "UTF-8" : null;
                return new WebResourceResponse(type, encoding, 200, "OK", headers, stream);
            } catch (IOException ignored) { }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    void pauseMidi() {
        if (view != null && doc.kind == Format.MIDI)
            view.evaluateJavascript("window.dispatchEvent(new Event('afv-pause'))", null);
    }

    @Override public void close() {
        WebView old = view;
        view = null;
        if (old != null) {
            old.removeCallbacks(timeout);
            activity.body.removeView(old);
            old.destroy();
        }
        if (output != null) try { output.close(); } catch (IOException ignored) { }
        if (pdf != null) pdf.delete();
        if (stored != null) stored.delete();
    }
}
