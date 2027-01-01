package uk.plexpoint.rivalraiders;

import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsService;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.ScreenOrientation;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;
import com.google.androidbrowserhelper.trusted.ManageDataLauncherActivity;
import com.google.androidbrowserhelper.trusted.SessionStore;
import com.google.androidbrowserhelper.trusted.SharedPreferencesTokenStore;
import com.google.androidbrowserhelper.trusted.TwaProviderPicker;
import com.google.androidbrowserhelper.trusted.TwaSharedPreferencesManager;

/** Keep the AndroidX session alive while the browser is in front of the launcher. */
final class GameSession extends CustomTabsServiceConnection {
    private final GameActivity activity;
    private final Uri origin;
    private final String channelId = java.util.UUID.randomUUID().toString();
    private final Handler timer = new Handler(Looper.getMainLooper());
    private CustomTabsSession session;
    private GameSound audio;
    private boolean bound, closed, validated, loaded, requested, hidden, launched;

    GameSession(GameActivity activity) {
        this.activity = activity;
        origin = Uri.parse(activity.getString(R.string.game_url)).buildUpon().path("").build();
    }

    boolean connect() {
        var pm = activity.getPackageManager();
        var action = TwaProviderPicker.pickProvider(pm);
        String provider = action.launchMode == TwaProviderPicker.LaunchMode.TRUSTED_WEB_ACTIVITY
                ? action.provider : null;
        // Chrome implements both immersive TWA and the origin-validated message channel.
        var chrome = new Intent(CustomTabsService.ACTION_CUSTOM_TABS_CONNECTION)
                .setPackage("com.android.chrome").addCategory(CustomTabsService.TRUSTED_WEB_ACTIVITY_CATEGORY);
        if (pm.resolveService(chrome, 0) != null) provider = chrome.getPackage();
        if (provider == null) return false;
        bound = CustomTabsClient.bindCustomTabsServicePreservePriority(activity, provider, this);
        if (bound && !launched) timer.postDelayed(this::fallback, 4000);
        return bound;
    }

    @Override public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
        if (closed || launched || activity.isFinishing()) return;
        timer.removeCallbacksAndMessages(null);
        try {
            client.warmup(0);
            session = client.newSession(callbacks, SessionStore.makeSessionId(activity.getTaskId()));
            if (session == null) { fallback(); return; }
            var pm = activity.getPackageManager();
            var provider = name.getPackageName();
            new SharedPreferencesTokenStore(activity).setVerifiedProvider(provider, pm);
            new TwaSharedPreferencesManager(activity).writeLastLaunchedProviderPackageName(provider);
            ManageDataLauncherActivity.addSiteSettingsShortcut(activity, provider);
            session.validateRelationship(CustomTabsService.RELATION_USE_AS_ORIGIN, origin, null);
            var game = Uri.parse(activity.getString(R.string.game_url)).buildUpon().fragment("rr-android=" + channelId).build();
            var intent = new TrustedWebActivityIntentBuilder(game)
                    .setDisplayMode(activity.gameDisplay())
                    .setScreenOrientation(ScreenOrientation.LANDSCAPE)
                    .build(session);
            intent.launchTrustedWebActivity(activity);
            launched = true;
        } catch (RuntimeException unavailable) {
            fallback();
        }
    }

    private void fallback() {
        if (closed || launched) return;
        close();
        if (!activity.isFinishing()) activity.launchStandard();
    }

    private boolean sameOrigin(Uri site) {
        return site != null && "https".equals(site.getScheme()) && origin.getHost().equals(site.getHost())
                && (site.getPort() == -1 || site.getPort() == 443) && site.getUserInfo() == null;
    }

    private void requestChannel() {
        if (closed || session == null || !validated || !loaded || requested) return;
        requested = true;
        session.requestPostMessageChannel(origin, origin, new Bundle());
    }

    private final CustomTabsCallback callbacks = new CustomTabsCallback() {
        @Override public void onRelationshipValidationResult(int relation, Uri site, boolean valid, Bundle extras) {
            if (closed || relation != CustomTabsService.RELATION_USE_AS_ORIGIN || !sameOrigin(site)) return;
            validated = valid;
            if (!valid) resetAudio();
            else requestChannel();
        }

        @Override public void onNavigationEvent(int event, Bundle extras) {
            if (closed) return;
            if (event == NAVIGATION_STARTED) {
                loaded = false;
                resetAudio();
            } else if (event == NAVIGATION_FINISHED) {
                loaded = true;
                requestChannel();
            } else if (event == TAB_HIDDEN) {
                hidden = true;
                if (audio != null) audio.pause();
            } else if (event == TAB_SHOWN) {
                hidden = false;
            }
        }

        @Override public void onMessageChannelReady(Bundle extras) {
            if (closed || !requested || !validated || !loaded || audio != null) return;
            audio = new GameSound(activity.getApplicationContext(), msg -> {
                if (!closed && session != null)
                    session.postMessage("rr-audio-1".equals(msg) ? msg + ":" + channelId : msg, null);
            });
        }

        @Override public void onPostMessage(String message, Bundle extras) {
            String sender = extras == null ? null : extras.getString("androidx.browser.customtabs.POST_MESSAGE_ORIGIN");
            if (sender != null && !sameOrigin(Uri.parse(sender))) return;
            if (!closed && !hidden && validated && loaded && audio != null) audio.message(message);
        }
    };

    private void resetAudio() {
        requested = false;
        if (audio != null) audio.close();
        audio = null;
    }

    @Override public void onServiceDisconnected(ComponentName name) {
        if (launched) close();
        else fallback();
    }

    boolean launched() { return launched; }

    void close() {
        closed = true;
        timer.removeCallbacksAndMessages(null);
        resetAudio();
        if (bound) activity.unbindService(this);
        bound = false;
        session = null;
    }
}
