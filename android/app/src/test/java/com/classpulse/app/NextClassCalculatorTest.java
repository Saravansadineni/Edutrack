package com.classpulse.app;

import com.classpulse.app.widget.NextClassCalculator;
import com.classpulse.app.widget.NextClassCalculator.ClassEntry;
import com.classpulse.app.widget.NextClassCalculator.CalculationResult;
import com.classpulse.app.widget.NextClassCalculator.StateType;

import org.junit.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

public class NextClassCalculatorTest {

    private List<ClassEntry> createSampleTimetable() {
        List<ClassEntry> list = new ArrayList<>();
        // Monday (dayOfWeek = 1)
        list.add(new ClassEntry("c1", "Data Structures", "CS201", 1, "09:00", "10:30", "Room 301", "Theory"));
        list.add(new ClassEntry("c2", "Algorithms Lab", "CS202", 1, "11:00", "13:00", "Lab 2", "Lab"));
        list.add(new ClassEntry("c3", "Computer Networks", "CS203", 1, "14:00", "15:30", "Room 402", "Theory"));

        // Tuesday (dayOfWeek = 2)
        list.add(new ClassEntry("c4", "Database Systems", "CS204", 2, "09:00", "10:30", "Room 101", "Theory"));
        list.add(new ClassEntry("c5", "Operating Systems", "CS205", 2, "11:00", "12:30", "Room 102", "Theory"));

        // Wednesday (dayOfWeek = 3) has no classes

        // Thursday (dayOfWeek = 4)
        list.add(new ClassEntry("c6", "Machine Learning", "CS206", 4, "10:00", "11:30", "Room 205", "Theory"));

        return list;
    }

    @Test
    public void testDuringClass() {
        List<ClassEntry> timetable = createSampleTimetable();
        // Monday at 09:45 (9 * 60 + 45 = 585 minutes)
        // Data Structures is 09:00 (540) to 10:30 (630)
        CalculationResult result = NextClassCalculator.calculate(timetable, 1, 585);

        assertEquals(StateType.NOW, result.stateType);
        assertNotNull(result.primaryClass);
        assertEquals("Data Structures", result.primaryClass.title);
        assertEquals("NOW", result.badgeText);
        assertEquals(45, result.minutesRemaining); // 630 - 585 = 45m left
        assertEquals("45 min remaining", result.subtitleText);

        // Subsequent class on medium widget should be Algorithms Lab
        assertNotNull(result.secondaryClass);
        assertEquals("Algorithms Lab", result.secondaryClass.title);
    }

    @Test
    public void testBetweenClasses() {
        List<ClassEntry> timetable = createSampleTimetable();
        // Monday at 10:35 (10 * 60 + 35 = 635 minutes)
        // Between Data Structures (ended 10:30) and Algorithms Lab (starts 11:00 = 660)
        CalculationResult result = NextClassCalculator.calculate(timetable, 1, 635);

        assertEquals(StateType.NEXT, result.stateType);
        assertNotNull(result.primaryClass);
        assertEquals("Algorithms Lab", result.primaryClass.title);
        assertEquals("NEXT", result.badgeText);
        assertEquals(25, result.minutesUntilNext); // 660 - 635 = 25m
        assertEquals("in 25 min", result.subtitleText);

        // Secondary class on medium widget should be Computer Networks (14:00)
        assertNotNull(result.secondaryClass);
        assertEquals("Computer Networks", result.secondaryClass.title);
    }

    @Test
    public void testAfterLastClass() {
        List<ClassEntry> timetable = createSampleTimetable();
        // Monday at 16:00 (16 * 60 = 960 minutes)
        // All Monday classes have finished (last ended 15:30)
        CalculationResult result = NextClassCalculator.calculate(timetable, 1, 960);

        assertEquals(StateType.NO_MORE_TODAY, result.stateType);
        assertEquals("ALL DONE", result.badgeText);
        assertEquals("No more classes today", result.emptyTitle);

        // Next active day is Tuesday (Tomorrow) at 09:00 (Database Systems)
        assertEquals("Tomorrow", result.nextDayPrefix);
        assertEquals("9:00", result.nextDayFormattedTime);
        assertNotNull(result.nextDayClass);
        assertEquals("Database Systems", result.nextDayClass.title);
        assertEquals("Tomorrow 9:00, Database Systems", result.emptySubtitle);
    }

    @Test
    public void testNoClassesToday() {
        List<ClassEntry> timetable = createSampleTimetable();
        // Wednesday (dayOfWeek = 3) at 11:00 (no classes on Wednesday)
        CalculationResult result = NextClassCalculator.calculate(timetable, 3, 660);

        assertEquals(StateType.NO_CLASSES_TODAY, result.stateType);
        assertEquals("NO CLASSES", result.badgeText);
        assertEquals("No classes", result.emptyTitle);

        // Next active day is Thursday at 10:00 (Machine Learning)
        assertEquals("Tomorrow", result.nextDayPrefix); // offset = 1 (Thu) -> Tomorrow
        assertEquals("10:00", result.nextDayFormattedTime);
        assertNotNull(result.nextDayClass);
        assertEquals("Machine Learning", result.nextDayClass.title);
        assertEquals("Tomorrow 10:00, Machine Learning", result.emptySubtitle);
    }

    @Test
    public void testMidnightRollover() {
        List<ClassEntry> timetable = createSampleTimetable();
        // Sunday night 23:59 (Day 0) -> all done / no classes Sunday
        CalculationResult sundayNight = NextClassCalculator.calculate(timetable, 0, 1439);
        assertEquals(StateType.NO_CLASSES_TODAY, sundayNight.stateType);
        assertEquals("Tomorrow 9:00, Data Structures", sundayNight.emptySubtitle);

        // Midnight rollover: Monday 00:00 (Day 1, minutes = 0)
        // Next class today should be Data Structures at 09:00
        CalculationResult mondayMorning = NextClassCalculator.calculate(timetable, 1, 0);
        assertEquals(StateType.NEXT, mondayMorning.stateType);
        assertNotNull(mondayMorning.primaryClass);
        assertEquals("Data Structures", mondayMorning.primaryClass.title);
        assertEquals(540, mondayMorning.minutesUntilNext);
        assertEquals("in 9h", mondayMorning.subtitleText);
    }

    @Test
    public void testOverlappingClasses() {
        List<ClassEntry> list = new ArrayList<>();
        // Two overlapping classes on Friday:
        // Class A started at 09:00 to 11:00
        // Class B started at 10:00 to 11:30
        list.add(new ClassEntry("c1", "Chemistry Lab", "CH101", 5, "09:00", "11:00", "Lab 1", "Lab"));
        list.add(new ClassEntry("c2", "Physics Seminar", "PH101", 5, "10:00", "11:30", "Hall A", "Theory"));

        // At 10:15 (615 minutes): Both are in progress!
        // Rule: Show the one that started first (Chemistry Lab started at 09:00)
        CalculationResult result = NextClassCalculator.calculate(list, 5, 615);

        assertEquals(StateType.NOW, result.stateType);
        assertNotNull(result.primaryClass);
        assertEquals("Chemistry Lab", result.primaryClass.title);
        assertEquals(45, result.minutesRemaining); // 11:00 (660) - 615 = 45m left
    }

    @Test
    public void testEmptyTimetable() {
        List<ClassEntry> emptyList = new ArrayList<>();
        CalculationResult result = NextClassCalculator.calculate(emptyList, 1, 600);

        assertEquals(StateType.EMPTY_TIMETABLE, result.stateType);
        assertEquals("EDUTRACK", result.badgeText);
        assertEquals("No classes", result.emptyTitle);
        assertEquals("Tap to open EduTrack", result.emptySubtitle);
    }

    @Test
    public void testNextWakeupCalculation() {
        List<ClassEntry> timetable = createSampleTimetable();
        // Monday 09:20 (560 minutes). Next boundary is Data Structures end at 10:30 (630 min = 70 mins away).
        // Since 70 mins > 15 mins fallback, wakeup should be now + 15 mins!
        long now = 1700000000000L;
        long wakeup = NextClassCalculator.calculateNextWakeupTimestamp(timetable, now);
        assertTrue(wakeup > now);
        assertTrue(wakeup <= now + 15 * 60 * 1000L);
    }
}
