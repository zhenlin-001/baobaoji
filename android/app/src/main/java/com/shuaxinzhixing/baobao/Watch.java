package com.shuaxinzhixing.baobao;

import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.time.LocalDateTime;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * 主动提醒。记录是加密的，服务器看不懂，所以由手机自己在白天每两小时醒一次：
 * 不开界面，悄悄打开安装包里的网页，同步、算提醒，有新的就弹通知，做完就关。
 */
public class Watch extends BroadcastReceiver {
    private static final String CH = "bell", CH_SOFT = "note";
    private static final int LIMIT = 45000;       // 系统给后台广播 60 秒，留点余量
    private static WebView web;                   // 同一时间只跑一个

    @Override
    public void onReceive(Context c, Intent i) {       // 到点、开机、升级、改时间：都是排下一次，再看一遍
        arm(c);
        if (!on(c) || web != null) return;
        run(c.getApplicationContext(), goAsync());
    }

    private static SharedPreferences sp(Context c) {
        return c.getSharedPreferences("watch", Context.MODE_PRIVATE);
    }

    private static boolean on(Context c) {
        return sp(c).getBoolean("on", false);
    }

    /** 页面登录了是 on，退出登录是空的。 */
    static synchronized void save(Context c, String s) {
        sp(c).edit().clear().putBoolean("on", "on".equals(s)).apply();
        if (!"on".equals(s)) c.getSystemService(NotificationManager.class).cancelAll();
        arm(c);
    }

    static void arm(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent p = PendingIntent.getBroadcast(c, 0, new Intent(c, Watch.class).setAction("pull"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(p);
        if (!on(c)) return;
        LocalDateTime now = LocalDateTime.now(), t = now.withMinute(25).withSecond(0);
        do t = t.plusHours(1); while (t.getHour() < 8 || t.getHour() > 21 || t.getHour() % 2 == 1);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(), p);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private static void run(Context c, PendingResult r) {
        Handler h = new Handler(Looper.getMainLooper());
        boolean[] over = {false};
        Runnable end = () -> {
            if (over[0]) return;
            over[0] = true;
            if (web != null) web.destroy();
            web = null;
            r.finish();
        };
        try {
            web = new WebView(c);
            MainActivity.setup(web, c);
            web.addJavascriptInterface(new Object() {
                @JavascriptInterface
                public void ring(String json) {
                    Watch.ring(c, json);
                }

                @JavascriptInterface
                public void done() {
                    h.postDelayed(end, 300);       // 等本机数据写完
                }
            }, "BBA");
            web.loadUrl(MainActivity.HOME + "?bg=1");
            h.postDelayed(end, LIMIT);
        } catch (RuntimeException e) {
            end.run();                             // 系统网页组件正在更新之类，下次再看
        }
    }

    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel a = new NotificationChannel(CH, "异常提醒", NotificationManager.IMPORTANCE_HIGH), b = new NotificationChannel(CH_SOFT, "小结和一般提醒", NotificationManager.IMPORTANCE_DEFAULT);
        a.enableVibration(true);
        for (NotificationChannel x : new NotificationChannel[] {a, b}) x.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);      // 锁屏上只说有提醒，不露内容
        nm.createNotificationChannel(a);
        nm.createNotificationChannel(b);
    }

    /** 页面交来要弹的几条。 */
    static void ring(Context c, String json) {
        try {
            JSONArray l = new JSONArray(json);
            for (int i = Math.min(l.length(), 4) - 1; i >= 0; i--) show(c, l.optJSONObject(i));
        } catch (JSONException e) {
            // 内容不对就不弹
        }
    }

    private static void show(Context c, JSONObject o) {
        if (o == null) return;
        channels(c);
        int level = o.optInt("level"), n = o.optString("id").hashCode() | 1;
        String text = o.optString("text"), ch = level >= 2 ? CH : CH_SOFT;
        PendingIntent open = PendingIntent.getActivity(c, 2, new Intent(c, MainActivity.class).setAction("com.shuaxinzhixing.baobao.BELLS"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification cover = new Notification.Builder(c, ch).setSmallIcon(R.drawable.ic_note).setColor(0xFFECA876).setContentTitle("宝宝记").setContentText("有一条提醒").build();
        Notification x = new Notification.Builder(c, ch).setSmallIcon(R.drawable.ic_note).setColor(0xFFECA876).setContentTitle(o.optString("title")).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text.length() > 400 ? text.substring(0, 400) + "…" : text))
            .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(cover).setAutoCancel(true).setOnlyAlertOnce(true).setContentIntent(open).build();
        try {
            c.getSystemService(NotificationManager.class).notify(n, x);
        } catch (SecurityException e) {
            // 没给通知权限，“我的”里会提示
        }
    }
}
