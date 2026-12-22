package com.shuaxinzhixing.baobao;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;

/** 外壳：界面都在安装包里，打开就能用；这里管录音权限、更新和返回键。 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
    static final int ASK_MIC = 1, PICK = 2;
    private WebView web;
    private boolean ready;
    private PermissionRequest micAsk;
    private ValueCallback<Uri[]> picking;
    private String pending;
    private volatile boolean updating;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        web.setBackgroundColor(0xFFFBF9F5);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);   // 长按图标进来要能直接录音
        s.setTextZoom(100);
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chrome());
        web.addJavascriptInterface(new Bridge(), "BBA");  // 只会加载安装包里的页面，外面的网址一律打不开
        if (b == null) take(getIntent());
        web.loadUrl(HOME);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        take(i);
        tell();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (ready) web.evaluateJavascript("window.bbReady&&bbApp.resumed()", null);
    }

    private void take(Intent i) {
        if (i == null || i.getAction() == null) return;
        if ("com.shuaxinzhixing.baobao.SAY".equals(i.getAction())) {
            pending = "rec()";
        }
    }

    /** 页面准备好之后，把要做的事（直接说）交给它。 */
    private void tell() {
        if (!ready || pending == null) return;
        String p = pending;
        pending = null;
        web.evaluateJavascript("(function go(n){if(window.bbReady)bbApp." + p + ";else if(n<100)setTimeout(function(){go(n+1)},100)})(0)", null);
    }

    /** 页面能调用的几件事。 */
    private class Bridge {
        @JavascriptInterface
        public void update(String url, String hash) {
            MainActivity.this.update(url, hash);
        }
    }

    private class Pages extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !HOST.equals(r.getUrl().getHost());
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String p = u.getPath() == null ? "" : u.getPath();
            try {
                if (p.contains("..")) return none();
                return ok(mime(p), getAssets().open("web" + (p.equals("/") ? "/index.html" : p)));
            } catch (IOException | RuntimeException e) {
                return none();
            }
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            ready = true;
            tell();
        }
    }

    private static WebResourceResponse ok(String mime, InputStream in) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        h.put("Content-Security-Policy", "default-src 'self'; connect-src 'self' https:; img-src 'self' https: blob: data:; style-src 'self' 'unsafe-inline'; base-uri 'none'");
        return new WebResourceResponse(mime, mime.startsWith("text/") || mime.endsWith("javascript") || mime.endsWith("json") ? "utf-8" : null, 200, "OK", h, in);
    }

    private static WebResourceResponse none() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mime(String p) {
        return p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".svg") ? "image/svg+xml" : p.endsWith(".json") ? "application/json" : p.endsWith(".html") || p.equals("/") ? "text/html" : "application/octet-stream";
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest q) {
            boolean mic = false;
            for (String x : q.getResources()) mic |= PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x);
            if (!mic || !HOST.equals(q.getOrigin().getHost())) {
                q.deny();
            } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                q.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            } else {
                if (micAsk != null) micAsk.deny();
                micAsk = q;
                requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, ASK_MIC);
            }
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (picking != null) picking.onReceiveValue(null);
            picking = null;
            picking = cb;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
            boolean img = params.getAcceptTypes().length > 0 && params.getAcceptTypes()[0].startsWith("image");
            i.setType(img ? "image/*" : "*/*");
            try {
                startActivityForResult(i, PICK);
            } catch (RuntimeException e) {
                picking = null;
                return false;
            }
            return true;
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] got) {
        if (code != ASK_MIC || micAsk == null) return;
        if (got.length > 0 && got[0] == PackageManager.PERMISSION_GRANTED) micAsk.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else micAsk.deny();
        micAsk = null;
    }

    /** 下载新安装包，核对校验值后交给系统安装。签名不一致的包，系统会拒绝覆盖。 */
    private void update(String from, String hash) {
        if (updating || from == null || hash == null || !from.startsWith("https://")) return;
        updating = true;
        new Thread(() -> {
            boolean ok = false;
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(from).openConnection();
                c.setConnectTimeout(15000);
                c.setReadTimeout(30000);
                c.setUseCaches(false);
                MessageDigest sha = MessageDigest.getInstance("SHA-256");
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(FileShare.apk(this))) {
                    byte[] buf = new byte[16384];
                    for (int n; (n = in.read(buf)) > 0; ) {
                        sha.update(buf, 0, n);
                        out.write(buf, 0, n);
                    }
                } finally {
                    c.disconnect();
                }
                ok = String.format("%064x", new BigInteger(1, sha.digest())).equals(hash);
            } catch (Exception e) {
                // 下面统一提示
            }
            updating = false;
            boolean good = ok;
            runOnUiThread(() -> install(good));
        }).start();
    }

    private void install(boolean good) {
        try {
            if (good) {
                startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(FileShare.APK, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                return;
            }
        } catch (RuntimeException e) {
            // 落到下面的提示
        }
        Toast.makeText(this, "新版没装成，稍后再试", Toast.LENGTH_LONG).show();
    }

    @Override
    protected void onActivityResult(int code, int result, Intent d) {
        if (code != PICK || picking == null) return;
        Uri u = result == RESULT_OK && d != null ? d.getData() : null;
        picking.onReceiveValue(u == null ? null : new Uri[] {u});
        picking = null;
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.bbApp?bbApp.back():false", r -> {
            if (!"true".equals(r)) moveTaskToBack(true);     // 退到后台，下次点开还在原来的地方
        });
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
