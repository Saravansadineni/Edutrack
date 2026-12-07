package com.classpulse.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;

import org.json.JSONArray;

/**
 * DeadlineReminderReceiver
 *
 * Handles the exact-alarm broadcast for assignment and exam 8 AM reminders.
 * Also handles BOOT_COMPLETED and TIMEZONE_CHANGED so alarms survive reboots.
 */
public class DeadlineReminderReceiver extends BroadcastReceiver {

    private static final String CHANNEL_ID   = "edutrack_deadlines";
    private static final String CHANNEL_NAME = "Assignment & Exam Reminders";
    private static final int    NOTIF_GROUP  = 9000;

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;

        switch (action) {
            case "com.classpulse.app.DEADLINE_REMINDER":
                showDeadlineNotification(ctx, intent);
                break;

            case Intent.ACTION_BOOT_COMPLETED:
            case Intent.ACTION_TIMEZONE_CHANGED:
            case Intent.ACTION_DATE_CHANGED:
                // Re-schedule alarms from persisted data
                reScheduleFromPrefs(ctx);
                break;
        }
    }

    // -------------------------------------------------------------------------
    // Notification
    // -------------------------------------------------------------------------

    private void showDeadlineNotification(Context ctx, Intent intent) {
        createChannel(ctx);

        String type       = intent.getStringExtra("type");       // "assignment" | "exam"
        String title      = intent.getStringExtra("title");
        String courseCode = intent.getStringExtra("courseCode");
        String dueDate    = intent.getStringExtra("dueDate");
        String itemId     = intent.getStringExtra("itemId");

        boolean isExam = "exam".equals(type);

        String notifTitle = isExam
            ? "🎯 Exam Tomorrow: " + title
            : "📝 Assignment Due Tomorrow: " + title;

        String notifBody = isExam
            ? "Course: " + courseCode + "  •  Due: " + dueDate + "\nGet your revision cards ready!"
            : "Course: " + courseCode + "  •  Due: " + dueDate + "\nSubmit before the deadline!";

        // Deep-link intent: tap → open app
        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra("deepLink", isExam ? "edutrack://exams" : "edutrack://tasks");
        PendingIntent contentIntent = PendingIntent.getActivity(
            ctx, itemId.hashCode(), openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        int notifId = Math.abs(itemId.hashCode()) % 50000 + (isExam ? 25000 : 0);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(notifTitle)
            .setContentText(notifBody)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(notifBody))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(contentIntent)
            .setGroup("edutrack_deadlines")
            .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
            .setVibrate(new long[]{ 0, 250, 100, 250 });

        try {
            NotificationManagerCompat.from(ctx).notify(notifId, builder.build());
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS permission not yet granted
        }
    }

    // -------------------------------------------------------------------------
    // Channel creation
    // -------------------------------------------------------------------------

    private void createChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Daily 8 AM reminders for assignments due tomorrow and exams scheduled for tomorrow");
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[]{ 0, 250, 100, 250 });
            channel.setShowBadge(true);

            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(channel);
        }
    }

    // -------------------------------------------------------------------------
    // Re-schedule on boot / timezone change
    // -------------------------------------------------------------------------

    private void reScheduleFromPrefs(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences("edutrack_reminders", Context.MODE_PRIVATE);
        String assignmentsJson = prefs.getString("reminder_assignments_json", "[]");
        String examsJson       = prefs.getString("reminder_exams_json", "[]");

        try {
            ReminderBridgePlugin.scheduleItems(ctx, new JSArray(new JSONArray(assignmentsJson)), "assignment");
            ReminderBridgePlugin.scheduleItems(ctx, new JSArray(new JSONArray(examsJson)),       "exam");
        } catch (Exception ignored) {}
    }
}
