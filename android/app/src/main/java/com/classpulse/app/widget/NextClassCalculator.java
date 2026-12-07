package com.classpulse.app.widget;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

public class NextClassCalculator {

    public static class ClassEntry {
        public String id;
        public String title;
        public String code;
        public int dayOfWeek; // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
        public String startTime; // "HH:mm"
        public String endTime;   // "HH:mm"
        public String room;
        public String type;      // "Theory" or "Lab"
        public double attendancePct = 80.0;

        public ClassEntry() {}

        public ClassEntry(String id, String title, String code, int dayOfWeek, String startTime, String endTime, String room, String type) {
            this.id = id;
            this.title = title;
            this.code = code;
            this.dayOfWeek = dayOfWeek;
            this.startTime = startTime;
            this.endTime = endTime;
            this.room = room;
            this.type = type;
        }
    }

    public enum StateType {
        NOW,              // Class currently ongoing (start <= now < end)
        NEXT,             // Class upcoming today (now < start)
        NO_MORE_TODAY,    // Had classes today, but all have completed
        NO_CLASSES_TODAY, // Zero classes scheduled on timetable today
        EMPTY_TIMETABLE   // No classes found in the entire timetable
    }

    public static class CalculationResult {
        public StateType stateType;
        public ClassEntry primaryClass;      // Live or next class
        public ClassEntry secondaryClass;    // Subsequent class (for medium widget)
        public int minutesRemaining;         // Minutes left in ongoing class
        public int minutesUntilNext;         // Minutes until next class starts

        public ClassEntry nextDayClass;      // First class on next active day
        public String nextDayPrefix;         // "Tomorrow" or "Monday", etc.
        public String nextDayFormattedTime;  // "9:00"

        public String badgeText;             // "NOW", "NEXT", "ALL DONE", "NO CLASSES", "EDUTRACK"
        public String subtitleText;          // e.g. "45 min remaining", "in 25 min", "Tomorrow 9:00, Data Structures"
        public String emptyTitle;            // "No more classes today", "No classes"
        public String emptySubtitle;         // e.g. "Tomorrow 9:00, Data Structures" or "Tap to open EduTrack"
    }

    /**
     * Parses "HH:mm" string into total minutes from midnight (0..1439).
     */
    public static int parseMinutes(String timeStr) {
        if (timeStr == null || timeStr.trim().isEmpty()) return 0;
        try {
            String[] parts = timeStr.trim().split(":");
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (Exception e) {
            return 0;
        }
    }

    /**
     * Formats "09:00" into clean time like "9:00", "13:30" into "13:30".
     */
    public static String formatDisplayTime(String timeStr) {
        if (timeStr == null || timeStr.trim().isEmpty()) return "TBA";
        try {
            String[] parts = timeStr.trim().split(":");
            int h = Integer.parseInt(parts[0]);
            int m = Integer.parseInt(parts[1]);
            return String.format(java.util.Locale.US, "%d:%02d", h, m);
        } catch (Exception e) {
            return timeStr;
        }
    }

    /**
     * Converts a day of week integer (0..6) to full day name.
     */
    public static String getDayName(int dayOfWeek) {
        switch (dayOfWeek) {
            case 1: return "Monday";
            case 2: return "Tuesday";
            case 3: return "Wednesday";
            case 4: return "Thursday";
            case 5: return "Friday";
            case 6: return "Saturday";
            case 0:
            default: return "Sunday";
        }
    }

    /**
     * Pure function to calculate current widget display state given the timetable and current time.
     */
    public static CalculationResult calculate(List<ClassEntry> allClasses, int currentDayOfWeek, int currentMinutes) {
        CalculationResult result = new CalculationResult();

        if (allClasses == null || allClasses.isEmpty()) {
            result.stateType = StateType.EMPTY_TIMETABLE;
            result.badgeText = "EDUTRACK";
            result.emptyTitle = "No classes";
            result.emptySubtitle = "Tap to open EduTrack";
            result.subtitleText = "Tap to open EduTrack";
            return result;
        }

        // 1. Filter classes for today
        List<ClassEntry> todayClasses = new ArrayList<>();
        for (ClassEntry c : allClasses) {
            if (c.dayOfWeek == currentDayOfWeek) {
                todayClasses.add(c);
            }
        }

        // 2. Sort today's classes:
        //    Primary: start time ascending
        //    Secondary: end time ascending (shorter class first)
        //    Tertiary: title
        Collections.sort(todayClasses, new Comparator<ClassEntry>() {
            @Override
            public int compare(ClassEntry a, ClassEntry b) {
                int startA = parseMinutes(a.startTime);
                int startB = parseMinutes(b.startTime);
                if (startA != startB) return Integer.compare(startA, startB);

                int endA = parseMinutes(a.endTime);
                int endB = parseMinutes(b.endTime);
                if (endA != endB) return Integer.compare(endA, endB);

                String titleA = a.title != null ? a.title : "";
                String titleB = b.title != null ? b.title : "";
                return titleA.compareTo(titleB);
            }
        });

        // 3. Find if any class is in progress (start <= currentMinutes < end)
        //    Since list is sorted by start time, the first match is the one that started first!
        ClassEntry liveClass = null;
        for (ClassEntry c : todayClasses) {
            int start = parseMinutes(c.startTime);
            int end = parseMinutes(c.endTime);
            if (currentMinutes >= start && currentMinutes < end) {
                liveClass = c;
                break;
            }
        }

        // 4. Find all strictly future classes today (start > currentMinutes)
        List<ClassEntry> upcomingClasses = new ArrayList<>();
        for (ClassEntry c : todayClasses) {
            int start = parseMinutes(c.startTime);
            if (start > currentMinutes) {
                upcomingClasses.add(c);
            }
        }

        if (liveClass != null) {
            // State: NOW
            result.stateType = StateType.NOW;
            result.primaryClass = liveClass;
            result.minutesRemaining = parseMinutes(liveClass.endTime) - currentMinutes;
            result.badgeText = "NOW";

            if (result.minutesRemaining <= 1) {
                result.subtitleText = "1 min remaining";
            } else if (result.minutesRemaining < 60) {
                result.subtitleText = result.minutesRemaining + " min remaining";
            } else {
                int h = result.minutesRemaining / 60;
                int m = result.minutesRemaining % 60;
                result.subtitleText = m > 0 ? (h + "h " + m + "m remaining") : (h + "h remaining");
            }

            // Secondary card for medium widget: first future class if any
            if (!upcomingClasses.isEmpty()) {
                result.secondaryClass = upcomingClasses.get(0);
            }
            return result;
        }

        if (!upcomingClasses.isEmpty()) {
            // State: NEXT
            ClassEntry nextClass = upcomingClasses.get(0);
            result.stateType = StateType.NEXT;
            result.primaryClass = nextClass;
            result.minutesUntilNext = parseMinutes(nextClass.startTime) - currentMinutes;
            result.badgeText = "NEXT";

            if (result.minutesUntilNext <= 1) {
                result.subtitleText = "in 1 min";
            } else if (result.minutesUntilNext < 60) {
                result.subtitleText = "in " + result.minutesUntilNext + " min";
            } else {
                int h = result.minutesUntilNext / 60;
                int m = result.minutesUntilNext % 60;
                result.subtitleText = m > 0 ? ("in " + h + "h " + m + " min") : ("in " + h + "h");
            }

            // Secondary card for medium widget: second upcoming class if any
            if (upcomingClasses.size() > 1) {
                result.secondaryClass = upcomingClasses.get(1);
            }
            return result;
        }

        // 5. No live class and no more upcoming classes today
        if (todayClasses.isEmpty()) {
            result.stateType = StateType.NO_CLASSES_TODAY;
            result.badgeText = "NO CLASSES";
            result.emptyTitle = "No classes";
        } else {
            result.stateType = StateType.NO_MORE_TODAY;
            result.badgeText = "ALL DONE";
            result.emptyTitle = "No more classes today";
        }

        // Find first class of the next day that has classes
        for (int offset = 1; offset <= 7; offset++) {
            int checkDay = (currentDayOfWeek + offset) % 7;
            List<ClassEntry> dayCandidates = new ArrayList<>();
            for (ClassEntry c : allClasses) {
                if (c.dayOfWeek == checkDay) {
                    dayCandidates.add(c);
                }
            }

            if (!dayCandidates.isEmpty()) {
                Collections.sort(dayCandidates, new Comparator<ClassEntry>() {
                    @Override
                    public int compare(ClassEntry a, ClassEntry b) {
                        return Integer.compare(parseMinutes(a.startTime), parseMinutes(b.startTime));
                    }
                });

                ClassEntry firstNextDay = dayCandidates.get(0);
                result.nextDayClass = firstNextDay;
                result.nextDayPrefix = (offset == 1) ? "Tomorrow" : getDayName(checkDay);
                result.nextDayFormattedTime = formatDisplayTime(firstNextDay.startTime);
                result.emptySubtitle = result.nextDayPrefix + " " + result.nextDayFormattedTime + ", " + firstNextDay.title;
                result.subtitleText = result.emptySubtitle;
                break;
            }
        }

        if (result.nextDayClass == null) {
            result.emptySubtitle = "Tap to open EduTrack";
            result.subtitleText = "Tap to open EduTrack";
        }

        return result;
    }

    /**
     * Calculates the exact epoch timestamp (millis) when the widget should wake up next.
     * Wakes up at:
     * 1) Class start boundaries today
     * 2) Class end boundaries today
     * 3) Midnight rollover (00:00:02)
     * 4) Capped at a maximum fallback interval of 15 minutes.
     */
    public static long calculateNextWakeupTimestamp(List<ClassEntry> allClasses, long nowMillis) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(nowMillis);

        int currentDayOfWeek = cal.get(Calendar.DAY_OF_WEEK) - 1; // 0=Sun..6=Sat
        int currentMinutes = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);

        long maxFallbackIntervalMs = 15 * 60 * 1000L; // 15-minute fallback
        long fallbackWakeupMs = nowMillis + maxFallbackIntervalMs;

        if (allClasses == null || allClasses.isEmpty()) {
            return fallbackWakeupMs;
        }

        // Collect all future boundary minutes today
        List<Integer> futureBoundaries = new ArrayList<>();
        for (ClassEntry c : allClasses) {
            if (c.dayOfWeek == currentDayOfWeek) {
                int start = parseMinutes(c.startTime);
                int end = parseMinutes(c.endTime);
                if (start > currentMinutes) futureBoundaries.add(start);
                if (end > currentMinutes) futureBoundaries.add(end);
            }
        }

        Collections.sort(futureBoundaries);

        if (!futureBoundaries.isEmpty()) {
            int earliestNextMin = futureBoundaries.get(0);
            Calendar boundaryCal = Calendar.getInstance();
            boundaryCal.setTimeInMillis(nowMillis);
            boundaryCal.set(Calendar.HOUR_OF_DAY, earliestNextMin / 60);
            boundaryCal.set(Calendar.MINUTE, earliestNextMin % 60);
            boundaryCal.set(Calendar.SECOND, 2);
            boundaryCal.set(Calendar.MILLISECOND, 0);

            long boundaryMs = boundaryCal.getTimeInMillis();
            // If the class boundary is sooner than 15 mins, fire exactly at boundary
            // Otherwise, fire in 15 mins to keep the countdown fresh!
            if (boundaryMs > nowMillis && boundaryMs < fallbackWakeupMs) {
                return boundaryMs;
            } else {
                return fallbackWakeupMs;
            }
        }

        // No more boundaries today -> midnight rollover check
        Calendar midnightCal = Calendar.getInstance();
        midnightCal.setTimeInMillis(nowMillis);
        midnightCal.add(Calendar.DAY_OF_YEAR, 1);
        midnightCal.set(Calendar.HOUR_OF_DAY, 0);
        midnightCal.set(Calendar.MINUTE, 0);
        midnightCal.set(Calendar.SECOND, 2);
        midnightCal.set(Calendar.MILLISECOND, 0);

        long midnightMs = midnightCal.getTimeInMillis();
        if (midnightMs > nowMillis && midnightMs < fallbackWakeupMs) {
            return midnightMs;
        }

        return fallbackWakeupMs;
    }
}
