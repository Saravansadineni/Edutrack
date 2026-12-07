package com.classpulse.app;

import android.content.Context;
import android.content.SharedPreferences;

import android.util.Log;

import com.classpulse.app.widget.EdutrackWidgetProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    private static final String TAG = "EduWidget";
    private static final String PREFS_NAME = "edutrack_widget_prefs";
    private static final String KEY_WIDGET_DATA = "widget_data_json";
    private static final String CAPACITOR_PREFS_NAME = "CapacitorStorage";
    private static final String CAPACITOR_KEY_TIMETABLE = "widget_timetable";

    @PluginMethod
    public void updateWidgetData(PluginCall call) {
        String data = call.getString("data");
        if (data != null && !data.isEmpty()) {
            Context context = getContext();
            
            // 1. Save in edutrack_widget_prefs
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_WIDGET_DATA, data).apply();

            // 2. Also ensure saved in CapacitorStorage SharedPreferences for maximum compatibility
            SharedPreferences capPrefs = context.getSharedPreferences(CAPACITOR_PREFS_NAME, Context.MODE_PRIVATE);
            capPrefs.edit().putString(CAPACITOR_KEY_TIMETABLE, data).apply();

            Log.d(TAG, "WidgetBridgePlugin received data from WebView (length: " + data.length() + ")");

            // Refresh all widgets immediately on home screen
            EdutrackWidgetProvider.updateAllWidgets(context);
        }
        call.resolve();
    }

    @PluginMethod
    public void isDebugBuild(PluginCall call) {
        boolean isDebug = (getContext().getApplicationInfo().flags
                & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        com.getcapacitor.JSObject ret = new com.getcapacitor.JSObject();
        ret.put("debug", isDebug);
        call.resolve(ret);
    }
}
