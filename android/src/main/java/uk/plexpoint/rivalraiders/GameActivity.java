package uk.plexpoint.rivalraiders;

import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

public final class GameActivity extends LauncherActivity {
    private boolean restoringBrowser;

    @Override protected void onCreate(Bundle state) {
        restoringBrowser = state != null && state.getBoolean("rr_return");
        // Only launch the configured HTTPS game, even for explicit external intents.
        // Browser Helper restarts without NEW_TASK. Keep it across that restart.
        int taskFlag = getIntent().getFlags() & Intent.FLAG_ACTIVITY_NEW_TASK;
        setIntent(new Intent(Intent.ACTION_MAIN)
                .setClass(this, GameActivity.class)
                .addCategory(Intent.CATEGORY_LAUNCHER)
                .setFlags(taskFlag));
        super.onCreate(state);
    }

    private GameSession game;

    androidx.browser.trusted.TrustedWebActivityDisplayMode gameDisplay() {
        return getDisplayMode();
    }

    @Override protected void onRestart() {
        super.onRestart();
        if (game != null && game.launched()) finish();
    }

    @Override protected void onDestroy() {
        if (game != null) game.close();
        super.onDestroy();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (game != null && game.launched()) state.putBoolean("rr_return", true);
    }

    @Override protected boolean shouldLaunchImmediately() {
        if (restoringBrowser) { finish(); return false; }
        return true;
    }

    @Override protected void launchTwa() {
        game = new GameSession(this);
        try {
            if (!game.connect()) launchStandard();
        } catch (SecurityException blocked) {
            showLaunchError(blocked);
        } catch (RuntimeException unavailable) {
            game.close();
            launchStandard();
        }
    }

    void launchStandard() {
        try {
            super.launchTwa();
        } catch (IllegalArgumentException | IllegalStateException | SecurityException
                | ActivityNotFoundException failure) {
            showLaunchError(failure);
        }
    }

    private void showLaunchError(RuntimeException failure) {
            // The browser may already have opened before shortcut setup failed.
            if (isFinishing()) return;
            new AlertDialog.Builder(this)
                    .setTitle(getApplicationInfo().loadLabel(getPackageManager()))
                    .setMessage(getString(R.string.launch_error, failure.getClass().getSimpleName()))
                    .setPositiveButton(R.string.open_browser, (dialog, which) -> openInBrowser())
                    .setNegativeButton(android.R.string.cancel, (dialog, which) -> finish())
                    .setOnCancelListener(dialog -> finish())
                    .show();
    }

    private void openInBrowser() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.game_url)))
                    .addCategory(Intent.CATEGORY_BROWSABLE));
            finish();
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            new AlertDialog.Builder(this)
                    .setMessage(R.string.browser_error)
                    .setPositiveButton(android.R.string.ok, null)
                    .setOnDismissListener(dialog -> finish())
                    .show();
        }
    }
}
