package com.classpulse.app.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;

import com.classpulse.app.MainActivity;
import com.classpulse.app.R;
import com.classpulse.app.widget.NextClassCalculator.CalculationResult;
import com.classpulse.app.widget.NextClassCalculator.ClassEntry;
import com.classpulse.app.widget.NextClassCalculator.StateType;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class EdutrackWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_TRIGGER_UPDATE = "com.classpulse.app.widget.TRIGGER_UPDATE";
    private static final String PREFS_NAME = "edutrack_widget_prefs";
    private static final String KEY_WIDGET_DATA = "widget_data_json";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        try {
            Log.d(TAG, "onUpdate called for " + appWidgetIds.length + " widgets");
            for (int appWidgetId : appWidgetIds) {
                updateAppWidget(context, appWidgetManager, appWidgetId);
            }
            scheduleNextBoundaryAlarm(context);
        } catch (Exception e) {
            Log.e(TAG, "Exception in onUpdate: " + e.getMessage(), e);
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        try {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        } catch (Exception e) {
            Log.e(TAG, "Exception in onAppWidgetOptionsChanged: " + e.getMessage(), e);
        }
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            super.onReceive(context, intent);
            String action = intent != null ? intent.getAction() : null;
            if (action == null) return;

            Log.d(TAG, "onReceive intent action: " + action);

            if (ACTION_TRIGGER_UPDATE.equals(action) ||
                Intent.ACTION_BOOT_COMPLETED.equals(action) ||
                Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) ||
                "android.intent.action.TIME_SET".equals(action) ||
                Intent.ACTION_TIME_CHANGED.equals(action) ||
                Intent.ACTION_TIMEZONE_CHANGED.equals(action) ||
                Intent.ACTION_DATE_CHANGED.equals(action) ||
                AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(action)) {

                updateAllWidgets(context);
                scheduleNextBoundaryAlarm(context);
            }
        } catch (Exception e) {
            Log.e(TAG, "Exception in onReceive: " + e.getMessage(), e);
        }
    }

    public static void updateAllWidgets(Context context) {
        try {
            AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(context);
            ComponentName thisWidget = new ComponentName(context, EdutrackWidgetProvider.class);
            int[] appWidgetIds = appWidgetManager.getAppWidgetIds(thisWidget);
            Log.d(TAG, "updateAllWidgets found " + appWidgetIds.length + " active appWidgetIds");
            for (int id : appWidgetIds) {
                updateAppWidget(context, appWidgetManager, id);
            }
            scheduleNextBoundaryAlarm(context);
        } catch (Exception e) {
            Log.e(TAG, "Exception in updateAllWidgets: " + e.getMessage(), e);
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        try {
            Bundle options = appWidgetManager.getAppWidgetOptions(appWidgetId);
            int minWidth = options != null ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) : 0;
            boolean isMedium = minWidth >= 210;

            List<ClassEntry> allClasses = loadTimetableClasses(context);
            Calendar now = Calendar.getInstance();
            int currentDayOfWeek = now.get(Calendar.DAY_OF_WEEK) - 1; // 0=Sun..6=Sat
            int currentMinutes = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);

            CalculationResult calculation = NextClassCalculator.calculate(allClasses, currentDayOfWeek, currentMinutes);

            // Requirement 5: Log class chosen and update called
            String chosenSummary = calculation.primaryClass != null
                    ? (calculation.stateType + " -> " + calculation.primaryClass.title + " (" + calculation.primaryClass.startTime + "-" + calculation.primaryClass.endTime + ")")
                    : (calculation.stateType + " -> " + calculation.emptyTitle + " (" + calculation.emptySubtitle + ")");
            Log.d(TAG, "updateAppWidget [ID: " + appWidgetId + ", medium: " + isMedium + "] class chosen: " + chosenSummary);

            RemoteViews views;
            if (isMedium) {
                views = buildMediumLayout(context, calculation);
            } else {
                views = buildSmallLayout(context, calculation);
            }

            appWidgetManager.updateAppWidget(appWidgetId, views);
            Log.d(TAG, "updateAppWidget applied RemoteViews for widget ID: " + appWidgetId);
        } catch (Exception e) {
            Log.e(TAG, "CRITICAL ERROR updating app widget " + appWidgetId + ": " + e.getMessage(), e);
            // Fallback: Never leave a crashed / "Can't load widget" state
            try {
                RemoteViews fallback = new RemoteViews(context.getPackageName(), R.layout.widget_edutrack_fallback);
                PendingIntent openTodayPi = createTodayPendingIntent(context, 999);
                fallback.setOnClickPendingIntent(R.id.widget_fallback_root, openTodayPi);
                appWidgetManager.updateAppWidget(appWidgetId, fallback);
            } catch (Exception fallbackEx) {
                Log.e(TAG, "Failed to render fallback widget: " + fallbackEx.getMessage(), fallbackEx);
            }
        }
    }

    private static String formatRoom(String room) {
        if (room == null || room.trim().isEmpty()) return "Room TBA";
        String r = room.trim();
        if (r.toLowerCase().startsWith("room")) return r;
        return "Room " + r;
    }

    /**
     * Common pending intent to open the EduTrack Today (Home) screen when tapping the widget.
     */
    private static PendingIntent createTodayPendingIntent(Context context, int requestCode) {
        Intent clickIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("edutrack://today"), context, MainActivity.class);
        clickIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(context, requestCode, clickIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static RemoteViews buildSmallLayout(Context context, CalculationResult calculation) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_edutrack_small);
        PendingIntent openTodayPi = createTodayPendingIntent(context, 100);
        views.setOnClickPendingIntent(R.id.widget_root, openTodayPi);

        ClassEntry activeClass = calculation.primaryClass;

        if (activeClass != null && (calculation.stateType == StateType.NOW || calculation.stateType == StateType.NEXT)) {
            views.setViewVisibility(R.id.ll_class_content, View.VISIBLE);
            views.setViewVisibility(R.id.ll_empty_state, View.GONE);

            views.setTextViewText(R.id.tv_class_name, activeClass.title);
            views.setTextViewText(R.id.tv_class_time, activeClass.startTime + "–" + activeClass.endTime);
            views.setTextViewText(R.id.tv_class_room, formatRoom(activeClass.room));

            String typeText = (activeClass.type != null && !activeClass.type.isEmpty()) ? activeClass.type.toUpperCase() : "THEORY";
            views.setTextViewText(R.id.tv_class_type, typeText);

            boolean isLab = "Lab".equalsIgnoreCase(activeClass.type);
            views.setInt(R.id.tv_class_type, "setBackgroundResource", isLab ? R.drawable.tag_lab_bg : R.drawable.tag_theory_bg);
            views.setTextColor(R.id.tv_class_type, context.getColor(isLab ? R.color.widget_amber_warning : R.color.widget_cobalt_blue));

            if (calculation.stateType == StateType.NOW) {
                // Ongoing class
                views.setTextViewText(R.id.tv_countdown_badge, "NOW");
                views.setInt(R.id.tv_countdown_badge, "setBackgroundResource", R.drawable.badge_now_bg);
                views.setTextColor(R.id.tv_countdown_badge, context.getColor(R.color.widget_red_danger));

                views.setTextViewText(R.id.tv_countdown_subtitle, calculation.subtitleText);
                views.setTextColor(R.id.tv_countdown_subtitle, context.getColor(R.color.widget_red_danger));
            } else {
                // Next class upcoming
                views.setTextViewText(R.id.tv_countdown_badge, "NEXT");
                views.setInt(R.id.tv_countdown_badge, "setBackgroundResource", R.drawable.tag_theory_bg);
                views.setTextColor(R.id.tv_countdown_badge, context.getColor(R.color.widget_cobalt_blue));

                views.setTextViewText(R.id.tv_countdown_subtitle, calculation.subtitleText);
                views.setTextColor(R.id.tv_countdown_subtitle, context.getColor(R.color.widget_cobalt_blue));
            }

            int dotRes = activeClass.attendancePct >= 75.0 ? R.drawable.dot_green :
                    (activeClass.attendancePct >= 70.0 ? R.drawable.dot_amber : R.drawable.dot_red);
            views.setImageViewResource(R.id.iv_attendance_dot, dotRes);
        } else {
            // Empty / Wrap-up State
            views.setViewVisibility(R.id.ll_class_content, View.GONE);
            views.setViewVisibility(R.id.ll_empty_state, View.VISIBLE);

            views.setTextViewText(R.id.tv_countdown_badge, calculation.badgeText != null ? calculation.badgeText : "ALL DONE");
            views.setInt(R.id.tv_countdown_badge, "setBackgroundResource", R.drawable.tag_theory_bg);
            views.setTextColor(R.id.tv_countdown_badge, context.getColor(R.color.widget_cobalt_blue));

            views.setTextViewText(R.id.tv_empty_title, calculation.emptyTitle != null ? calculation.emptyTitle : "No more classes today");
            views.setTextViewText(R.id.tv_empty_subtitle, calculation.emptySubtitle != null ? calculation.emptySubtitle : "Tap to open EduTrack");
        }

        return views;
    }

    private static RemoteViews buildMediumLayout(Context context, CalculationResult calculation) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_edutrack_medium);
        PendingIntent openTodayPi = createTodayPendingIntent(context, 200);

        views.setOnClickPendingIntent(R.id.widget_medium_root, openTodayPi);
        views.setOnClickPendingIntent(R.id.ll_card_primary, openTodayPi);
        views.setOnClickPendingIntent(R.id.ll_card_secondary, openTodayPi);

        ClassEntry primary = calculation.primaryClass;
        ClassEntry secondary = calculation.secondaryClass;

        if (primary != null && (calculation.stateType == StateType.NOW || calculation.stateType == StateType.NEXT)) {
            views.setViewVisibility(R.id.ll_medium_content, View.VISIBLE);
            views.setViewVisibility(R.id.ll_medium_empty_state, View.GONE);

            // Header status
            if (calculation.stateType == StateType.NOW) {
                views.setTextViewText(R.id.tv_medium_header_status, "Now · " + calculation.minutesRemaining + "m remaining");
                views.setTextColor(R.id.tv_medium_header_status, context.getColor(R.color.widget_red_danger));
            } else {
                views.setTextViewText(R.id.tv_medium_header_status, "Next · " + calculation.subtitleText);
                views.setTextColor(R.id.tv_medium_header_status, context.getColor(R.color.widget_cobalt_blue));
            }

            // Primary Card (Ongoing or Next Class)
            views.setTextViewText(R.id.tv_subject_primary, primary.title);
            views.setTextViewText(R.id.tv_time_primary, primary.startTime + "–" + primary.endTime);
            views.setTextViewText(R.id.tv_room_primary, formatRoom(primary.room));

            String primaryType = (primary.type != null && !primary.type.isEmpty()) ? primary.type.toUpperCase() : "THEORY";
            views.setTextViewText(R.id.tv_tag_primary, primaryType);
            boolean isLabPrimary = "Lab".equalsIgnoreCase(primary.type);
            views.setInt(R.id.tv_tag_primary, "setBackgroundResource", isLabPrimary ? R.drawable.tag_lab_bg : R.drawable.tag_theory_bg);
            views.setTextColor(R.id.tv_tag_primary, context.getColor(isLabPrimary ? R.color.widget_amber_warning : R.color.widget_cobalt_blue));

            int dotPrimary = primary.attendancePct >= 75.0 ? R.drawable.dot_green :
                    (primary.attendancePct >= 70.0 ? R.drawable.dot_amber : R.drawable.dot_red);
            views.setImageViewResource(R.id.iv_dot_primary, dotPrimary);

            // Secondary Card (Subsequent Class or Next Day Preview)
            if (secondary != null) {
                views.setTextViewText(R.id.tv_subject_secondary, secondary.title);
                views.setTextViewText(R.id.tv_time_secondary, secondary.startTime + "–" + secondary.endTime);
                views.setTextViewText(R.id.tv_room_secondary, formatRoom(secondary.room));

                String secType = (secondary.type != null && !secondary.type.isEmpty()) ? secondary.type.toUpperCase() : "THEORY";
                views.setTextViewText(R.id.tv_tag_secondary, secType);
                boolean isLabSec = "Lab".equalsIgnoreCase(secondary.type);
                views.setInt(R.id.tv_tag_secondary, "setBackgroundResource", isLabSec ? R.drawable.tag_lab_bg : R.drawable.tag_theory_bg);
                views.setTextColor(R.id.tv_tag_secondary, context.getColor(isLabSec ? R.color.widget_amber_warning : R.color.widget_cobalt_blue));

                int dotSec = secondary.attendancePct >= 75.0 ? R.drawable.dot_green :
                        (secondary.attendancePct >= 70.0 ? R.drawable.dot_amber : R.drawable.dot_red);
                views.setImageViewResource(R.id.iv_dot_secondary, dotSec);
            } else if (calculation.nextDayClass != null) {
                // No more classes today, preview next active day's first class
                views.setTextViewText(R.id.tv_subject_secondary, calculation.nextDayClass.title);
                views.setTextViewText(R.id.tv_time_secondary, calculation.nextDayPrefix + " " + calculation.nextDayFormattedTime);
                views.setTextViewText(R.id.tv_room_secondary, formatRoom(calculation.nextDayClass.room));

                String nextType = (calculation.nextDayClass.type != null && !calculation.nextDayClass.type.isEmpty()) ? calculation.nextDayClass.type.toUpperCase() : "THEORY";
                views.setTextViewText(R.id.tv_tag_secondary, nextType);
                views.setInt(R.id.tv_tag_secondary, "setBackgroundResource", R.drawable.tag_theory_bg);
                views.setTextColor(R.id.tv_tag_secondary, context.getColor(R.color.widget_cobalt_blue));
                views.setImageViewResource(R.id.iv_dot_secondary, R.drawable.dot_green);
            } else {
                // Last class today and no future classes scheduled
                views.setTextViewText(R.id.tv_subject_secondary, "Last class today");
                views.setTextViewText(R.id.tv_time_secondary, "All done");
                views.setTextViewText(R.id.tv_room_secondary, "Relax!");
                views.setTextViewText(R.id.tv_tag_secondary, "WRAP-UP");
                views.setInt(R.id.tv_tag_secondary, "setBackgroundResource", R.drawable.tag_theory_bg);
                views.setTextColor(R.id.tv_tag_secondary, context.getColor(R.color.widget_cobalt_blue));
                views.setImageViewResource(R.id.iv_dot_secondary, R.drawable.dot_green);
            }
        } else {
            // Medium Empty State
            views.setViewVisibility(R.id.ll_medium_content, View.GONE);
            views.setViewVisibility(R.id.ll_medium_empty_state, View.VISIBLE);
            views.setTextViewText(R.id.tv_medium_header_status, calculation.emptyTitle != null ? calculation.emptyTitle : "All Caught Up");
            views.setTextColor(R.id.tv_medium_header_status, context.getColor(R.color.widget_cobalt_blue));

            views.setTextViewText(R.id.tv_medium_empty_title, calculation.emptyTitle != null ? calculation.emptyTitle : "No more classes today");
            views.setTextViewText(R.id.tv_medium_empty_subtitle, calculation.emptySubtitle != null ? calculation.emptySubtitle : "Tap to open EduTrack");
        }

        return views;
    }

    public static void scheduleNextBoundaryAlarm(Context context) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;

        List<ClassEntry> classes = loadTimetableClasses(context);
        long nowMillis = System.currentTimeMillis();
        long triggerMs = NextClassCalculator.calculateNextWakeupTimestamp(classes, nowMillis);

        Intent alarmIntent = new Intent(context, WidgetAlarmReceiver.class);
        PendingIntent pendingIntent = PendingIntent.getBroadcast(context, 9001, alarmIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pendingIntent);
                } else {
                    alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pendingIntent);
                }
            } else {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pendingIntent);
            }
            long secondsInFuture = (triggerMs - nowMillis) / 1000;
            Log.d(TAG, "scheduleNextBoundaryAlarm set in " + secondsInFuture + "s (triggerMs: " + triggerMs + ")");
        } catch (SecurityException ignored) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pendingIntent);
            Log.d(TAG, "scheduleNextBoundaryAlarm fallback allowed set");
        }
    }

    public static final String TAG = "EduWidget";
    public static final String CAPACITOR_PREFS_NAME = "CapacitorStorage";
    public static final String CAPACITOR_KEY_TIMETABLE = "widget_timetable";

    public static List<ClassEntry> loadTimetableClasses(Context context) {
        List<ClassEntry> list = new ArrayList<>();
        String jsonStr = null;

        // 1. Try reading from "CapacitorStorage" with key "widget_timetable"
        try {
            SharedPreferences capPrefs = context.getSharedPreferences(CAPACITOR_PREFS_NAME, Context.MODE_PRIVATE);
            jsonStr = capPrefs.getString(CAPACITOR_KEY_TIMETABLE, null);
        } catch (Exception e) {
            Log.w(TAG, "Error reading from CapacitorStorage: " + e.getMessage());
        }

        // 2. Fallback to "edutrack_widget_prefs" with key "widget_data_json"
        if (jsonStr == null || jsonStr.trim().isEmpty()) {
            try {
                SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                jsonStr = prefs.getString(KEY_WIDGET_DATA, null);
            } catch (Exception e) {
                Log.w(TAG, "Error reading from edutrack_widget_prefs: " + e.getMessage());
            }
        }

        Log.d(TAG, "loadTimetableClasses read: " + (jsonStr != null ? ("JSON length " + jsonStr.length()) : "null/empty"));

        if (jsonStr != null && !jsonStr.trim().isEmpty()) {
            try {
                JSONObject root = new JSONObject(jsonStr);
                JSONArray classesArray = root.optJSONArray("classes");
                JSONArray attArray = root.optJSONArray("attendance");

                Map<String, Double> attendanceMap = new HashMap<>();
                if (attArray != null) {
                    for (int i = 0; i < attArray.length(); i++) {
                        JSONObject att = attArray.getJSONObject(i);
                        String code = att.optString("courseCode", "").toUpperCase();
                        int attended = att.optInt("attended", 0);
                        int total = att.optInt("total", 0);
                        double pct = total > 0 ? (attended * 100.0) / total : 80.0;
                        attendanceMap.put(code, pct);
                    }
                }

                if (classesArray != null) {
                    for (int i = 0; i < classesArray.length(); i++) {
                        JSONObject c = classesArray.getJSONObject(i);
                        ClassEntry entry = new ClassEntry();
                        entry.id = c.optString("id", "c" + i);
                        
                        // Handle subject or title
                        String title = c.optString("subject", "");
                        if (title.isEmpty()) title = c.optString("title", "Class");
                        entry.title = title;

                        // Handle courseCode or code
                        String code = c.optString("courseCode", "");
                        if (code.isEmpty()) code = c.optString("code", "");
                        entry.code = code;

                        entry.dayOfWeek = c.optInt("dayOfWeek", 1);

                        // Handle start or startTime
                        String start = c.optString("start", "");
                        if (start.isEmpty()) start = c.optString("startTime", "09:00");
                        entry.startTime = start;

                        // Handle end or endTime
                        String end = c.optString("end", "");
                        if (end.isEmpty()) end = c.optString("endTime", "10:30");
                        entry.endTime = end;

                        entry.room = c.optString("room", "Room TBA");

                        // Handle type or classType
                        String type = c.optString("type", "");
                        if (type.isEmpty()) type = c.optString("classType", "Theory");
                        entry.type = type;

                        String lookupKey = (!entry.code.isEmpty()) ? entry.code.toUpperCase() : entry.title.toUpperCase();
                        Double attPct = attendanceMap.get(lookupKey);
                        entry.attendancePct = attPct != null ? attPct : 80.0;

                        list.add(entry);
                    }
                }
                Log.d(TAG, "Parsed " + list.size() + " total class entries for widget");
            } catch (Exception e) {
                Log.e(TAG, "Error parsing timetable JSON for widget: " + e.getMessage(), e);
            }
        }

        return list;
    }
}
