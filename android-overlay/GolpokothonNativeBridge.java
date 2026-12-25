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
import org.schabi.newpipe.extractor.MediaFormat;
import org.schabi.newpipe.extractor.NewPipe;
import org.schabi.newpipe.extractor.ServiceList;
import org.schabi.newpipe.extractor.stream.AudioStream;
import org.schabi.newpipe.extractor.stream.DeliveryMethod;
import org.schabi.newpipe.extractor.stream.StreamExtractor;
import org.schabi.newpipe.extractor.stream.SubtitlesStream;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * Native bridge connecting the Web UI to:
 * - NewPipeExtractor (matching the source Android repository's audio & Bengali caption backend)
 * - OkHttp chunked Range downloader with automatic retries
 * - Android M3 Expressive VibrationEffect primitive haptics
 * - Media playback foreground keep-alive service
 */
public class GolpokothonNativeBridge {
    private static final long RANGE_CHUNK_BYTES = 2L * 1024L * 1024L;
    private static final int MAX_CHUNK_RETRIES = 3;
    private static final Pattern FMT_PATTERN = Pattern.compile("fmt=[^&]*");

    private static volatile boolean newPipeInitialized = false;

    private final MainActivity activity;
    private final WebView webView;
    private final ExecutorService executor = Executors.newFixedThreadPool(3);
    private final File downloadsDir;
    private final OkHttpDownloader downloader;

    public GolpokothonNativeBridge(MainActivity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        this.downloadsDir = new File(activity.getFilesDir(), "downloads");
        if (!this.downloadsDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            this.downloadsDir.mkdirs();
        }
        this.downloader = OkHttpDownloader.getInstance();
        ensureNewPipe();
    }

    private void ensureNewPipe() {
        if (newPipeInitialized) return;
        synchronized (GolpokothonNativeBridge.class) {
            if (!newPipeInitialized) {
                NewPipe.init(downloader);
                newPipeInitialized = true;
            }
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
        final String ext;

        StreamPick(String url, String mime, String ext) {
            this.url = url;
            this.mime = mime;
            this.ext = ext;
        }
    }

    private StreamExtractor openYouTubeExtractor(String videoId) throws Exception {
        ensureNewPipe();
        String watchUrl = "https://www.youtube.com/watch?v=" + videoId;
        StreamExtractor extractor = ServiceList.YouTube.getStreamExtractor(watchUrl);
        extractor.fetchPage();
        return extractor;
    }

    private StreamPick pickAudioStream(String videoId, boolean compact) throws Exception {
        StreamExtractor extractor = openYouTubeExtractor(videoId);
        List<AudioStream> raw = extractor.getAudioStreams();
        if (raw == null || raw.isEmpty()) {
            throw new IOException("No audio streams returned by extractor");
        }

        List<AudioStream> candidates = new ArrayList<>();
        for (AudioStream s : raw) {
            if (s == null) continue;
            String content = s.getContent();
            if (content == null || content.isEmpty()) continue;
            if (s.getDeliveryMethod() == DeliveryMethod.PROGRESSIVE_HTTP) {
                candidates.add(s);
            }
        }
        if (candidates.isEmpty()) {
            for (AudioStream s : raw) {
                if (s == null) continue;
                String content = s.getContent();
                if (content != null && !content.isEmpty() && !content.contains(".m3u8")) {
                    candidates.add(s);
                }
            }
        }
        if (candidates.isEmpty()) {
            throw new IOException("No progressive audio stream available");
        }

        Collections.sort(candidates, (a, b) -> {
            MediaFormat af = a.getFormat();
            MediaFormat bf = b.getFormat();
            String am = af != null ? af.getMimeType().toLowerCase() : "";
            String bm = bf != null ? bf.getMimeType().toLowerCase() : "";
            int aRate = a.getAverageBitrate() > 0 ? a.getAverageBitrate() : a.getBitrate();
            int bRate = b.getAverageBitrate() > 0 ? b.getAverageBitrate() : b.getBitrate();

            if (compact) {
                int aOpus = (af == MediaFormat.WEBMA_OPUS || am.contains("opus") || am.contains("webm")) ? 0 : 1;
                int bOpus = (bf == MediaFormat.WEBMA_OPUS || bm.contains("opus") || bm.contains("webm")) ? 0 : 1;
                if (aOpus != bOpus) return Integer.compare(aOpus, bOpus);
                return Integer.compare(Math.abs(aRate - 70), Math.abs(bRate - 70));
            } else {
                int aM4a = (af == MediaFormat.M4A || am.contains("mp4") || am.contains("m4a")) ? 0 : 1;
                int bM4a = (bf == MediaFormat.M4A || bm.contains("mp4") || bm.contains("m4a")) ? 0 : 1;
                if (aM4a != bM4a) return Integer.compare(aM4a, bM4a);
                return Integer.compare(bRate, aRate);
            }
        });

        AudioStream chosen = candidates.get(0);
        MediaFormat fmt = chosen.getFormat();
        String mime = (fmt != null && fmt.getMimeType() != null && !fmt.getMimeType().isEmpty())
                ? fmt.getMimeType()
                : "audio/mp4";
        String ext = (fmt != null && fmt.getSuffix() != null && !fmt.getSuffix().isEmpty())
                ? fmt.getSuffix()
                : ((mime.contains("webm") || mime.contains("opus")) ? "webm" : "m4a");
        if ("mp4".equalsIgnoreCase(ext)) ext = "m4a";
        return new StreamPick(chosen.getContent(), mime, ext);
    }

    private long probeContentLength(OkHttpClient client, String url) {
        Request req = new Request.Builder()
                .url(url)
                .get()
                .header("User-Agent", OkHttpDownloader.DEFAULT_USER_AGENT)
                .header("Range", "bytes=0-0")
                .build();
        try (Response resp = client.newCall(req).execute()) {
            String cr = resp.header("Content-Range");
            if (cr != null) {
                int slash = cr.lastIndexOf('/');
                if (slash >= 0 && slash + 1 < cr.length()) {
                    String totalStr = cr.substring(slash + 1).trim();
                    if (!"*".equals(totalStr)) {
                        return Long.parseLong(totalStr);
                    }
                }
            }
            String cl = resp.header("Content-Length");
            if (cl != null && resp.code() == 200) {
                return Long.parseLong(cl.trim());
            }
        } catch (Exception ignored) {
        }
        return -1L;
    }

    private void emitDownloadProgress(String reqId, long received, long total) {
        double progress = total > 0 ? Math.min(1.0, (double) received / total) : -1.0;
        String pJs = "window.__gkNative && window.__gkNative.onDownloadProgress("
                + JSONObject.quote(reqId) + ", " + progress + ", " + received + ", " + total + ");";
        evalJs(pJs);
    }

    private long downloadDirect(OkHttpClient client, String url, File partFile, String reqId, long knownTotal) throws IOException {
        Request req = new Request.Builder()
                .url(url)
                .get()
                .header("User-Agent", OkHttpDownloader.DEFAULT_USER_AGENT)
                .build();
        try (Response resp = client.newCall(req).execute()) {
            if (!resp.isSuccessful() || resp.body() == null) {
                throw new IOException("Audio download HTTP " + resp.code());
            }
            long total = resp.body().contentLength();
            if (total <= 0) total = knownTotal;

            long received = 0;
            long lastEmit = 0;
            try (InputStream is = resp.body().byteStream();
                 FileOutputStream fos = new FileOutputStream(partFile, false)) {
                byte[] buf = new byte[32 * 1024];
                int n;
                while ((n = is.read(buf)) != -1) {
                    fos.write(buf, 0, n);
                    received += n;
                    long now = System.currentTimeMillis();
                    if (now - lastEmit >= 160) {
                        lastEmit = now;
                        emitDownloadProgress(reqId, received, total);
                    }
                }
                fos.flush();
            }
            emitDownloadProgress(reqId, received, total > 0 ? total : received);
            return received;
        }
    }

    private long downloadChunked(OkHttpClient client, String url, File partFile, String reqId, long total) throws IOException {
        long received = 0;
        long lastEmit = 0;
        try (FileOutputStream fos = new FileOutputStream(partFile, false)) {
            byte[] buf = new byte[32 * 1024];
            while (received < total) {
                long end = Math.min(total - 1, received + RANGE_CHUNK_BYTES - 1);
                IOException lastErr = null;
                boolean chunkOk = false;

                for (int attempt = 0; attempt < MAX_CHUNK_RETRIES; attempt++) {
                    long start = received;
                    Request req = new Request.Builder()
                            .url(url)
                            .get()
                            .header("User-Agent", OkHttpDownloader.DEFAULT_USER_AGENT)
                            .header("Range", "bytes=" + start + "-" + end)
                            .build();
                    try (Response resp = client.newCall(req).execute()) {
                        int code = resp.code();
                        ResponseBody body = resp.body();
                        if ((code != 206 && code != 200) || body == null) {
                            throw new IOException("Chunk HTTP " + code);
                        }
                        if (code == 200 && start > 0) {
                            throw new IOException("Server ignored Range header");
                        }
                        long expected = end - start + 1;
                        long chunkGot = 0;
                        try (InputStream is = body.byteStream()) {
                            int n;
                            while ((n = is.read(buf)) != -1) {
                                fos.write(buf, 0, n);
                                received += n;
                                chunkGot += n;
                                long now = System.currentTimeMillis();
                                if (now - lastEmit >= 160) {
                                    lastEmit = now;
                                    emitDownloadProgress(reqId, received, total);
                                }
                            }
                        }
                        if (chunkGot > 0 && (code == 200 || received >= total || chunkGot >= expected)) {
                            chunkOk = true;
                            break;
                        }
                        if (chunkGot == 0) {
                            throw new IOException("Empty audio chunk");
                        }
                        // Partial chunk progress was written; continue from updated received offset.
                        lastErr = new IOException("Incomplete chunk, resuming");
                    } catch (IOException e) {
                        lastErr = e;
                        try {
                            Thread.sleep(250L * (attempt + 1));
                        } catch (InterruptedException ie) {
                            Thread.currentThread().interrupt();
                            throw new IOException("Download interrupted", ie);
                        }
                    }
                }
                if (!chunkOk) {
                    throw lastErr != null ? lastErr : new IOException("Audio chunk download failed");
                }
            }
            fos.flush();
        }
        emitDownloadProgress(reqId, received, total);
        return received;
    }

    @JavascriptInterface
    public void resolveAudioUrl(final String reqId, final String videoId, final boolean compact) {
        executor.execute(() -> {
            JSONObject result = new JSONObject();
            try {
                if (videoId == null || !videoId.matches("^[\\w-]{6,20}$")) {
                    result.put("ok", false);
                    result.put("error", "Invalid video ID");
                } else {
                    StreamPick pick = pickAudioStream(videoId, compact);
                    result.put("ok", true);
                    result.put("url", pick.url);
                    result.put("mime", pick.mime);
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
            File partFile = null;
            try {
                if (videoId == null || !videoId.matches("^[\\w-]{6,20}$")) {
                    throw new IllegalArgumentException("Invalid video ID");
                }
                StreamPick pick = pickAudioStream(videoId, compact);
                File finalFile = new File(downloadsDir, videoId + "." + pick.ext);
                partFile = new File(downloadsDir, videoId + "." + pick.ext + ".part");

                OkHttpClient client = downloader.getClient();
                long total = probeContentLength(client, pick.url);
                long received;

                if (total > RANGE_CHUNK_BYTES) {
                    try {
                        received = downloadChunked(client, pick.url, partFile, reqId, total);
                    } catch (IOException chunkErr) {
                        received = downloadDirect(client, pick.url, partFile, reqId, total);
                    }
                } else {
                    received = downloadDirect(client, pick.url, partFile, reqId, total);
                }

                if (received <= 0) {
                    throw new IOException("Downloaded audio was empty.");
                }
                if (finalFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    finalFile.delete();
                }
                if (!partFile.renameTo(finalFile)) {
                    throw new IOException("Could not save downloaded audio file.");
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

    private static JSONObject pickBengaliTrackJson(JSONArray tracks) {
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

    private static SubtitlesStream pickBengaliSubtitle(List<SubtitlesStream> subs) {
        if (subs == null || subs.isEmpty()) return null;
        SubtitlesStream firstBn = null;
        for (SubtitlesStream sub : subs) {
            if (sub == null) continue;
            String tag = sub.getLanguageTag();
            if (tag == null) continue;
            if (tag.toLowerCase().startsWith("bn")) {
                if (!sub.isAutoGenerated()) {
                    return sub;
                }
                if (firstBn == null) firstBn = sub;
            }
        }
        return firstBn;
    }

    private static String replaceFmt(String baseUrl, String fmt) {
        Matcher m = FMT_PATTERN.matcher(baseUrl);
        if (m.find()) return m.replaceFirst("fmt=" + fmt);
        return baseUrl + (baseUrl.contains("?") ? "&" : "?") + "fmt=" + fmt;
    }

    private String fetchSubtitleBody(String baseUrl) {
        String body = downloader.fetchText(replaceFmt(baseUrl, "vtt"), OkHttpDownloader.DEFAULT_USER_AGENT, true);
        if (body != null && !body.trim().isEmpty()) return body;
        body = downloader.fetchText(replaceFmt(baseUrl, "srv1"), OkHttpDownloader.DEFAULT_USER_AGENT, true);
        if (body != null && !body.trim().isEmpty()) return body;
        body = downloader.fetchText(replaceFmt(baseUrl, "json3"), OkHttpDownloader.DEFAULT_USER_AGENT, true);
        if (body != null && !body.trim().isEmpty()) return body;
        body = downloader.fetchText(baseUrl, OkHttpDownloader.DEFAULT_USER_AGENT, true);
        return (body != null && !body.trim().isEmpty()) ? body : null;
    }

    @JavascriptInterface
    public void probeCaption(final String reqId, final String videoId) {
        executor.execute(() -> {
            String out = "null";
            try {
                if (videoId != null && videoId.matches("^[\\w-]{6,20}$")) {
                    // Lightweight check matching CaptionProbe.kt
                    String html = downloader.fetchText(
                            "https://www.youtube.com/watch?v=" + videoId + "&hl=en",
                            OkHttpDownloader.DEFAULT_USER_AGENT,
                            true
                    );
                    if (html != null && html.contains("\"videoDetails\"")
                            && !html.contains("\"LOGIN_REQUIRED\"")
                            && !html.toLowerCase().contains("not a bot")) {
                        String arr = extractCaptionTracksJson(html);
                        if (arr == null) {
                            out = "false";
                        } else {
                            JSONArray tracks = new JSONArray(arr);
                            out = pickBengaliTrackJson(tracks) != null ? "true" : "false";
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

                if (videoId != null && videoId.matches("^[\\w-]{6,20}$")) {
                    // 1) Primary: NewPipeExtractor (same backend as source Android repository)
                    try {
                        StreamExtractor extractor = openYouTubeExtractor(videoId);
                        SubtitlesStream picked = pickBengaliSubtitle(extractor.getSubtitles(MediaFormat.VTT));
                        if (picked == null) {
                            picked = pickBengaliSubtitle(extractor.getSubtitles(MediaFormat.SRT));
                        }
                        if (picked == null) {
                            picked = pickBengaliSubtitle(extractor.getSubtitles(MediaFormat.TTML));
                        }
                        if (picked != null && picked.getContent() != null && !picked.getContent().isEmpty()) {
                            String body = fetchSubtitleBody(picked.getContent());
                            if (body != null) {
                                String lang = picked.getLanguageTag();
                                if (picked.isAutoGenerated()) {
                                    lang = lang + " (auto)";
                                }
                                result.put("vtt", body);
                                result.put("lang", lang);
                                result.put("hasBengali", true);
                                result.put("source", "youtube");
                            }
                        }
                    } catch (Exception ignored) {
                        // Fall through to watch-page fallback below
                    }

                    // 2) Fallback: watch-page captionTracks JSON parse
                    if (!result.optBoolean("hasBengali", false)) {
                        String html = downloader.fetchText(
                                "https://www.youtube.com/watch?v=" + videoId + "&hl=en",
                                OkHttpDownloader.DEFAULT_USER_AGENT,
                                true
                        );
                        if (html != null) {
                            String arr = extractCaptionTracksJson(html);
                            if (arr != null) {
                                JSONObject pick = pickBengaliTrackJson(new JSONArray(arr));
                                if (pick != null) {
                                    String baseUrl = pick.optString("baseUrl", "");
                                    if (!baseUrl.isEmpty()) {
                                        String body = fetchSubtitleBody(baseUrl);
                                        if (body != null) {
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
