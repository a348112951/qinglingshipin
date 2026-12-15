package com.yingshicang.app;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.util.Base64;
import android.util.Log;
import android.view.KeyEvent;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class MainActivity extends Activity {

    private static final String TAG = "YingShiCang";
    private static final String PREFS = "yingshicang_prefs";
    private static final String KEY_API_URL = "api_url";
    private static final String KEY_PUSH_LOG = "push_log";
    private static final String KEY_LIVE = "live_sources";

    private WebView webView;
    private PushServer server;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        setContentView(R.layout.activity_main);

        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);

        webView = findViewById(R.id.webview);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setTextZoom(100);
        // 允许 https 页面加载 http 资源，播放更宽容
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                // 代理豆瓣搜索接口与封面图：绕过 CORS 与图片防盗链
                if (url.contains("movie.douban.com/j/search_subjects") || url.contains("doubanio.com")) {
                    WebResourceResponse resp = proxyDouban(url);
                    if (resp != null) return resp;
                }
                return super.shouldInterceptRequest(view, request);
            }
        });
        // 允许第三方 Cookie，提升豆瓣跨域图片 / 接口加载成功率
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        webView.setWebChromeClient(new WebChromeClient());
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        webView.setScrollBarStyle(WebView.SCROLLBARS_INSIDE_OVERLAY);

        // 注入 JS 桥：网页可调用 App.getPushAddress() / App.saveConfig() 等
        webView.addJavascriptInterface(new AppBridge(), "App");

        // 启动手机推送服务
        startPushServer();

        // 加载内置离线主页
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    // ==================== 豆瓣数据代理（绕过 CORS / 防盗链）====================

    static final String DOUBAN_UA =
            "Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
    static final String DOUBAN_REFERER = "https://movie.douban.com/";

    /** 内置默认采集站（苹果 CMS v10 标准接口）。失效时用户可在设置页替换。 */
    static final String DEFAULT_SOURCE = "https://cj.ffzyapi.com";

    private WebResourceResponse proxyDouban(String url) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", DOUBAN_UA);
            conn.setRequestProperty("Referer", "https://movie.douban.com/");
            conn.setRequestProperty("Accept", "application/json,image/webp,image/*,*/*");
            conn.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9");
            conn.setRequestProperty("Accept-Encoding", "identity"); // 强制未压缩，避免图片解码出错
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(12000);
            conn.setInstanceFollowRedirects(true);
            int code = conn.getResponseCode();
            if (code != 200) return null;
            String contentType = conn.getContentType();
            String mime = "application/octet-stream";
            if (contentType != null) {
                String[] parts = contentType.split(";");
                if (parts.length > 0 && !parts[0].trim().isEmpty()) mime = parts[0].trim();
            }
            InputStream is = conn.getInputStream();
            // 图片为二进制流，encoding 必须为 null；文本类接口才用 UTF-8
            boolean isImage = mime != null && mime.startsWith("image/");
            WebResourceResponse resp = new WebResourceResponse(mime, isImage ? null : "UTF-8", is);
            // 加 CORS 头，确保网页 fetch 不被跨域拦截
            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            resp.setResponseHeaders(headers);
            return resp;
        } catch (Exception e) {
            Log.e(TAG, "proxyDouban failed: " + url, e);
            return null;
        }
    }

    // ==================== 推送服务器 ====================

    private void startPushServer() {
        try {
            server = new PushServer(this);
            server.start();
            Log.i(TAG, "PushServer started on port " + PushServer.PORT);
        } catch (Exception e) {
            Log.e(TAG, "PushServer start failed", e);
        }
    }

    /** 收到手机推送：主线程让 WebView 直接打开该链接播放，并记录日志 */
    public void pushUrl(final String url) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView != null) {
                    webView.loadUrl(url);
                }
            }
        });
        appendPushLog(url);
    }

    // ==================== 局域网 IP ====================

    /** 获取电视的局域网 IPv4 地址（WiFi 或有线），无网络时回退 127.0.0.1 */
    public String getLocalIp() {
        try {
            for (Enumeration<NetworkInterface> en = NetworkInterface.getNetworkInterfaces();
                 en.hasMoreElements(); ) {
                NetworkInterface ni = en.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (Enumeration<InetAddress> addrs = ni.getInetAddresses();
                     addrs.hasMoreElements(); ) {
                    InetAddress addr = addrs.nextElement();
                    if (!addr.isLoopbackAddress() && addr instanceof Inet4Address) {
                        return addr.getHostAddress();
                    }
                }
            }
        } catch (Exception e) {
            Log.e(TAG, "getLocalIp failed", e);
        }
        return "127.0.0.1";
    }

    // ==================== 配置（接口地址） ====================

    public String getConfig() {
        return prefs.getString(KEY_API_URL, "");
    }

    public boolean saveConfig(String url) {
        if (url == null) url = "";
        return prefs.edit().putString(KEY_API_URL, url.trim()).commit();
    }

    // ==================== 直播源 ====================

    /** 保存手机推送的直播源（name + address），按 address 去重，保留最近 20 条 */
    public boolean saveLiveSource(String name, String address) {
        if (address == null || address.trim().isEmpty()) return false;
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_LIVE, "[]"));
            List<JSONObject> list = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                if (!address.equals(o.optString("url", ""))) list.add(o);
            }
            JSONObject item = new JSONObject();
            item.put("name", name == null ? "" : name.trim());
            item.put("url", address.trim());
            list.add(0, item);
            while (list.size() > 20) list.remove(list.size() - 1);
            JSONArray out = new JSONArray();
            for (JSONObject o : list) out.put(o);
            prefs.edit().putString(KEY_LIVE, out.toString()).apply();
            return true;
        } catch (Exception e) {
            Log.e(TAG, "saveLiveSource failed", e);
            return false;
        }
    }

    public String getLiveSourcesJson() {
        return prefs.getString(KEY_LIVE, "[]");
    }

    // ==================== 推送日志 ====================

    private void appendPushLog(String url) {
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_PUSH_LOG, "[]"));
            // 去重：移掉同链接旧记录
            List<String> list = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                String u = arr.optString(i, "");
                if (!u.equals(url)) list.add(u);
            }
            list.add(0, url);
            // 只保留最近 10 条
            while (list.size() > 10) list.remove(list.size() - 1);
            JSONArray out = new JSONArray();
            for (String u : list) out.put(u);
            prefs.edit().putString(KEY_PUSH_LOG, out.toString()).apply();
        } catch (Exception e) {
            Log.e(TAG, "appendPushLog failed", e);
        }
    }

    public String getPushLogJson() {
        return prefs.getString(KEY_PUSH_LOG, "[]");
    }

    // ==================== JS 桥 ====================

    public class AppBridge {
        @JavascriptInterface
        public String getLocalIp() {
            return MainActivity.this.getLocalIp();
        }

        @JavascriptInterface
        public int getPort() {
            return PushServer.PORT;
        }

        @JavascriptInterface
        public String getPushAddress() {
            return "http://" + MainActivity.this.getLocalIp() + ":" + PushServer.PORT;
        }

        @JavascriptInterface
        public String getConfig() {
            return MainActivity.this.getConfig();
        }

        @JavascriptInterface
        public boolean saveConfig(String url) {
            return MainActivity.this.saveConfig(url);
        }

        /** 内置默认采集站地址（用户未配置时使用） */
        @JavascriptInterface
        public String getDefaultSource() {
            return MainActivity.DEFAULT_SOURCE;
        }

        /** 当前生效的采集站地址：用户配置优先，为空则用默认 */
        @JavascriptInterface
        public String getSource() {
            String cfg = MainActivity.this.getConfig();
            return (cfg != null && !cfg.trim().isEmpty()) ? cfg.trim() : MainActivity.DEFAULT_SOURCE;
        }

        @JavascriptInterface
        public String getPushLog() {
            return MainActivity.this.getPushLogJson();
        }

        @JavascriptInterface
        public String getLiveSources() {
            return MainActivity.this.getLiveSourcesJson();
        }

        /**
         * 原生下载豆瓣图片并转 base64 data URI，供网页兜底显示。
         * 绕过 WebView 图片加载管线（ORB / MIME 推断 / 混合内容等），100% 可靠。
         */
        @JavascriptInterface
        public String getDoubanImageBase64(String url) {
            if (url == null || url.isEmpty()) return "";
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(url).openConnection();
                conn.setRequestMethod("GET");
                conn.setRequestProperty("User-Agent", DOUBAN_UA);
                conn.setRequestProperty("Referer", "https://movie.douban.com/");
                conn.setRequestProperty("Accept", "image/webp,image/*,*/*");
                conn.setRequestProperty("Accept-Encoding", "identity");
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(12000);
                conn.setInstanceFollowRedirects(true);
                int code = conn.getResponseCode();
                if (code != 200) return "";
                String contentType = conn.getContentType();
                String mime = "image/jpeg";
                if (contentType != null) {
                    String[] parts = contentType.split(";");
                    if (parts.length > 0 && !parts[0].trim().isEmpty()) mime = parts[0].trim();
                }
                InputStream is = conn.getInputStream();
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = is.read(buf)) != -1) bos.write(buf, 0, n);
                is.close();
                String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
                return "data:" + mime + ";base64," + b64;
            } catch (Exception e) {
                Log.e(TAG, "getDoubanImageBase64 failed: " + url, e);
                return "";
            }
        }
    }

    // ==================== 按键与生命周期 ====================

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (webView != null && webView.canGoBack()) {
                webView.goBack();
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.requestFocus();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (server != null) {
            try {
                server.stop();
            } catch (Exception ignored) {
            }
            server = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
