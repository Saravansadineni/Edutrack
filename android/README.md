# ClassPulse - Native Android Studio Project 📱

This directory (`android/`) is the native Android Studio project module for **ClassPulse**.

## How to Compile in Android Studio:

1. Launch **Android Studio**.
2. Click **File > Open...** and select this directory (`android`).
3. Allow Gradle to finish syncing automatically.
4. Click **Build > Build Bundle(s) / APK(s) > Build APK(s)** in the top menu.
5. The compiled APK will be output at:
   `app/build/outputs/apk/debug/app-debug.apk`

---

## Directory Overview:
- `app/src/main/AndroidManifest.xml`: Configured with alarms, vibrations, wake lock, and notifications.
- `app/src/main/java/com/classpulse/app/MainActivity.java`: Native Capacitor bridge entrypoint.
- `app/src/main/res/`: Launcher icons, splash screen drawables, app theme styles, and strings.
- `app/src/main/assets/public/`: Production compiled web assets (HTML, CSS, JS) for ClassPulse.
- `build.gradle`: Android SDK compile and target version configuration.
