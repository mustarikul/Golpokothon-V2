package app.gollokothon;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class PlaybackKeepAliveService extends Service {
    public static final String CHANNEL_ID = "golpokothon_playback";
    public static final int NOTIFICATION_ID = 4108;

    public static final String ACTION_UPDATE = "app.gollokothon.ACTION_UPDATE";
    public static final String ACTION_STOP = "app.gollokothon.ACTION_STOP";
    public static final String ACTION_MEDIA_PLAY = "app.gollokothon.ACTION_MEDIA_PLAY";
    public static final String ACTION_MEDIA_PAUSE = "app.gollokothon.ACTION_MEDIA_PAUSE";
    public static final String ACTION_MEDIA_PREV = "app.gollokothon.ACTION_MEDIA_PREV";
    public static final String ACTION_MEDIA_NEXT = "app.gollokothon.ACTION_MEDIA_NEXT";

    public static final String EXTRA_PLAYING = "playing";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_ARTIST = "artist";
    public static final String EXTRA_THUMB = "thumb";
    public static final String EXTRA_POS_MS = "positionMs";
    public static final String EXTRA_DUR_MS = "durationMs";
    public static final String EXTRA_HAS_PREV = "hasPrev";
    public static final String EXTRA_HAS_NEXT = "hasNext";

    private MediaSession mediaSession;
    private PowerManager.WakeLock wakeLock;
    private final ExecutorService thumbExecutor = Executors.newSingleThreadExecutor();

    private String lastThumbUrl = "";
    private Bitmap cachedArtwork = null;
    private boolean currentPlaying = false;
    private String currentTitle = "Golpokothon";
    private String currentArtist = "";
    private long currentPosMs = 0L;
    private long currentDurMs = 0L;
    private boolean hasPrev = false;
    private boolean hasNext = false;

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();

        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "golpokothon:playback");
            wakeLock.setReferenceCounted(false);
        }

        mediaSession = new MediaSession(this, "GolpokothonSession");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                MainActivity.dispatchMediaAction("play", -1);
            }

            @Override
            public void onPause() {
                MainActivity.dispatchMediaAction("pause", -1);
            }

            @Override
            public void onSkipToNext() {
                MainActivity.dispatchMediaAction("next", -1);
            }

            @Override
            public void onSkipToPrevious() {
                MainActivity.dispatchMediaAction("prev", -1);
            }

            @Override
            public void onSeekTo(long pos) {
                MainActivity.dispatchMediaAction("seekTo", pos);
            }

            @Override
            public void onStop() {
                MainActivity.dispatchMediaAction("stop", -1);
            }
        });
        mediaSession.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_NOT_STICKY;
        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            releaseWakeLock();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_MEDIA_PLAY.equals(action)) {
            MainActivity.dispatchMediaAction("play", -1);
            return START_STICKY;
        }
        if (ACTION_MEDIA_PAUSE.equals(action)) {
            MainActivity.dispatchMediaAction("pause", -1);
            return START_STICKY;
        }
        if (ACTION_MEDIA_PREV.equals(action)) {
            MainActivity.dispatchMediaAction("prev", -1);
            return START_STICKY;
        }
        if (ACTION_MEDIA_NEXT.equals(action)) {
            MainActivity.dispatchMediaAction("next", -1);
            return START_STICKY;
        }

        currentPlaying = intent.getBooleanExtra(EXTRA_PLAYING, false);
        String t = intent.getStringExtra(EXTRA_TITLE);
        String a = intent.getStringExtra(EXTRA_ARTIST);
        String thumb = intent.getStringExtra(EXTRA_THUMB);
        if (t != null && !t.isEmpty()) currentTitle = t;
        if (a != null) currentArtist = a;
        currentPosMs = intent.getLongExtra(EXTRA_POS_MS, 0L);
        currentDurMs = intent.getLongExtra(EXTRA_DUR_MS, 0L);
        hasPrev = intent.getBooleanExtra(EXTRA_HAS_PREV, false);
        hasNext = intent.getBooleanExtra(EXTRA_HAS_NEXT, false);

        if (thumb != null && !thumb.isEmpty() && !thumb.equals(lastThumbUrl)) {
            lastThumbUrl = thumb;
            fetchArtworkAsync(thumb);
        }

        if (currentPlaying) {
            acquireWakeLock();
        } else {
            releaseWakeLock();
        }

        updateSessionAndNotification();
        return START_STICKY;
    }

    private void fetchArtworkAsync(final String urlStr) {
        thumbExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0");
                if (conn.getResponseCode() == 200) {
                    try (InputStream is = conn.getInputStream()) {
                        Bitmap bmp = BitmapFactory.decodeStream(is);
                        if (bmp != null && urlStr.equals(lastThumbUrl)) {
                            cachedArtwork = bmp;
                            updateSessionAndNotification();
                        }
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void updateSessionAndNotification() {
        if (mediaSession == null) return;

        long actions = PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SEEK_TO
                | PlaybackState.ACTION_STOP;
        if (hasPrev) actions |= PlaybackState.ACTION_SKIP_TO_PREVIOUS;
        if (hasNext) actions |= PlaybackState.ACTION_SKIP_TO_NEXT;

        int stateCode = currentPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
        PlaybackState state = new PlaybackState.Builder()
                .setActions(actions)
                .setState(stateCode, currentPosMs, currentPlaying ? 1.0f : 0.0f)
                .build();
        mediaSession.setPlaybackState(state);

        MediaMetadata.Builder meta = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, currentDurMs);
        if (cachedArtwork != null) {
            meta.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, cachedArtwork);
            meta.putBitmap(MediaMetadata.METADATA_KEY_ART, cachedArtwork);
        }
        mediaSession.setMetadata(meta.build());

        Notification notification = buildNotification();
        try {
            if (currentPlaying) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(
                            NOTIFICATION_ID,
                            notification,
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                    );
                } else {
                    startForeground(NOTIFICATION_ID, notification);
                }
            } else {
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.notify(NOTIFICATION_ID, notification);
                }
                stopForeground(STOP_FOREGROUND_DETACH);
            }
        } catch (Exception ignored) {
        }
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
                this, 0, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        PendingIntent prevPi = serviceActionPi(1, ACTION_MEDIA_PREV);
        PendingIntent playPausePi = serviceActionPi(2, currentPlaying ? ACTION_MEDIA_PAUSE : ACTION_MEDIA_PLAY);
        PendingIntent nextPi = serviceActionPi(3, ACTION_MEDIA_NEXT);

        Notification.Builder nb = new Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(currentTitle)
                .setContentText(currentArtist)
                .setContentIntent(contentPi)
                .setOngoing(currentPlaying)
                .setShowWhen(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .addAction(new Notification.Action.Builder(
                        android.R.drawable.ic_media_previous, "Previous", prevPi).build())
                .addAction(new Notification.Action.Builder(
                        currentPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                        currentPlaying ? "Pause" : "Play",
                        playPausePi).build())
                .addAction(new Notification.Action.Builder(
                        android.R.drawable.ic_media_next, "Next", nextPi).build())
                .setStyle(new Notification.MediaStyle()
                        .setMediaSession(mediaSession.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));

        if (cachedArtwork != null) {
            nb.setLargeIcon(cachedArtwork);
        }

        return nb.build();
    }

    private PendingIntent serviceActionPi(int code, String action) {
        Intent i = new Intent(this, PlaybackKeepAliveService.class);
        i.setAction(action);
        return PendingIntent.getService(
                this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private void createChannel() {
        NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Audio playback",
                NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Controls for playing Bengali audio stories in the background");
        ch.setShowBadge(false);
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.createNotificationChannel(ch);
        }
    }

    private void acquireWakeLock() {
        try {
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(4 * 60 * 60 * 1000L);
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onDestroy() {
        releaseWakeLock();
        thumbExecutor.shutdownNow();
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
