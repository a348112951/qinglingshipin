package com.yingshicang.app;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import fi.iki.elonen.NanoHTTPD;

/**
 * 电视端内置 HTTP 服务（参考影视仓协议）：
 *  - 手机扫码访问 http://<电视局域网IP>:9999/ 打开推送页
 *  - POST /action  do=push       {url}            → 电视直接播放该链接
 *  - POST /action  do=api        {url}            → 电视保存接口地址（如 http://肥猫.net）
 *  - POST /action  do=livePush   {live_name, live_address} → 电视保存直播源
 *  - GET  /api/info  返回电视 IP / 端口 / 当前接口 / 直播源
 *  - GET  /api/log   返回最近推送记录
 *  兼容旧接口：POST /api/push {url}
 */
public class PushServer extends NanoHTTPD {

    public static final int PORT = 9999;

    private final MainActivity activity;

    public PushServer(MainActivity activity) {
        super("0.0.0.0", PORT);
        this.activity = activity;
    }

    @Override
    public Response serve(IHTTPSession session) {
        String uri = session.getUri();
        Method method = session.getMethod();

        // 手机推送页
        if (uri.equals("/") || uri.equals("/index.html") || uri.equals("/push")) {
            String html = readAsset("www/push.html");
            if (html == null) {
                return newFixedLengthResponse(Response.Status.INTERNAL_ERROR, "text/plain", "push.html missing");
            }
            return newFixedLengthResponse(Response.Status.OK, "text/html; charset=utf-8", html);
        }

        // 统一动作入口（参考影视仓 POST /action  do=xxx）
        if (uri.equals("/action") && method == Method.POST) {
            return handleAction(session);
        }

        // 信息接口
        if (uri.equals("/api/info")) {
            String json = "{\"ip\":\"" + escape(activity.getLocalIp()) + "\","
                    + "\"port\":" + PORT + ","
                    + "\"config\":\"" + escape(activity.getConfig()) + "\","
                    + "\"live\":" + activity.getLiveSourcesJson() + "}";
            return newFixedLengthResponse(Response.Status.OK, "application/json; charset=utf-8", json);
        }

        // 兼容旧接口：接收手机推送
        if (uri.equals("/api/push") && method == Method.POST) {
            String body = readBody(session);
            String url = parseUrl(body);
            if (url != null && !url.isEmpty()) {
                activity.pushUrl(url);
                return jsonOk();
            }
            return jsonErr("missing url");
        }

        // 推送记录
        if (uri.equals("/api/log")) {
            return newFixedLengthResponse(Response.Status.OK, "application/json; charset=utf-8",
                    activity.getPushLogJson());
        }

        // 图片代理：GET /img?url=<encoded>  原生带 Referer 下载，绕开 WebView 图片管线限制（ORB / 防盗链）
        if (uri.equals("/img") && method == Method.GET) {
            return serveImageProxy(session);
        }

        // 通用代理：GET /proxy?url=<encoded>  网页 fetch 采集站 API 走这里绕开跨域，透传状态码与 Content-Type
        if (uri.equals("/proxy") && method == Method.GET) {
            return serveProxy(session);
        }

        return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain; charset=utf-8", "not found");
    }

    /** 本地图片代理：下载任意图源（带 Referer），返回二进制流。影视仓同类思路。 */
    private Response serveImageProxy(IHTTPSession session) {
        Map<String, String> params = session.getParms();
        String raw = params.get("url");
        if (raw == null || raw.isEmpty()) {
            return newFixedLengthResponse(Response.Status.BAD_REQUEST, "text/plain", "missing url");
        }
        HttpURLConnection conn = null;
        try {
            String target = URLDecoder.decode(raw, "UTF-8");
            conn = (HttpURLConnection) new URL(target).openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", MainActivity.DOUBAN_UA);
            conn.setRequestProperty("Referer", MainActivity.DOUBAN_REFERER);
            conn.setRequestProperty("Accept", "image/webp,image/*,*/*");
            conn.setRequestProperty("Accept-Encoding", "identity");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(12000);
            conn.setInstanceFollowRedirects(true);
            int code = conn.getResponseCode();
            if (code != 200) {
                return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "upstream " + code);
            }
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
            byte[] data = bos.toByteArray();
            Response resp = newFixedLengthResponse(Response.Status.OK, mime,
                    new ByteArrayInputStream(data), data.length);
            resp.addHeader("Cache-Control", "public, max-age=86400");
            resp.addHeader("Access-Control-Allow-Origin", "*");
            return resp;
        } catch (Exception e) {
            return newFixedLengthResponse(Response.Status.INTERNAL_ERROR, "text/plain",
                    "proxy error: " + e.getMessage());
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /** 通用代理：转发任意 GET 请求，透传状态码与 Content-Type，加 CORS 头。网页 fetch 采集站 API 走这里。 */
    private Response serveProxy(IHTTPSession session) {
        Map<String, String> params = session.getParms();
        String raw = params.get("url");
        if (raw == null || raw.isEmpty()) {
            return newFixedLengthResponse(Response.Status.BAD_REQUEST, "text/plain", "missing url");
        }
        HttpURLConnection conn = null;
        try {
            String target = URLDecoder.decode(raw, "UTF-8");
            URL u = new URL(target);
            conn = (HttpURLConnection) u.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", MainActivity.DOUBAN_UA);
            conn.setRequestProperty("Referer", u.getProtocol() + "://" + u.getHost() + "/");
            conn.setRequestProperty("Accept", "application/json,text/plain,*/*");
            conn.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9");
            conn.setRequestProperty("Accept-Encoding", "identity");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(15000);
            conn.setInstanceFollowRedirects(true);
            int code = conn.getResponseCode();
            String contentType = conn.getContentType();
            String mime = "application/octet-stream";
            if (contentType != null) {
                String[] parts = contentType.split(";");
                if (parts.length > 0 && !parts[0].trim().isEmpty()) mime = parts[0].trim();
            }
            InputStream is = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
            if (is == null) is = new ByteArrayInputStream(new byte[0]);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) != -1) bos.write(buf, 0, n);
            is.close();
            byte[] data = bos.toByteArray();
            Response.Status status = Response.Status.lookup(code);
            if (status == null) status = Response.Status.OK;
            Response resp = newFixedLengthResponse(status, mime,
                    new ByteArrayInputStream(data), data.length);
            resp.addHeader("Access-Control-Allow-Origin", "*");
            return resp;
        } catch (Exception e) {
            return newFixedLengthResponse(Response.Status.BAD_GATEWAY, "text/plain",
                    "proxy error: " + e.getMessage());
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /** 处理 POST /action，按 do 字段分发（参考影视仓） */
    private Response handleAction(IHTTPSession session) {
        parseBodyQuietly(session);
        Map<String, String> p = session.getParameters();
        String do = getParam(p, "do");

        switch (do) {
            case "push": {
                String url = getParam(p, "url");
                if (url.isEmpty()) return jsonErr("missing url");
                activity.pushUrl(url);
                return jsonOk();
            }
            case "api": {
                String url = getParam(p, "url");
                activity.saveConfig(url);
                return jsonOk();
            }
            case "livePush": {
                String name = getParam(p, "live_name");
                String addr = getParam(p, "live_address");
                if (addr.isEmpty()) return jsonErr("missing live_address");
                activity.saveLiveSource(name, addr);
                return jsonOk();
            }
            default:
                return jsonErr("unknown do: " + do);
        }
    }

    private void parseBodyQuietly(IHTTPSession session) {
        Map<String, String> files = new HashMap<>();
        try {
            session.parseBody(files);
        } catch (Exception ignored) {
        }
    }

    private String readBody(IHTTPSession session) {
        Map<String, String> files = new HashMap<>();
        try {
            session.parseBody(files);
        } catch (Exception ignored) {
        }
        String body = files.get("postData");
        return body == null ? "" : body;
    }

    private String getParam(Map<String, String> p, String key) {
        String v = p.get(key);
        return v == null ? "" : v.trim();
    }

    // ==================== 工具 ====================

    private Response jsonOk() {
        return newFixedLengthResponse(Response.Status.OK, "application/json; charset=utf-8", "{\"ok\":true}");
    }

    private Response jsonErr(String msg) {
        return newFixedLengthResponse(Response.Status.BAD_REQUEST, "application/json; charset=utf-8",
                "{\"ok\":false,\"msg\":\"" + escape(msg) + "\"}");
    }

    /** 从 POST body 解析 url，支持 JSON {"url":"..."} 或表单 url=... */
    private String parseUrl(String body) {
        if (body == null) return null;
        // JSON
        Matcher m = Pattern.compile("\"url\"\\s*:\\s*\"([^\"]*)\"").matcher(body);
        if (m.find()) return m.group(1);
        // 表单 url=xxx
        m = Pattern.compile("(?:^|&)url=([^&]*)").matcher(body);
        if (m.find()) {
            try {
                return java.net.URLDecoder.decode(m.group(1), "UTF-8");
            } catch (Exception e) {
                return m.group(1);
            }
        }
        return null;
    }

    private String readAsset(String path) {
        try (InputStream is = activity.getAssets().open(path)) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            return bos.toString("UTF-8");
        } catch (Exception e) {
            return null;
        }
    }

    private String escape(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\").replace("\"", "\\\"")
                .replace("\n", "\\n").replace("\r", "\\r");
    }
}
