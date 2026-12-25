package app.gollokothon;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import org.schabi.newpipe.extractor.downloader.Downloader;
import org.schabi.newpipe.extractor.downloader.Request;
import org.schabi.newpipe.extractor.downloader.Response;
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.RequestBody;
import okhttp3.ResponseBody;

/**
 * OkHttp-backed Downloader for NewPipeExtractor (matches the source Android app backend).
 */
public final class OkHttpDownloader extends Downloader {
    public static final String DEFAULT_USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0";
    public static final String YT_CONSENT_COOKIE = "SOCS=CAI; CONSENT=YES+1";

    private static volatile OkHttpDownloader instance;
    private final OkHttpClient client;

    private OkHttpDownloader() {
        this.client = new OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(25, TimeUnit.SECONDS)
                .writeTimeout(15, TimeUnit.SECONDS)
                .followRedirects(true)
                .followSslRedirects(true)
                .retryOnConnectionFailure(true)
                .build();
    }

    public static OkHttpDownloader getInstance() {
        if (instance == null) {
            synchronized (OkHttpDownloader.class) {
                if (instance == null) {
                    instance = new OkHttpDownloader();
                }
            }
        }
        return instance;
    }

    public OkHttpClient getClient() {
        return client;
    }

    @NonNull
    @Override
    public Response execute(@NonNull Request request) throws IOException, ReCaptchaException {
        final String httpMethod = request.httpMethod();
        final String url = request.url();
        final Map<String, List<String>> headers = request.headers();
        final byte[] dataToSend = request.dataToSend();

        RequestBody body = null;
        if (dataToSend != null) {
            String ct = "application/json; charset=utf-8";
            List<String> ctList = headers.get("Content-Type");
            if (ctList == null) ctList = headers.get("content-type");
            if (ctList != null && !ctList.isEmpty() && ctList.get(0) != null && !ctList.get(0).isEmpty()) {
                ct = ctList.get(0);
            }
            body = RequestBody.create(dataToSend, MediaType.parse(ct));
        } else if ("POST".equalsIgnoreCase(httpMethod) || "PUT".equalsIgnoreCase(httpMethod)) {
            body = RequestBody.create(new byte[0], null);
        }

        okhttp3.Request.Builder builder = new okhttp3.Request.Builder()
                .url(url)
                .method(httpMethod, body);

        boolean hasUserAgent = false;
        boolean hasCookie = false;
        for (Map.Entry<String, List<String>> entry : headers.entrySet()) {
            String key = entry.getKey();
            if (key == null) continue;
            // Let OkHttp manage gzip Accept-Encoding transparently.
            if ("Accept-Encoding".equalsIgnoreCase(key)) continue;
            if ("User-Agent".equalsIgnoreCase(key)) hasUserAgent = true;
            if ("Cookie".equalsIgnoreCase(key)) hasCookie = true;
            List<String> values = entry.getValue();
            if (values == null) continue;
            for (String value : values) {
                if (value != null) {
                    builder.addHeader(key, value);
                }
            }
        }

        if (!hasUserAgent) {
            builder.header("User-Agent", DEFAULT_USER_AGENT);
        }
        if (!hasCookie && url.contains("youtube.com")) {
            builder.header("Cookie", YT_CONSENT_COOKIE);
        }

        try (okhttp3.Response response = client.newCall(builder.build()).execute()) {
            if (response.code() == 429) {
                throw new ReCaptchaException("reCaptcha Challenge requested", url);
            }
            ResponseBody responseBody = response.body();
            String bodyStr = responseBody != null ? responseBody.string() : "";
            return new Response(
                    response.code(),
                    response.message(),
                    response.headers().toMultimap(),
                    bodyStr,
                    response.request().url().toString()
            );
        }
    }

    @Nullable
    public String fetchText(String url, @Nullable String userAgent, boolean withConsentCookie) {
        okhttp3.Request.Builder builder = new okhttp3.Request.Builder()
                .url(url)
                .get()
                .header("User-Agent", userAgent != null && !userAgent.isEmpty() ? userAgent : DEFAULT_USER_AGENT)
                .header("Accept-Language", "en-US,en;q=0.9");
        if (withConsentCookie) {
            builder.header("Cookie", YT_CONSENT_COOKIE);
        }
        try (okhttp3.Response response = client.newCall(builder.build()).execute()) {
            if (!response.isSuccessful() || response.body() == null) {
                return null;
            }
            return response.body().string();
        } catch (Exception ignored) {
            return null;
        }
    }
}
