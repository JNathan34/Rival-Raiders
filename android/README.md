# Rival Raiders for Android

The release package is uk.plexpoint.rivalraiders. It installs alongside the older uk.plexpoint.rivalraiders.debug test app. The release opens https://rivalraiders.plexpoint.uk/ in a landscape, sticky immersive Trusted Web Activity. Chrome is preferred for its verified message channel. The browser owns Google sign-in, cookies, navigation, safe areas and rendering. Other providers can fall back to standard browser behaviour.

## Phone check

Install the signed APK with current Chrome enabled. Launch it from the installer to identify the new copy. Expect a landscape game without a first-tap fullscreen transition after site verification. Android may show system controls temporarily, and Google sign-in can use its own window.

Sign in and open Settings → Audio. **Audio · Rival Raiders** indicates that Android has acknowledged the game mix. While music is audible, check Samsung’s individual app volume control. Compare against a separate browser playing sound. Check mute, backgrounding, reopening, notifications and Back. **Audio · Browser** means web playback is in use. Some browsers lack the required messaging support. A normal site visit and the PWA keep their browser audio and fullscreen handling.

## How the audio path works

The app requests a channel only after browser verification of the game origin. Both ends limit messages to the audio protocol. A random launch identifier in the URL fragment matches the browser-created port. There is no WebView, general JavaScript interface or transfer of account data. The site sends only mix levels, playback state and named cues. Native MediaPlayer and SoundPool use USAGE_GAME. A hidden tab, paused village or missing heartbeat stops playback. The browser takes over if acknowledgements stop. There is no background playback service.

The APK contains a rendered loop and effects from src/game-audio.js. The click and placement samples are Kenney CC0 recordings from the project audio collection. See the in-game credits on /about.html. Run node render-audio.cjs from android with the project dependencies and Chrome installed to regenerate samples when the score or cues change. Normal game updates remain web deployments.

## Build and verification

Use PowerShell 7, Android Studio’s JDK, SDK 36 and build tools 36.0.0. Set JAVA_HOME and ANDROID_HOME. From this directory run

    .\gradlew.bat assembleRelease testDebugUnitTest lintRelease
    node test-mobile.cjs
    .\Sign-Release.ps1

The signed output is build/outputs/apk/release/RivalRaiders-release.apk. Increment versionCode before each release. Preserve FLAG_ACTIVITY_NEW_TASK and ManageDataLauncherActivity. Google Browser Helper updates the site settings component on startup. Simulations cover Android 14, 15 and 16 with a mock browser and media stack. Actual One UI mixer behaviour requires hardware.

## Signing and domain

The release key lives outside the project under %LOCALAPPDATA%\RivalRaiders\Signing. The password file uses Windows DPAPI for this user on this PC. Keep an encrypted, offline backup of the keystore and a separately recoverable copy of its password in a password manager. Copying the DPAPI file alone will not recover it on another PC. Do not reinitialize the signing directory, upload signing files, print the password or commit private material.

The public association is in dist/.well-known/assetlinks.json. Preserve it on every web deployment. It grants handle_all_urls for fullscreen and use_as_origin for audio to the release certificate. Verify changes with the SDK apksigner verify --print-certs command and Prepare-AssetLinks.ps1 using only the public certificate fingerprint. If Play App Signing is adopted later, verify the actual distribution certificate before adding it. Keep debug certificates off the production site.
