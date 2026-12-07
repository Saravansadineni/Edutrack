package com.classpulse.app.widget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import android.util.Log;

public class WidgetAlarmReceiver extends BroadcastReceiver {
    private static final String TAG = "EduWidget";

    @Override
    public void onReceive(Context context, Intent intent) {
        Log.d(TAG, "WidgetAlarmReceiver triggered alarm refresh");
        // Trigger widget update at class start, class end, midnight, or 15-min fallback
        EdutrackWidgetProvider.updateAllWidgets(context);
    }
}
