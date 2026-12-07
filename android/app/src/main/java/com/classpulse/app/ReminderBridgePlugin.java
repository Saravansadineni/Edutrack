package com.classpulse.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * ReminderBridgePlugin
 *
 * Called from the web layer (widgetService / alarmService) to schedule
 * exact 8 AM day-before notifications for assignments and exams using
 * AlarmManager, so they fire even when the app is fully killed.
 */
@CapacitorPlugin(name = "ReminderBridge")
public class ReminderBridgePlugin extends Plugin {

    private static final String PREFS_NAME = "edutrack_reminders";
    private static final String KEY_ASSIGNMENTS = "reminder_assignments_json";
    private static final String KEY_EXAMS       = "reminder_exams_json";

    // -------------------------------------------------------------------------
    // Exposed to web layer
    // -------------------------------------------------------------------------

    /**
     * scheduleDeadlineReminders(assignments: DeadlineItem[], exams: DeadlineItem[])
     *
     * DeadlineItem = { id: string, title: string, courseCode: string, dueDate: string (YYYY-MM-DD) }
     */
    @PluginMethod
    public void scheduleDeadlineReminders(PluginCall call) {
        JSArray assignments = call.getArray("assignments", new JSArray());
        JSArray exams       = call.getArray("exams", new JSArray());

        Context ctx = getContext();

        // Persist data so DeadlineReminderReceiver can re-schedule on boot
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putString(KEY_ASSIGNMENTS, assignments.toString())
            .putString(KEY_EXAMS, exams.toString())
            .apply();

        // Cancel all existing deadline alarms first
        cancelAllDeadlineAlarms(ctx, assignments, exams);

        // Schedule new alarms
        int scheduled = 0;
        scheduled += scheduleItems(ctx, assignments, "assignment");
        scheduled += scheduleItems(ctx, exams,       "exam");

        JSObject result = new JSObject();
        result.put("scheduled", scheduled);
        call.resolve(result);
    }

    @PluginMethod
    public void cancelAllReminders(PluginCall call) {
        Context ctx = getContext();

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String assignmentsJson = prefs.getString(KEY_ASSIGNMENTS, "[]");
        String examsJson       = prefs.getString(KEY_EXAMS, "[]");

        try {
            cancelAllDeadlineAlarms(ctx,
                new JSArray(new JSONArray(assignmentsJson)),
                new JSArray(new JSONArray(examsJson)));
        } catch (JSONException ignored) {}

        prefs.edit().clear().apply();
        call.resolve();
    }

    // -------------------------------------------------------------------------
    // Internal helpers
    // -------------------------------------------------------------------------

    static int scheduleItems(Context ctx, JSArray items, String type) {
        int count = 0;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0;

        try {
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.getJSONObject(i);
                String id        = item.optString("id", "");
                String title     = item.optString("title", "");
                String course    = item.optString("courseCode", "");
                String dueDateStr = item.optString("dueDate", "");

                if (id.isEmpty() || dueDateStr.isEmpty()) continue;

                // Parse dueDate (YYYY-MM-DD)
                Date dueDate = parseDateString(dueDateStr);
                if (dueDate == null) continue;

                // 8:00 AM the day before
                Calendar trigger = Calendar.getInstance();
                trigger.setTime(dueDate);
                trigger.add(Calendar.DAY_OF_YEAR, -1);
                trigger.set(Calendar.HOUR_OF_DAY, 8);
                trigger.set(Calendar.MINUTE, 0);
                trigger.set(Calendar.SECOND, 0);
                trigger.set(Calendar.MILLISECOND, 0);

                // Skip if in the past
                if (trigger.getTimeInMillis() <= System.currentTimeMillis()) continue;

                int requestCode = buildRequestCode(id, type);
                Intent intent = buildIntent(ctx, type, id, title, course, dueDateStr);
                PendingIntent pi = PendingIntent.getBroadcast(
                    ctx, requestCode, intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger.getTimeInMillis(), pi);
                } else {
                    am.setExact(AlarmManager.RTC_WAKEUP, trigger.getTimeInMillis(), pi);
                }
                count++;
            }
        } catch (JSONException e) {
            e.printStackTrace();
        }
        return count;
    }

    private void cancelAllDeadlineAlarms(Context ctx, JSArray assignments, JSArray exams) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        cancelItems(ctx, am, assignments, "assignment");
        cancelItems(ctx, am, exams,       "exam");
    }

    private void cancelItems(Context ctx, AlarmManager am, JSArray items, String type) {
        try {
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.getJSONObject(i);
                String id = item.optString("id", "");
                if (id.isEmpty()) continue;

                int requestCode = buildRequestCode(id, type);
                Intent intent = new Intent(ctx, DeadlineReminderReceiver.class);
                PendingIntent pi = PendingIntent.getBroadcast(
                    ctx, requestCode, intent,
                    PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
                if (pi != null) am.cancel(pi);
            }
        } catch (JSONException ignored) {}
    }

    static Intent buildIntent(Context ctx, String type, String id, String title, String course, String dueDate) {
        Intent intent = new Intent(ctx, DeadlineReminderReceiver.class);
        intent.setAction("com.classpulse.app.DEADLINE_REMINDER");
        intent.putExtra("type",       type);
        intent.putExtra("itemId",     id);
        intent.putExtra("title",      title);
        intent.putExtra("courseCode", course);
        intent.putExtra("dueDate",    dueDate);
        return intent;
    }

    static int buildRequestCode(String id, String type) {
        // Produce a stable positive 32-bit int from id + type
        int hash = (id + type).hashCode();
        return hash == Integer.MIN_VALUE ? 0 : Math.abs(hash);
    }

    static Date parseDateString(String dateStr) {
        // Support YYYY-MM-DD and ISO-8601
        String[] formats = { "yyyy-MM-dd", "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", "yyyy-MM-dd'T'HH:mm:ss'Z'" };
        for (String fmt : formats) {
            try {
                return new SimpleDateFormat(fmt, Locale.US).parse(dateStr.substring(0, Math.min(dateStr.length(), fmt.length())));
            } catch (Exception ignored) {}
        }
        // Fallback: just take the first 10 chars as YYYY-MM-DD
        try {
            return new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(dateStr.substring(0, 10));
        } catch (Exception e) {
            return null;
        }
    }
}
