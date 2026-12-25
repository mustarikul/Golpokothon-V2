package app.gollokothon;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.HapticFeedbackConstants;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class GolpokothonNativeBridge {
    private static final String WEB_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    private static final String ANDROID_VR_UA =
            "com.google.android.apps.youtube.vr.oculus/1.62.27 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip";
    private static final String ANDROID_UA =
            "com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip";
    private static final String IOS_UA =
            "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)";

    private final MainActivity activity;
    private final WebView webView;
    private final ExecutorService executor = Executors.newFixedThreadPool(3);
    private final File downloadsDir;

    public GolpokothonNativeBridge(MainActivity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        this.downloadsDir = new File(activity.getFilesDir(), "downloads");
        if (!this.downloadsDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            this.downloadsDir.mkdirs();
        }
    }

    private void evalJs(final String script) {
        activity.runOnUiThread(() -> {
            try {
                webView.evaluateJavascript(script, null);
            } catch (Exception ignored) {
            }
        });
    }

    private Vibrator getVibrator() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                return vm != null ? vm.getDefaultVibrator() : null;
            }
            return (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
        } catch (Exception e) {
            return null;
        }
    }

    @JavascriptInterface
    public void performHaptic(String kind) {
        final String k = kind == null ? "tap" : kind;
        activity.runOnUiThread(() -> {
            try {
                Vibrator vib = getVibrator();
                if (vib != null && vib.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        VibrationEffect.Composition comp = VibrationEffect.startComposition();
                        switch (k) {
                            case "tick":
                                if (vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK)) {
                                    comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.48f);
                                    vib.vibrate(comp.compose());
                                    return;
                                }
                                vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK));
                                return;
                            case "drag":
                                if (vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK)) {
                                    comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.30f);
                                    vib.vibrate(comp.compose());
                                    return;
                                }
                                vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK));
                                return;
                            case "toggleOn":
                                if (vib.areAllPrimitivesSupported(
                                        VibrationEffect.Composition.PRIMITIVE_TICK,
                                        VibrationEffect.Composition.PRIMITIVE_CLICK)) {
                                    comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.45f)
                                            .addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.85f, 24);
                                    vib.vibrate(comp.compose());
                                    return;
                                }
                                vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK));
                                return;
                            case "toggleOff":
                                if (vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK)) {
                                    comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.60f);
                                    vib.vibrate(comp.compose());
                                    return;
                                }
                                vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK));
                                return;
                            case "confirm":
                                if (vib.areAllPrimitivesSupported(
                                        VibrationEffect.Composition.PRIMITIVE_TICK,
                                        VibrationEffect.Composition.PRIMITIVE_CLICK)) {
                                    comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.42f)
                                            .addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.90f, 38);
                                    vib.vibrate(comp.compose());
                                    return;
                                }
                                webView.performHapticFeedback(HapticFeedbackConstants.CONFIRM);
                                return;
                            case "warn":
                                vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_DOUBLE_CLICK));
                                return;
                            case "longPress":
                                vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_HEAVY_CLICK));
                                return;
                            default:
                                if (vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_CLICK)) {
                                    comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.72f);
                                    vib.vibrate(comp.compose());
                                    return;
                                }
                                vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK));
                                return;
                        }
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        int eff = "tick".equals(k) || "drag".equals(k)
                                ? VibrationEffect.EFFECT_TICK
                                : "warn".equals(k)
                                ? VibrationEffect.EFFECT_DOUBLE_CLICK
                                : "longPress".equals(k)
                                ? VibrationEffect.EFFECT_HEAVY_CLICK
                                : VibrationEffect.EFFECT_CLICK;
                        vib.vibrate(VibrationEffect.createPredefined(eff));
                        return;
                    }
                }
                int hfc = "tick".equals(k) || "drag".equals(k)
                        ? HapticFeedbackConstants.CLOCK_TICK
                        : "longPress".equals(k)
                        ? HapticFeedbackConstants.LONG_PRESS
                        : HapticFeedbackConstants.CONTEXT_CLICK;
                webView.performHapticFeedback(hfc);
            } catch (Exception ignored) {
            }
        });
    }

    private static class StreamPick {
        final String url;
        final String mime;
        final String ua;
        final long contentLength;

        StreamPick(String url, String mime, String ua, long contentLength) {
            this.url = url;
            this.mime = mime;
            this.ua = ua;
            this.contentLength = contentLength;
        }
    }

    private static String readAll(InputStream is) throws Exception {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            char[] buf = new char[8192];
            int n;
            while ((n = br.read(buf)) != -1) {
                sb.append(buf, 0, n);
            }
        }
        return sb.toString();
    }

    private static JSONObject fetchPlayerViaInnerTube(String videoId, String clientName) {
        HttpURLConnection conn = null;
        try {
            JSONObject client = new JSONObject();
            String ua;
            if ("ANDROID_VR".equals(clientName)) {
                client.put("clientName", "ANDROID_VR");
                client.put("clientVersion", "1.62.27");
                client.put("deviceMake", "Oculus");
                client.put("deviceModel", "Quest 3");
                client.put("osName", "Android");
                client.put("osVersion", "12L");
                client.put("androidSdkVersion", 32);
                ua = ANDROID_VR_UA;
            } else if ("ANDROID".equals(clientName)) {
                client.put("clientName", "ANDROID");
                client.put("clientVersion", "20.10.38");
                client.put("androidSdkVersion", 30);
                client.put("osName", "Android");
                client.put("osVersion", "11");
                ua = ANDROID_UA;
            } else {
                client.put("clientName", "IOS");
                client.put("clientVersion", "20.10.4");
                client.put("deviceMake", "Apple");
                client.put("deviceModel", "iPhone16,2");
                client.put("osName", "iPhone");
                client.put("osVersion", "18.3.2.22D82");
                ua = IOS_UA;
            }
            client.put("hl", "en");
            client.put("gl", "US");

            JSONObject ctx = new JSONObject();
            ctx.put("client", client);

            JSONObject body = new JSONObject();
            body.put("videoId", videoId);
            body.put("contentCheckOk", true);
            body.put("racyCheckOk", true);
            body.put("context", ctx);

            URL url = new URL("https://www.youtube.com/youtubei/v1/player?prettyPrint=false");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(12000);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("User-Agent", ua);
            conn.setRequestProperty("Accept-Language", "en-US,en;q=0.9");

            byte[] outBytes = body.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(outBytes);
            }

            if (conn.getResponseCode() != 200) return null;
            String resp = readAll(conn.getInputStream());
            JSONObject out = new JSONObject();
            out.put("json", new JSONObject(resp));
            out.put("ua", ua);
            return out;
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static StreamPick pickAudioStream(String videoId, boolean compact) {
        String[] clients = {"ANDROID_VR", "ANDROID", "IOS"};
        for (String client : clients) {
            JSONObject res = fetchPlayerViaInnerTube(videoId, client);
            if (res == null) continue;
            JSONObject json = res.optJSONObject("json");
            String ua = res.optString("ua", ANDROID_VR_UA);
            if (json == null) continue;
            JSONObject streaming = json.optJSONObject("streamingData");
            if (streaming == null) continue;
            JSONArray adaptive = streaming.optJSONArray("adaptiveFormats");
            if (adaptive == null) continue;

            List<JSONObject> audio = new ArrayList<>();
            for (int i = 0; i < adaptive.length(); i++) {
                JSONObject f = adaptive.optJSONObject(i);
                if (f == null) continue;
                String mime = f.optString("mimeType", "");
                String u = f.optString("url", "");
                if (mime.startsWith("audio/") && !u.isEmpty()) {
                    audio.add(f);
                }
            }
            if (audio.isEmpty()) continue;

            Collections.sort(audio, (a, b) -> {
                String am = a.optString("mimeType", "").toLowerCase();
                String bm = b.optString("mimeType", "").toLowerCase();
                if (compact) {
                    int aOpus = am.contains("opus") ? 0 : 1;
                    int bOpus = bm.contains("opus") ? 0 : 1;
                    if (aOpus != bOpus) return Integer.compare(aOpus, bOpus);
                    double aDiff = Math.abs(a.optDouble("averageBitrate", a.optDouble("bitrate", 0)) / 1000.0 - 70.0);
                    double bDiff = Math.abs(b.optDouble("averageBitrate", b.optDouble("bitrate", 0)) / 1000.0 - 70.0);
                    return Double.compare(aDiff, bDiff);
                } else {
                    int aM4a = am.contains("mp4") ? 0 : 1;
                    int bM4a = bm.contains("mp4") ? 0 : 1;
                    if (aM4a != bM4a) return Integer.compare(aM4a, bM4a);
                    return Double.compare(
                            b.optDouble("averageBitrate", b.optDouble("bitrate", 0)),
                            a.optDouble("averageBitrate", a.optDouble("bitrate", 0))
                    );
                }
            });

            JSONObject chosen = audio.get(0);
            String fullMime = chosen.optString("mimeType", "audio/mp4");
            String mime = fullMime.split(";")[0].trim();
            long cl = 0;
            try {
                cl = Long.parseLong(chosen.optString("contentLength", "0"));
            } catch (Exception ignored) {
            }
            return new StreamPick(chosen.optString("url"), mime, ua, cl);
        }
        return null;
    }

    @JavascriptInterface
    public void resolveAudioUrl(final String reqId, final String videoId, final boolean compact) {
        executor.execute(() -> {
            JSONObject result = new JSONObject();
            try {
                if (!videoId.matches("^[\\w-]{6,20}$")) {
                    result.put("ok", false);
                    result.put("error", "Invalid video ID");
                } else {
                    StreamPick pick = pickAudioStream(videoId, compact);
                    if (pick == null) {
                        result.put("ok", false);
                        result.put("error", "No direct audio stream available");
                    } else {
                        result.put("ok", true);
                        result.put("url", pick.url);
                        result.put("mime", pick.mime);
                    }
                }
            } catch (Exception e) {
                try {
                    result.put("ok", false);
                    result.put("error", e.getMessage() != null ? e.getMessage() : "Stream lookup failed");
                } catch (Exception ignored) {
                }
            }
            String js = "window.__gkNative && window.__gkNative.onStreamResolved("
                    + JSONObject.quote(reqId) + ", " + JSONObject.quote(result.toString()) + ");";
            evalJs(js);
        });
    }

    @JavascriptInterface
    public void downloadAudio(final String reqId, final String videoId, final boolean compact) {
        executor.execute(() -> {
            JSONObject result = new JSONObject();
            HttpURLConnection conn = null;
            File partFile = null;
            try {
                if (!videoId.matches("^[\\w-]{6,20}$")) {
                    throw new IllegalArgumentException("Invalid video ID");
                }
                StreamPick pick = pickAudioStream(videoId, compact);
                if (pick == null) {
                    throw new Exception("Could not find a downloadable audio stream from YouTube.");
                }
                String ext = (pick.mime.contains("webm") || pick.mime.contains("opus")) ? "webm" : "m4a";
                File finalFile = new File(downloadsDir, videoId + "." + ext);
                partFile = new File(downloadsDir, videoId + "." + ext + ".part");

                URL url = new URL(pick.url);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(12000);
                conn.setReadTimeout(20000);
                conn.setRequestProperty("User-Agent", pick.ua);

                int code = conn.getResponseCode();
                if (code != 200 && code != 206) {
                    throw new Exception("Audio download HTTP " + code);
                }
                long total = conn.getContentLengthLong();
                if (total <= 0) total = pick.contentLength;

                long received = 0;
                long lastEmit = 0;
                try (InputStream is = conn.getInputStream();
                     FileOutputStream fos = new FileOutputStream(partFile)) {
                    byte[] buf = new byte[32 * 1024];
                    int n;
                    while ((n = is.read(buf)) != -1) {
                        fos.write(buf, 0, n);
                        received += n;
                        long now = System.currentTimeMillis();
                        if (now - lastEmit >= 160) {
                            lastEmit = now;
                            double progress = total > 0 ? Math.min(1.0, (double) received / total) : -1.0;
                            String pJs = "window.__gkNative && window.__gkNative.onDownloadProgress("
                                    + JSONObject.quote(reqId) + ", " + progress + ", " + received + ", " + total + ");";
                            evalJs(pJs);
                        }
                    }
                    fos.flush();
                }

                if (received == 0) {
                    throw new Exception("Downloaded audio was empty.");
                }
                if (finalFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    finalFile.delete();
                }
                if (!partFile.renameTo(finalFile)) {
                    throw new Exception("Could not save downloaded audio file.");
                }

                result.put("ok", true);
                result.put("path", finalFile.getAbsolutePath());
                result.put("mime", pick.mime);
                result.put("size", finalFile.length());
            } catch (Exception e) {
                if (partFile != null && partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                try {
                    result.put("ok", false);
                    result.put("error", e.getMessage() != null ? e.getMessage() : "Download failed");
                } catch (Exception ignored) {
                }
            } finally {
                if (conn != null) conn.disconnect();
            }
            String js = "window.__gkNative && window.__gkNative.onDownloadComplete("
                    + JSONObject.quote(reqId) + ", " + JSONObject.quote(result.toString()) + ");";
            evalJs(js);
        });
    }

    @JavascriptInterface
    public boolean deleteAudio(String pathOrId) {
        try {
            if (pathOrId == null || pathOrId.isEmpty()) return false;
            File f = new File(pathOrId);
            if (f.exists() && f.getAbsolutePath().startsWith(downloadsDir.getAbsolutePath())) {
                return f.delete();
            }
            boolean deleted = false;
            for (String ext : new String[]{"m4a", "webm", "mp4", "opus"}) {
                File candidate = new File(downloadsDir, pathOrId + "." + ext);
                if (candidate.exists()) deleted |= candidate.delete();
            }
            return deleted;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public boolean clearAllAudio() {
        try {
            File[] files = downloadsDir.listFiles();
            if (files != null) {
                for (File f : files) {
                    //noinspection ResultOfMethodCallIgnored
                    f.delete();
                }
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public String toLocalFileUrl(String absolutePath) {
        String clean = absolutePath.startsWith("/") ? absolutePath : "/" + absolutePath;
        return "https://localhost/_capacitor_file_" + clean;
    }

    private static String extractCaptionTracksJson(String html) {
        String marker = "\"captionTracks\":";
        int idx = html.indexOf(marker);
        if (idx < 0) return null;
        int start = html.indexOf('[', idx + marker.length());
        if (start < 0) return null;
        int depth = 0;
        boolean inStr = false;
        boolean esc = false;
        for (int i = start; i < html.length(); i++) {
            char ch = html.charAt(i);
            if (inStr) {
                if (esc) esc = false;
                else if (ch == '\\') esc = true;
                else if (ch == '"') inStr = false;
                continue;
            }
            if (ch == '"') inStr = true;
            else if (ch == '[') depth++;
            else if (ch == ']') {
                depth--;
                if (depth == 0) return html.substring(start, i + 1);
            }
        }
        return null;
    }

    private static JSONObject pickBengaliTrack(JSONArray tracks) {
        JSONObject firstBn = null;
        for (int i = 0; i < tracks.length(); i++) {
            JSONObject t = tracks.optJSONObject(i);
            if (t == null) continue;
            String code = t.optString("languageCode", "").toLowerCase();
            if (code.startsWith("bn")) {
                if (!"asr".equalsIgnoreCase(t.optString("kind", ""))) {
                    return t;
                }
                if (firstBn == null) firstBn = t;
            }
        }
        return firstBn;
    }

    private static String fetchText(String urlStr, String ua, boolean withCookies) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(12000);
            conn.setRequestProperty("User-Agent", ua);
            conn.setRequestProperty("Accept-Language", "en-US,en;q=0.9");
            if (withCookies) {
                conn.setRequestProperty("Cookie", "SOCS=CAI; CONSENT=YES+1");
            }
            if (conn.getResponseCode() != 200) return null;
            return readAll(conn.getInputStream());
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String replaceFmt(String baseUrl, String fmt) {
        Pattern p = Pattern.compile("fmt=[^&]*");
        Matcher m = p.matcher(baseUrl);
        if (m.find()) return m.replaceFirst("fmt=" + fmt);
        return baseUrl + (baseUrl.contains("?") ? "&" : "?") + "fmt=" + fmt;
    }

    @JavascriptInterface
    public void probeCaption(final String reqId, final String videoId) {
        executor.execute(() -> {
            String out = "null";
            try {
                if (videoId.matches("^[\\w-]{6,20}$")) {
                    String html = fetchText("https://www.youtube.com/watch?v=" + videoId + "&hl=en", WEB_UA, true);
                    if (html != null && html.contains("\"videoDetails\"")
                            && !html.contains("\"LOGIN_REQUIRED\"")) {
                        String arr = extractCaptionTracksJson(html);
                        if (arr == null) {
                            out = "false";
                        } else {
                            JSONArray tracks = new JSONArray(arr);
                            out = pickBengaliTrack(tracks) != null ? "true" : "false";
                        }
                    }
                }
            } catch (Exception ignored) {
            }
            String js = "window.__gkNative && window.__gkNative.onProbeResult("
                    + JSONObject.quote(reqId) + ", " + JSONObject.quote(out) + ");";
            evalJs(js);
        });
    }

    @JavascriptInterface
    public void fetchCaptions(final String reqId, final String videoId) {
        executor.execute(() -> {
            JSONObject result = new JSONObject();
            try {
                result.put("vtt", "");
                result.put("lang", JSONObject.NULL);
                result.put("hasBengali", false);
                result.put("source", "none");

                if (videoId.matches("^[\\w-]{6,20}$")) {
                    JSONArray tracks = null;
                    String ua = WEB_UA;

                    // 1) Try watch page first (phone IP avoids datacenter bot blocks)
                    String html = fetchText("https://www.youtube.com/watch?v=" + videoId + "&hl=en", WEB_UA, true);
                    if (html != null) {
                        String arr = extractCaptionTracksJson(html);
                        if (arr != null) {
                            tracks = new JSONArray(arr);
                        }
                    }

                    // 2) InnerTube fallback
                    if (tracks == null || tracks.length() == 0) {
                        for (String client : new String[]{"ANDROID_VR", "IOS", "ANDROID"}) {
                            JSONObject out = fetchPlayerViaInnerTube(videoId, client);
                            if (out == null) continue;
                            JSONObject j = out.optJSONObject("json");
                            if (j == null) continue;
                            JSONObject caps = j.optJSONObject("captions");
                            if (caps == null) continue;
                            JSONObject renderer = caps.optJSONObject("playerCaptionsTracklistRenderer");
                            if (renderer == null) continue;
                            JSONArray list = renderer.optJSONArray("captionTracks");
                            if (list != null && list.length() > 0) {
                                tracks = list;
                                ua = out.optString("ua", WEB_UA);
                                break;
                            }
                        }
                    }

                    if (tracks != null && tracks.length() > 0) {
                        JSONObject pick = pickBengaliTrack(tracks);
                        if (pick != null) {
                            String baseUrl = pick.optString("baseUrl", "");
                            if (!baseUrl.isEmpty()) {
                                String body = fetchText(replaceFmt(baseUrl, "vtt"), ua, true);
                                if (body == null || body.trim().isEmpty()) {
                                    body = fetchText(replaceFmt(baseUrl, "srv1"), ua, true);
                                }
                                if (body == null || body.trim().isEmpty()) {
                                    body = fetchText(baseUrl, ua, true);
                                }
                                if (body != null && body.trim().length() > 0) {
                                    String lang = pick.optString("languageCode", "bn");
                                    if ("asr".equalsIgnoreCase(pick.optString("kind", ""))) {
                                        lang = lang + " (auto)";
                                    }
                                    result.put("vtt", body);
                                    result.put("lang", lang);
                                    result.put("hasBengali", true);
                                    result.put("source", "youtube");
                                }
                            }
                        }
                    }
                }
            } catch (Exception ignored) {
            }
            String js = "window.__gkNative && window.__gkNative.onCaptionsResult("
                    + JSONObject.quote(reqId) + ", " + JSONObject.quote(result.toString()) + ");";
            evalJs(js);
        });
    }

    @JavascriptInterface
    public void setPlaybackActive(boolean active) {
        activity.setPlaybackActive(active);
    }

    @JavascriptInterface
    public void requestNotificationPermission() {
        activity.requestNotificationPermissionOnce();
    }

    @JavascriptInterface
    public void updatePlaybackState(String jsonStr) {
        try {
            JSONObject obj = new JSONObject(jsonStr);
            boolean playing = obj.optBoolean("playing", false);
            activity.setPlaybackActive(playing);

            Intent intent = new Intent(activity, PlaybackKeepAliveService.class);
            intent.setAction(PlaybackKeepAliveService.ACTION_UPDATE);
            intent.putExtra(PlaybackKeepAliveService.EXTRA_PLAYING, playing);
            intent.putExtra(PlaybackKeepAliveService.EXTRA_TITLE, obj.optString("title", "Golpokothon"));
            intent.putExtra(PlaybackKeepAliveService.EXTRA_ARTIST, obj.optString("artist", ""));
            intent.putExtra(PlaybackKeepAliveService.EXTRA_THUMB, obj.optString("thumb", ""));
            intent.putExtra(PlaybackKeepAliveService.EXTRA_POS_MS, obj.optLong("positionMs", 0L));
            intent.putExtra(PlaybackKeepAliveService.EXTRA_DUR_MS, obj.optLong("durationMs", 0L));
            intent.putExtra(PlaybackKeepAliveService.EXTRA_HAS_PREV, obj.optBoolean("hasPrev", false));
            intent.putExtra(PlaybackKeepAliveService.EXTRA_HAS_NEXT, obj.optBoolean("hasNext", false));

            if (playing && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                activity.startForegroundService(intent);
            } else {
                activity.startService(intent);
            }
        } catch (Exception ignored) {
        }
    }

    @JavascriptInterface
    public void stopPlaybackService() {
        activity.setPlaybackActive(false);
        try {
            Intent intent = new Intent(activity, PlaybackKeepAliveService.class);
            intent.setAction(PlaybackKeepAliveService.ACTION_STOP);
            activity.startService(intent);
        } catch (Exception ignored) {
        }
    }
}
