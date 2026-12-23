package com.shuaxinzhixing.baobao;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * 主动提醒。国内安卓没有统一的推送，所以由手机自己在白天每两小时醒一次，去服务器问有没有新的提醒，有就弹通知。
 * 分析和判断都在服务器上，这里只负责取和弹。
 */
public class Watch extends BroadcastReceiver {
    private static final String PULL = "pull", CH = "bell", CH_SOFT = "note";

    @Override
    public void onReceive(Context c, Intent i) {       // 到点、开机、升级、改时间：都是排下一次，再取一次
        arm(c);
        PendingResult r = goAsync();
        new Thread(() -> {
            try {
                pull(c);
            } finally {
                r.finish();
            }
        }).start();
    }

    private static SharedPreferences sp(Context c) {
        return c.getSharedPreferences("watch", Context.MODE_PRIVATE);
    }

    /** 页面交来的：令牌、服务器地址、已经看到哪一条。退出登录时是空的，跟着清掉。 */
    static synchronized void save(Context c, String json) {
        JSONObject o;
        try {
            o = new JSONObject(json);
        } catch (JSONException e) {
            return;
        }
        String since = o.optString("since"), old = sp(c).getString("since", ""), token = o.optString("token");
        if (token.isEmpty()) {
            sp(c).edit().clear().apply();
            c.getSystemService(NotificationManager.class).cancelAll();
        } else {
            JSONArray b = o.optJSONArray("bases");
            sp(c).edit().putString("token", token).putString("base", o.optString("base")).putString("bases", b == null ? "[]" : b.toString()).putString("since", since.compareTo(old) > 0 ? since : old).apply();
        }
        arm(c);
    }

    static void arm(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent p = PendingIntent.getBroadcast(c, 0, new Intent(c, Watch.class).setAction(PULL), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(p);
        if (sp(c).getString("token", "").isEmpty()) return;
        LocalDateTime now = LocalDateTime.now(), t = now.withMinute(25).withSecond(0);      // 服务器每小时 10 分看一遍，稍后来取
        do t = t.plusHours(1); while (t.getHour() < 8 || t.getHour() > 21 || t.getHour() % 2 == 1);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(), p);
    }

    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel a = new NotificationChannel(CH, "异常提醒", NotificationManager.IMPORTANCE_HIGH), b = new NotificationChannel(CH_SOFT, "小结和一般提醒", NotificationManager.IMPORTANCE_DEFAULT);
        a.enableVibration(true);
        for (NotificationChannel x : new NotificationChannel[] {a, b}) x.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);      // 锁屏上只说有提醒，不露内容
        nm.createNotificationChannel(a);
        nm.createNotificationChannel(b);
    }

    private static void pull(Context c) {
        String since = sp(c).getString("since", ""), s;
        try {
            s = get(c, "/api/bb/bells?since=" + URLEncoder.encode(since, "UTF-8"));
            if (s == null) return;
            JSONArray l = new JSONObject(s).optJSONArray("list");
            if (l == null || l.length() == 0) return;
            String top = l.optJSONObject(0).optString("at");
            if (!since.isEmpty()) for (int i = Math.min(l.length(), 4) - 1; i >= 0; i--) show(c, l.optJSONObject(i));       // 刚装好第一次取，只记住看到哪了
            if (top.compareTo(since) > 0 && !sp(c).getString("token", "").isEmpty()) sp(c).edit().putString("since", top).apply();
        } catch (IOException | JSONException e) {
            // 下次再取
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
            .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(cover).setAutoCancel(true).setContentIntent(open).build();
        try {
            c.getSystemService(NotificationManager.class).notify(n, x);
        } catch (SecurityException e) {
            // 没给通知权限，“我的”里会提示
        }
    }

    private static String get(Context c, String path) {
        String token = sp(c).getString("token", ""), base = sp(c).getString("base", "");
        if (token.isEmpty()) return null;
        JSONArray order = new JSONArray().put(base), all;
        try {
            all = new JSONArray(sp(c).getString("bases", "[]"));
        } catch (JSONException e) {
            all = new JSONArray();
        }
        for (int i = 0; i < all.length(); i++) if (!base.equals(all.optString(i))) order.put(all.optString(i));
        for (int i = 0; i < order.length(); i++) {
            String b = order.optString(i);
            if (!b.startsWith("https://") && !(BuildConfig.DEBUG && b.startsWith("http://10.0.2.2:"))) continue;
            try {
                HttpURLConnection h = (HttpURLConnection) new URL(b + path).openConnection();
                h.setConnectTimeout(8000);
                h.setReadTimeout(10000);
                h.setUseCaches(false);
                h.setRequestProperty("Authorization", token);
                int code = h.getResponseCode();
                if (code != 200) {
                    h.disconnect();
                    if (code < 500) return null;
                    continue;
                }
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                try (InputStream in = h.getInputStream()) {
                    byte[] x = new byte[8192];
                    for (int n; (n = in.read(x)) > 0; ) buf.write(x, 0, n);
                }
                return new String(buf.toByteArray(), StandardCharsets.UTF_8);
            } catch (IOException e) {
                // 换下一个地址
            }
        }
        return null;
    }
}
