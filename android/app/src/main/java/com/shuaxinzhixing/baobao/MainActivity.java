package com.shuaxinzhixing.baobao;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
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
import java.io.FileInputStream;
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

/** 外壳：界面都在安装包里，打开就能用；这里管录音、拍照、通知、打印、更新和返回键。 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
    static final int ASK_MIC = 1, PICK = 2, SHOOT = 3, ASK_NOTE = 4;
    private WebView web;
    private boolean ready;
    private PermissionRequest micAsk;
    private ValueCallback<Uri[]> picking;
    private String pending;
    private volatile boolean updating;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web = new WebView(this);
        web.setBackgroundColor(0xFFF7F4EF);
        setContentView(web);
        setup(web, this);
        web.setWebViewClient(new Pages(this) {
            @Override
            public void onPageFinished(WebView v, String url) {
                ready = true;
                tell();
            }
        });
        web.setWebChromeClient(new Chrome());
        web.addJavascriptInterface(new Bridge(), "BBA");  // 只会加载安装包里的页面，外面的网址一律打不开
        if (b == null) take(getIntent());
        web.loadUrl(HOME);
    }

    /** 界面和后台那个看不见的网页，用同一套设置。 */
    @SuppressLint("SetJavaScriptEnabled")
    static void setup(WebView web, Context c) {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);   // 长按图标进来要能直接录音
        s.setTextZoom(100);
        if (BuildConfig.DEBUG) s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);     // 只有测试包连本机的明文服务器
        web.setWebViewClient(new Pages(c));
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
        if (ready) web.evaluateJavascript("window.bbReady&&(bbApp.resumed(),bbApp.redraw())", null);
    }

    private void take(Intent i) {
        if (i == null || i.getAction() == null) return;
        if ("com.shuaxinzhixing.baobao.SAY".equals(i.getAction())) {
            pending = "rec()";
        } else if ("com.shuaxinzhixing.baobao.BELLS".equals(i.getAction())) {
            pending = "bells()";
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

        @JavascriptInterface
        public void camera() {
            runOnUiThread(MainActivity.this::camera);
        }

        @JavascriptInterface
        public void print(String name) {
            runOnUiThread(() -> getSystemService(PrintManager.class).print(name, web.createPrintDocumentAdapter(name), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build()));
        }

        /** 登录了是 on，退出是空的：要不要定时醒来看提醒。 */
        @JavascriptInterface
        public void watch(String s) {
            Watch.save(MainActivity.this, s);
            if (s.equals("on")) runOnUiThread(() -> askNote(false));
        }

        /** 界面在后台时新到的提醒，直接弹。 */
        @JavascriptInterface
        public void ring(String json) {
            Watch.ring(MainActivity.this, json);
        }

        /** 在软件里看过了，通知栏里的就收掉。 */
        @JavascriptInterface
        public void clear() {
            getSystemService(NotificationManager.class).cancelAll();
        }

        /** 录日记时屏幕不要自己灭。 */
        @JavascriptInterface
        public void awake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        /** 日记的录音和文字，存进手机的“下载”。 */
        @JavascriptInterface
        public boolean saveFile(String b64, String name, String mime) {
            return Build.VERSION.SDK_INT >= 29 && put(MediaStore.Downloads.EXTERNAL_CONTENT_URI, b64, name, mime, "Download/宝宝记") != null;
        }

        /** 照片存进系统相册。安卓 10 以下要另外要权限，不做，提示去电脑上存。 */
        @JavascriptInterface
        public boolean savePic(String b64, String name) {
            return Build.VERSION.SDK_INT >= 29 && put(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, b64, name, "image/jpeg", "Pictures/宝宝记") != null;
        }

        /** 菜谱图片：先存进相册，再打开系统的“发送给”，选微信就能发给阿姨。 */
        @JavascriptInterface
        public boolean sharePic(String b64, String name) {
            Uri u = Build.VERSION.SDK_INT < 29 ? null : put(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, b64, name, "image/jpeg", "Pictures/宝宝记");
            if (u == null) return false;
            Intent i = new Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(android.content.ClipData.newRawUri("", u));
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "发给")));
            return true;
        }

        private Uri put(Uri where, String b64, String name, String mime, String folder) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, folder);
            Uri u = null;
            try {
                u = getContentResolver().insert(where, v);
                try (OutputStream out = getContentResolver().openOutputStream(u)) {
                    out.write(Base64.decode(b64, Base64.DEFAULT));
                }
                return u;
            } catch (IOException | RuntimeException e) {
                if (u != null) getContentResolver().delete(u, null, null);
                return null;
            }
        }

        @JavascriptInterface
        public String state() {
            return "{\"notify\":" + getSystemService(NotificationManager.class).areNotificationsEnabled() + "}";
        }

        @JavascriptInterface
        public void ask(String what) {
            runOnUiThread(() -> {
                if ("notify".equals(what)) askNote(true);
                else settings(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            });
        }
    }

    /** 登录后问一次要不要通知；在“我的”里点，就再问，问不了就打开系统设置。 */
    private void askNote(boolean tapped) {
        boolean on = getSystemService(NotificationManager.class).areNotificationsEnabled(), asked = getPreferences(MODE_PRIVATE).getBoolean("asked", false);
        if (on && !tapped || !tapped && asked) return;
        getPreferences(MODE_PRIVATE).edit().putBoolean("asked", true).apply();
        if (!on && Build.VERSION.SDK_INT >= 33 && (!asked || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTE);
        else if (tapped) settings(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
    }

    private void settings(String page) {
        try {
            startActivity(new Intent(page).setData(page.equals(Settings.ACTION_APPLICATION_DETAILS_SETTINGS) ? Uri.fromParts("package", getPackageName(), null) : null).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "请到手机设置里找“宝宝记”", Toast.LENGTH_LONG).show();
        }
    }

    /** 直接打开系统相机，照片写到自己的临时文件，不放进相册。 */
    private void camera() {
        FileShare.shot(this).delete();
        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, FileShare.SHOT).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri("", FileShare.SHOT));
        try {
            startActivityForResult(i, SHOOT);
        } catch (RuntimeException e) {
            Toast.makeText(this, "相机打不开，从相册选一张吧", Toast.LENGTH_LONG).show();
        }
    }

    private static class Pages extends WebViewClient {
        private final Context c;

        Pages(Context c) {
            this.c = c;
        }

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
                if (p.equals("/shot.jpg")) {
                    InputStream in = new FileInputStream(FileShare.shot(c));
                    FileShare.shot(c).delete();       // 交出去就删，手机里不留
                    return ok("image/jpeg", in);
                }
                return ok(mime(p), c.getAssets().open("web" + (p.equals("/") ? "/index.html" : p)));
            } catch (IOException | RuntimeException e) {
                return none();
            }
        }
    }

    private static WebResourceResponse ok(String mime, InputStream in) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        h.put("Content-Security-Policy", "default-src 'self'; connect-src 'self' https: blob:" + (BuildConfig.DEBUG ? " http://10.0.2.2:*" : "") + "; img-src 'self' https: blob: data:; media-src 'self' blob:; worker-src 'none'; object-src 'none'; style-src 'self' 'unsafe-inline'; base-uri 'none'");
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
        if (code == ASK_NOTE) web.evaluateJavascript("window.bbReady&&bbApp.redraw()", null);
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
        if (code == SHOOT) {
            if (result == RESULT_OK && FileShare.shot(this).length() > 0) {
                pending = "shot('/shot.jpg?" + System.currentTimeMillis() + "')";
                tell();
            } else if (result == RESULT_OK) {
                Toast.makeText(this, "照片没取到，再拍一次", Toast.LENGTH_LONG).show();
            }
            return;
        }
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
