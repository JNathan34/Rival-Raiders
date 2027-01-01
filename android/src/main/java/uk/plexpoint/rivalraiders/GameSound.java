package uk.plexpoint.rivalraiders;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.SoundPool;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The browser can select packaged game sounds, never files, URLs or Android settings. */
final class GameSound {
    private static final Pattern MIX = Pattern.compile("mix ([01]) ([0-9]{1,3}) ([0-9]{1,3})");
    private static final Pattern CUE = Pattern.compile("cue ([a-zA-Z]{1,12}) ([0-9]{1,5})");
    private final Handler clock = new Handler(Looper.getMainLooper());
    private final Map<String, Integer> sounds = new HashMap<>();
    private final Map<String, Long> last = new HashMap<>();
    private final Consumer<String> send;
    private SoundPool pool;
    private MediaPlayer music;
    private boolean active, ready;
    private int loaded, scheduled;
    private float effects;
    private final Runnable expire = this::pause;

    GameSound(Context context, Consumer<String> send) {
        this.send = send;
        AudioAttributes attrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
        try {
            music = MediaPlayer.create(context, R.raw.score, attrs, 0);
            if (music == null) return;
            music.setLooping(true);
            music.setOnErrorListener((player, what, extra) -> { close(); return true; });
            pool = new SoundPool.Builder().setMaxStreams(12).setAudioAttributes(attrs).build();
            pool.setOnLoadCompleteListener((source, id, status) -> {
                if (source != pool || status != 0) return;
                if (++loaded == sounds.size()) {
                    ready = true;
                    send.accept("rr-audio-1");
                }
            });
            int[] files = { R.raw.chip, R.raw.chop, R.raw.click, R.raw.complete,
                    R.raw.gems, R.raw.gold, R.raw.iron, R.raw.place, R.raw.raidblast,
                    R.raw.raidshot, R.raw.raidslam, R.raw.reward, R.raw.snip,
                    R.raw.stone, R.raw.wheat, R.raw.wood };
            String[] names = "chip chop click complete gems gold iron place raidBlast raidShot raidSlam reward snip stone wheat wood".split(" ");
            for (int i = 0; i < files.length; i++) sounds.put(names[i], pool.load(context, files[i], 1));
        } catch (RuntimeException unavailable) {
            close(); // The web mixer remains active unless we acknowledge the handshake.
        }
    }

    void message(String msg) {
        if (!ready || msg == null || msg.length() > 32) return;
        Matcher mix = MIX.matcher(msg);
        if (mix.matches()) {
            int score = Integer.parseInt(mix.group(2)), fx = Integer.parseInt(mix.group(3));
            if (score > 100 || fx > 100) return;
            try {
                if ("0".equals(mix.group(1))) {
                    pause();
                } else {
                    active = true;
                    effects = fx * .0086f;
                    music.setVolume(score * .0072f, score * .0072f);
                    if (score > 0 && !music.isPlaying()) music.start();
                    if (score == 0 && music.isPlaying()) music.pause();
                    clock.removeCallbacks(expire);
                    clock.postDelayed(expire, 3500);
                }
                send.accept("rr-mix-ok");
            } catch (IllegalStateException audioFailure) {
                close();
            }
            return;
        }
        if (!active || effects == 0 || scheduled >= 48) return;
        Matcher cue = CUE.matcher(msg);
        if (!cue.matches()) return;
        String name = cue.group(1);
        Integer sample = sounds.get(name);
        int delay = Integer.parseInt(cue.group(2));
        long now = SystemClock.uptimeMillis();
        if (sample == null || delay > 30000 || now + delay - last.getOrDefault(name, -100L) < 35) return;
        last.put(name, now + delay);
        scheduled++;
        clock.postDelayed(() -> {
            scheduled--;
            if (!active || effects == 0) return;
            float level = effects * ("click".equals(name) ? .30f : "place".equals(name) ? .60f : 1f);
            pool.play(sample, level, level, 1, 0, 1);
        }, delay);
    }

    void pause() {
        active = false;
        clock.removeCallbacksAndMessages(null);
        scheduled = 0;
        last.clear();
        if (pool != null) pool.autoPause();
        try {
            if (music != null && music.isPlaying()) music.pause();
        } catch (IllegalStateException failed) { close(); }
    }

    void close() {
        active = ready = false;
        clock.removeCallbacksAndMessages(null);
        if (music != null) music.release();
        if (pool != null) pool.release();
        music = null;
        pool = null;
    }
}
