# EduTrack ProGuard / R8 Release Shrinking Rules

# 1. Preserve Capacitor core and plugins
-keep public class * extends com.getcapacitor.Plugin { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
}
-keep class com.getcapacitor.** { *; }

# 2. Preserve EduTrack native plugins and widget providers
-keep class com.classpulse.app.widget.** { *; }
-keep class com.classpulse.app.WidgetBridgePlugin { *; }
-keep class com.classpulse.app.ReminderBridgePlugin { *; }
-keep class com.classpulse.app.DeadlineReminderReceiver { *; }
-keep class com.classpulse.app.MainActivity { *; }

# 3. Preserve JavaScript interfaces for WebView
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# 4. Keep line numbers for stack traces
-keepattributes SourceFile,LineNumberTable
-keepattributes *Annotation*
