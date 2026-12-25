package app.gollokothon;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import java.lang.ref.WeakReference;

public class MainActivity extends BridgeActivity {
    private static WeakReference<MainActivity> instanceRef = new WeakReference<>(null);
    private volatile boolean playbackActive = false;
    private boolean bridgeRegistered = false;
    private boolean notificationPrompted = false;
    private OnBackPressedCallback backCallback;

    public static void dispatchMediaAction(final String action, final long arg) {
        MainActivity act = instanceRef.get();
        if (act == null || act.getBridge() == null || act.getBridge().getWebView() == null) return;
        act.runOnUiThread(() -> {
            try {
                String script = arg >= 0
                        ? "window.__gkMediaAction && window.__gkMediaAction('" + action + "', " + arg + ");"
                        : "window.__gkMediaAction && window.__gkMediaAction('" + action + "');";
                act.getBridge().getWebView().evaluateJavascript(script, null);
            } catch (Exception ignored) {
            }
        });
    }

    public void setPlaybackActive(boolean active) {
        this.playbackActive = active;
    }

    public void requestNotificationPermissionOnce() {
        if (notificationPrompted) return;
        notificationPrompted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                        this,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        9021
                );
            }
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        instanceRef = new WeakReference<>(this);

        backCallback = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    finishOrBackground();
                    return;
                }
                getBridge().getWebView().evaluateJavascript(
                        "window.__gkHandleBack ? window.__gkHandleBack() : 'exit'",
                        value -> {
                            if ("\"handled\"".equals(value)) {
                                return;
                            }
                            finishOrBackground();
                        }
                );
            }
        };
        getOnBackPressedDispatcher().addCallback(this, backCallback);
    }

    private void finishOrBackground() {
        if (playbackActive) {
            moveTaskToBack(true);
            return;
        }
        if (backCallback != null) {
            backCallback.setEnabled(false);
            getOnBackPressedDispatcher().onBackPressed();
            backCallback.setEnabled(true);
        } else {
            finish();
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        instanceRef = new WeakReference<>(this);
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setBackgroundColor(Color.parseColor("#111118"));
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            if (!bridgeRegistered) {
                webView.addJavascriptInterface(new GolpokothonNativeBridge(this, webView), "GolpokothonNative");
                bridgeRegistered = true;
            }
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        // Keep WebView timers and audio alive while a story is actively playing in the background
        if (playbackActive && getBridge() != null && getBridge().getWebView() != null) {
            try {
                getBridge().getWebView().onResume();
                getBridge().getWebView().resumeTimers();
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public void onDestroy() {
        if (instanceRef.get() == this) {
            instanceRef.clear();
        }
        super.onDestroy();
    }
}
