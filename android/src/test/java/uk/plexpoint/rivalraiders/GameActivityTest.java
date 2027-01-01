package uk.plexpoint.rivalraiders;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;
import android.content.Intent;
import android.net.Uri;
import android.app.AlertDialog;
import android.content.ComponentName;
import android.content.IntentFilter;
import android.os.Bundle;
import android.os.Looper;
import androidx.browser.customtabs.CustomTabsService;
import androidx.browser.customtabs.CustomTabsSessionToken;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;
import androidx.browser.trusted.TrustedWebActivityDisplayMode;
import androidx.browser.trusted.ScreenOrientation;
import com.google.androidbrowserhelper.trusted.ManageDataLauncherActivity;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.shadows.ShadowAlertDialog;
import java.util.List;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = {34, 35, 36}, shadows = GameActivityTest.StrictPackageManager.class)
public class GameActivityTest {
    // Android rejects updates to undeclared components. Robolectric normally accepts them.
    @org.robolectric.annotation.Implements(className = "android.app.ApplicationPackageManager",
            isInAndroidSdk = false)
    public static class StrictPackageManager extends org.robolectric.shadows.ShadowApplicationPackageManager {
        @Override @org.robolectric.annotation.Implementation
        protected void setComponentEnabledSetting(ComponentName name, int state, int flags) {
            if (name.getClassName().equals(ManageDataLauncherActivity.class.getName())) {
                try {
                    RuntimeEnvironment.getApplication().getPackageManager()
                            .getActivityInfo(name, android.content.pm.PackageManager.MATCH_DISABLED_COMPONENTS);
                } catch (android.content.pm.PackageManager.NameNotFoundException absent) {
                    throw new IllegalArgumentException("Undeclared site settings activity", absent);
                }
            }
            super.setComponentEnabledSetting(name, state, flags);
        }
    }
    @org.junit.Before public void installBrowser() {
        var pm = shadowOf(RuntimeEnvironment.getApplication().getPackageManager());
        var pkg = new android.content.pm.PackageInfo();
        pkg.packageName = "example.browser";
        pkg.applicationInfo = new android.content.pm.ApplicationInfo();
        pkg.applicationInfo.packageName = pkg.packageName;
        pkg.signingInfo = new android.content.pm.SigningInfo();
        shadowOf(pkg.signingInfo).setSignatures(new android.content.pm.Signature[] {
                new android.content.pm.Signature(new byte[]{1, 2, 3})
        });
        pm.installPackage(pkg);
        var browser = new ComponentName("example.browser", "example.browser.Main");
        pm.addActivityIfNotPresent(browser);
        var filter = new IntentFilter(Intent.ACTION_VIEW);
        filter.addCategory(Intent.CATEGORY_DEFAULT);
        filter.addCategory(Intent.CATEGORY_BROWSABLE);
        filter.addDataScheme("https");
        filter.addDataScheme("http");
        pm.addIntentFilterForActivity(browser, filter);
    }
    @Test public void launcherReachesGameWithoutRestarting() {
        Intent start = new Intent(Intent.ACTION_MAIN)
                .addCategory(Intent.CATEGORY_LAUNCHER)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
                .setData(Uri.parse("https://unrelated.invalid/"));
        try (var controller = Robolectric.buildActivity(GameActivity.class, start)) {
            GameActivity activity = controller.create().get();
            shadowOf(Looper.getMainLooper()).idle();
            Intent next = shadowOf(activity).getNextStartedActivity();
            assertNotNull(next);
            assertEquals(Intent.ACTION_VIEW, next.getAction());
            assertEquals("https://rivalraiders.plexpoint.uk/", next.getData().buildUpon().fragment(null).build().toString());
        }
    }
    @Test public void missingTaskFlagRestartsOnlyOnce() {
        Intent retry;
        try (var first = Robolectric.buildActivity(GameActivity.class, new Intent(Intent.ACTION_MAIN))) {
            GameActivity activity = first.create().get();
            retry = shadowOf(activity).getNextStartedActivity();
            assertNotNull(retry);
            assertEquals(GameActivity.class.getName(), retry.getComponent().getClassName());
            assertTrue((retry.getFlags() & Intent.FLAG_ACTIVITY_NEW_TASK) != 0);
            assertTrue(activity.isFinishing());
        }
        try (var second = Robolectric.buildActivity(GameActivity.class, retry)) {
            GameActivity activity = second.create().get();
            shadowOf(Looper.getMainLooper()).idle();
            Intent next = shadowOf(activity).getNextStartedActivity();
            assertNotNull(next);
            assertEquals(Intent.ACTION_VIEW, next.getAction());
            assertEquals("https://rivalraiders.plexpoint.uk/", next.getData().buildUpon().fragment(null).build().toString());
        }
    }

    public static class BrowserService extends CustomTabsService {
        @Override protected boolean warmup(long flags) { return true; }
        @Override protected boolean newSession(CustomTabsSessionToken token) { return true; }
        @Override protected boolean mayLaunchUrl(CustomTabsSessionToken t, Uri u, Bundle b, List<Bundle> urls) { return true; }
        @Override protected Bundle extraCommand(String name, Bundle args) { return null; }
        @Override protected boolean updateVisuals(CustomTabsSessionToken t, Bundle b) { return false; }
        CustomTabsSessionToken connection;
        Uri target;
        final List<String> messages = new java.util.ArrayList<>();
        @Override protected boolean requestPostMessageChannel(CustomTabsSessionToken t, Uri u) { return false; }
        @Override protected boolean requestPostMessageChannel(CustomTabsSessionToken t, Uri u, Uri to, Bundle extras) {
            assertEquals(u, to);
            target = to;
            return true;
        }
        @Override protected int postMessage(CustomTabsSessionToken t, String message, Bundle b) {
            messages.add(message); return 0;
        }
        @Override protected boolean validateRelationship(CustomTabsSessionToken t, int relation, Uri u, Bundle b) {
            assertEquals(RELATION_USE_AS_ORIGIN, relation);
            connection = t;
            return true;
        }
        @Override protected boolean receiveFile(CustomTabsSessionToken t, Uri u, int purpose, Bundle b) { return false; }
    }

    private BrowserService service;
    private void installTwaService() {
        var app = RuntimeEnvironment.getApplication();
        var pm = shadowOf(app.getPackageManager());
        var name = new ComponentName("example.browser", "example.browser.Service");
        pm.addServiceIfNotPresent(name);
        var filter = new IntentFilter(CustomTabsService.ACTION_CUSTOM_TABS_CONNECTION);
        filter.addCategory(CustomTabsService.TRUSTED_WEB_ACTIVITY_CATEGORY);
        filter.addCategory("androidx.browser.trusted.category.LaunchSiteSettings");
        pm.addIntentFilterForService(name, filter);
        service = Robolectric.setupService(BrowserService.class);
        shadowOf(app).setComponentNameAndServiceForBindService(name,
                service.onBind(new Intent(CustomTabsService.ACTION_CUSTOM_TABS_CONNECTION)));
    }

    @Test public void connectedBrowserGetsImmersiveGameAndSiteSettings() throws Exception {
        installTwaService();
        Intent start = new Intent(Intent.ACTION_MAIN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try (var controller = Robolectric.buildActivity(GameActivity.class, start)) {
            var activity = controller.create().get();
            shadowOf(Looper.getMainLooper()).idle();
            assertNull(ShadowAlertDialog.getLatestAlertDialog());
            var next = shadowOf(activity).getNextStartedActivity();
            assertNotNull(next);
            assertEquals(Intent.ACTION_VIEW, next.getAction());
            assertEquals("https://rivalraiders.plexpoint.uk/", next.getData().buildUpon().fragment(null).build().toString());
            assertTrue(next.getData().getFragment().matches("rr-android=[a-f0-9-]{36}"));
            assertEquals("example.browser", next.getPackage());
            for (var entry : org.robolectric.shadows.ShadowLog.getLogsForTag("TwaLauncher")) {
                if (entry.throwable != null) throw new AssertionError(entry.throwable);
            }
            var display = TrustedWebActivityDisplayMode.fromBundle(
                    next.getBundleExtra(TrustedWebActivityIntentBuilder.EXTRA_DISPLAY_MODE));
            assertTrue(display instanceof TrustedWebActivityDisplayMode.ImmersiveMode);
            assertTrue(((TrustedWebActivityDisplayMode.ImmersiveMode) display).isSticky());
            assertEquals(ScreenOrientation.LANDSCAPE,
                    next.getIntExtra(TrustedWebActivityIntentBuilder.EXTRA_SCREEN_ORIENTATION, -1));
            var info = activity.getPackageManager().getActivityInfo(
                    new ComponentName(activity, ManageDataLauncherActivity.class),
                    android.content.pm.PackageManager.GET_META_DATA);
            assertFalse(info.exported);
            assertEquals("https://rivalraiders.plexpoint.uk/", info.metaData.getString("android.support.customtabs.trusted.MANAGE_SPACE_URL"));
        }
    }

    @Test public void verifiedSessionPlaysInAndroidAndStopsOnSilence() {
        installTwaService();
        var start = new Intent(Intent.ACTION_MAIN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try (var controller = Robolectric.buildActivity(GameActivity.class, start)) {
            var activity = controller.create().get();
            var loop = shadowOf(Looper.getMainLooper());
            loop.idle();
            var launch = shadowOf(activity).getNextStartedActivity();
            var callback = service.connection.getCallback();
            var relation = CustomTabsService.RELATION_USE_AS_ORIGIN;
            callback.onNavigationEvent(androidx.browser.customtabs.CustomTabsCallback.NAVIGATION_FINISHED, null);
            callback.onRelationshipValidationResult(relation, Uri.parse("https://other.invalid"), true, null);
            loop.idle();
            assertNull(service.target);
            callback.onRelationshipValidationResult(relation, Uri.parse("https://rivalraiders.plexpoint.uk/"), true, null);
            loop.idle();
            assertEquals("https://rivalraiders.plexpoint.uk", service.target.toString());
            var score = org.robolectric.shadows.util.DataSource.toDataSource(
                    "android.resource://" + activity.getPackageName() + "/" + R.raw.score);
            org.robolectric.shadows.ShadowMediaPlayer.addMediaInfo(score,
                    new org.robolectric.shadows.ShadowMediaPlayer.MediaInfo(44650, 0));
            callback.onMessageChannelReady(null);
            loop.idle();
            GameSession session = org.robolectric.util.ReflectionHelpers.getField(activity, "game");
            GameSound audio = org.robolectric.util.ReflectionHelpers.getField(session, "audio");
            android.media.SoundPool pool = org.robolectric.util.ReflectionHelpers.getField(audio, "pool");
            android.media.MediaPlayer music = org.robolectric.util.ReflectionHelpers.getField(audio, "music");
            assertNotNull(pool);
            int[] clips = {R.raw.chip,R.raw.chop,R.raw.click,R.raw.complete,R.raw.gems,R.raw.gold,
                    R.raw.iron,R.raw.place,R.raw.raidblast,R.raw.raidshot,R.raw.raidslam,R.raw.reward,
                    R.raw.snip,R.raw.stone,R.raw.wheat,R.raw.wood};
            for (int clip : clips) shadowOf(pool).notifyResourceLoaded(clip, true);
            loop.idle();
            assertEquals("rr-audio-1:" + launch.getData().getFragment().split("=")[1], service.messages.get(0));
            callback.onPostMessage("mix 1 200 100", null);
            var foreign = new Bundle();
            foreign.putString("androidx.browser.customtabs.POST_MESSAGE_ORIGIN", "https://other.invalid");
            callback.onPostMessage("mix 1 100 100", foreign);
            loop.idle();
            assertFalse(music.isPlaying());
            callback.onPostMessage("mix 1 50 75", null);
            callback.onPostMessage("cue gold 0", null);
            loop.idle();
            assertEquals("rr-mix-ok", service.messages.get(1));
            assertTrue(music.isPlaying());
            assertEquals(.36f, shadowOf(music).getLeftVolume(), .001f);
            assertTrue(shadowOf(pool).wasResourcePlayed(R.raw.gold));
            callback.onPostMessage("mix 1 0 0", null);
            callback.onPostMessage("cue wood 0", null);
            loop.idle();
            assertFalse(music.isPlaying());
            assertFalse(shadowOf(pool).wasResourcePlayed(R.raw.wood));
            callback.onPostMessage("mix 1 75 75", null);
            loop.idleFor(java.time.Duration.ofSeconds(4));
            assertFalse(music.isPlaying());
        }
    }
    @Test public void blockedServiceOffersBrowserWithoutLeakingIntentData() {
        installTwaService();
        shadowOf(RuntimeEnvironment.getApplication()).setThrowInBindService(new SecurityException("blocked"));
        Intent start = new Intent(Intent.ACTION_MAIN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                .setData(Uri.parse("https://unrelated.invalid/"));
        try (var controller = Robolectric.buildActivity(GameActivity.class, start)) {
            var activity = controller.create().get();
            var dialog = ShadowAlertDialog.getLatestAlertDialog();
            assertNotNull(dialog);
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).performClick();
            shadowOf(Looper.getMainLooper()).idle();
            var next = shadowOf(activity).getNextStartedActivity();
            assertEquals(Intent.ACTION_VIEW, next.getAction());
            assertEquals("https://rivalraiders.plexpoint.uk/", next.getData().buildUpon().fragment(null).build().toString());
            assertNull(next.getPackage());
            assertTrue(activity.isFinishing());
        }
    }
}
