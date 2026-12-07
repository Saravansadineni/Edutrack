import React, { useState, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  Plus,
  RotateCw,
  TrendingUp,
  MapPin,
  Tag,
} from 'lucide-react';
import { ClassItem } from '../types';
import { triggerHaptic } from '../services/soundService';

interface ScheduleViewProps {
  classes: ClassItem[];
  onAddClass: () => void;
  onSelectClassDetails: (classItem: ClassItem) => void;
  onNavigateToImport?: () => void;
}

const formatTo12Hour = (timeStr?: string): string => {
  if (!timeStr) return '';
  const trimmed = timeStr.trim();
  if (/am|pm/i.test(trimmed)) return trimmed;
  const [hStr, mStr] = trimmed.split(':');
  if (hStr === undefined || mStr === undefined) return trimmed;
  let h = parseInt(hStr, 10);
  const m = mStr.padStart(2, '0');
  if (isNaN(h)) return trimmed;
  const period = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${period}`;
};

const getSlotLine = (cls: ClassItem): string => {
  if (cls.notes && cls.notes.trim()) return cls.notes.trim();
  if (cls.slot && cls.slot.trim()) return cls.slot.trim();
  if (cls.classType === 'lab') return 'L1+L2';
  return 'B1+TB1';
};

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  classes,
  onAddClass,
  onSelectClassDetails,
}) => {
  const todayDay = new Date().getDay();
  const [selectedDay, setSelectedDay] = useState<number>(todayDay);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Compute dates for the current week (Monday through Sunday)
  const weekDays = useMemo(() => {
    const now = new Date();
    const currentDay = now.getDay();
    const mondayOffset = (currentDay + 6) % 7; // Days since Monday
    const monday = new Date(now);
    monday.setDate(now.getDate() - mondayOffset);

    const orderedDays = [
      { id: 1, label: 'Mon', name: 'Monday' },
      { id: 2, label: 'Tue', name: 'Tuesday' },
      { id: 3, label: 'Wed', name: 'Wednesday' },
      { id: 4, label: 'Thu', name: 'Thursday' },
      { id: 5, label: 'Fri', name: 'Friday' },
      { id: 6, label: 'Sat', name: 'Saturday' },
      { id: 0, label: 'Sun', name: 'Sunday' },
    ];

    return orderedDays.map((d, index) => {
      const dayDate = new Date(monday);
      dayDate.setDate(monday.getDate() + index);
      return {
        ...d,
        dateNum: dayDate.getDate(),
      };
    });
  }, []);

  // Calculate overall attendance for the summary bar
  const { totalAttended, totalClasses, overallAttendancePct } = useMemo(() => {
    let attended = 0;
    let total = 0;
    classes.forEach((c) => {
      if (typeof c.attendanceTotal === 'number' && c.attendanceTotal > 0) {
        attended += c.attendancePresent || 0;
        total += c.attendanceTotal;
      }
    });
    const pct = total > 0 ? Math.round((attended / total) * 100) : 85;
    return { totalAttended: attended, totalClasses: total, overallAttendancePct: pct };
  }, [classes]);

  const dayClasses = classes
    .filter((c) => c.dayOfWeek === selectedDay)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const selectedDayObj = weekDays.find((d) => d.id === selectedDay) || weekDays[0];
  const isSelectedDayToday = selectedDay === todayDay;

  const handleRefresh = () => {
    triggerHaptic('short');
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
    }, 600);
  };

  return (
    <div className="flex-1 w-full max-w-xl mx-auto px-4 py-4 space-y-4 pb-28 font-sans overflow-x-hidden">
      {/* 1. Header: High-contrast title & Secondary Action Buttons */}
      <div className="flex items-start justify-between gap-2 pt-1 pb-1">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white truncate font-sans">
            Timetable
          </h1>
          <p className="text-sm text-[var(--mut)] font-normal mt-0.5 truncate font-sans">
            {dayClasses.length > 0
              ? `You have ${dayClasses.length} ${dayClasses.length === 1 ? 'class' : 'classes'} ${isSelectedDayToday ? 'Today' : `on ${selectedDayObj.name}`}`
              : `${isSelectedDayToday ? 'No classes Today' : `No classes on ${selectedDayObj.name}`}`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
          <button
            type="button"
            onClick={onAddClass}
            className="timetable-action-btn w-10 h-10 rounded-xl hover:text-[var(--ink)] transition-colors flex items-center justify-center min-h-[40px] min-w-[40px] cursor-pointer"
            title="Add class"
            aria-label="Add class"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            className={`timetable-action-btn w-10 h-10 rounded-xl hover:text-[var(--ink)] transition-colors flex items-center justify-center min-h-[40px] min-w-[40px] cursor-pointer ${
              isRefreshing ? 'animate-spin' : ''
            }`}
            title="Refresh timetable"
            aria-label="Refresh timetable"
          >
            <RotateCw className="w-4 h-4 stroke-[2]" />
          </button>
        </div>
      </div>

      {/* 2. Attendance Summary Bar */}
      <div className="p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0">
            {overallAttendancePct}%
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--ink)] truncate">Overall Attendance</p>
            <p className="text-[11px] text-[var(--mut)] truncate">
              {overallAttendancePct >= 75 ? 'Safe: Above 75% requirement' : 'Below 75% target threshold'}
            </p>
          </div>
        </div>
        <div className="w-24 h-2 bg-[var(--card2)] rounded-full overflow-hidden border border-[var(--line)] shrink-0">
          <div
            className={`h-full rounded-full transition-all duration-500 ${overallAttendancePct >= 75 ? 'bg-emerald-500' : 'bg-rose-500'}`}
            style={{ width: `${Math.min(100, overallAttendancePct)}%` }}
          />
        </div>
      </div>

      {/* 3. Day Selector: Mon 12 through Sun 18 */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2 w-full my-2">
        {weekDays.map((d) => {
          const isSelected = selectedDay === d.id;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                triggerHaptic('short');
                setSelectedDay(d.id);
              }}
              className={`timetable-day-btn py-1.5 h-auto min-h-[48px] rounded-xl sm:rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-all ${
                isSelected ? 'on' : ''
              }`}
              aria-label={`${d.name} ${d.dateNum}`}
            >
              <span className="text-[10px] font-semibold uppercase">{d.label}</span>
              <span className="text-xs sm:text-sm font-bold mt-0.5">{d.dateNum}</span>
            </button>
          );
        })}
      </div>

      {/* 4. Timeline Classes List */}
      {dayClasses.length > 0 ? (
        <div className="relative pt-2">
          {/* Continuous vertical timeline line connecting dots */}
          <div
            className="absolute left-[6.5px] top-4 bottom-8 w-[2px] bg-[var(--line)] pointer-events-none"
            aria-hidden="true"
          />

          <div className="space-y-4 sm:space-y-5">
            {dayClasses.map((cls) => {
              return (
                <div
                  key={cls.id}
                  className="relative flex items-start gap-2.5 sm:gap-3.5"
                >
                  {/* Timeline Node Dot */}
                  <div className="relative z-10 mt-1 shrink-0">
                    <div className="w-3.5 h-3.5 rounded-full border-2 border-[var(--acc)] bg-[var(--card)] flex items-center justify-center">
                      <div className="w-1.5 h-1.5 rounded-full bg-[var(--acc)]" />
                    </div>
                  </div>

                  {/* Time Column (Start & End) */}
                  <div className="shrink-0 w-16 sm:w-20 pt-0.5">
                    <div className="text-xs sm:text-sm font-semibold text-[var(--ink)] leading-tight font-sans">
                      {formatTo12Hour(cls.startTime)}
                    </div>
                    <div className="text-[11px] sm:text-xs text-[var(--mut)] leading-tight font-sans mt-0.5 sm:mt-1">
                      {formatTo12Hour(cls.endTime)}
                    </div>
                  </div>

                  {/* Class Card */}
                  <div
                    onClick={() => {
                      triggerHaptic('short');
                      onSelectClassDetails(cls);
                    }}
                    className="flex-1 min-w-0 bg-[var(--card)] border border-[var(--line)] hover:border-[var(--acc)] rounded-2xl p-3.5 sm:p-4 shadow-xs cursor-pointer transition-all space-y-2"
                  >
                    {/* Header: Code Pill + Component + Title */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-[var(--accsoft)] text-[var(--acc)] font-mono text-xs font-bold shrink-0">
                            {cls.code || 'COURSE'}
                          </span>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md uppercase ${
                            (cls.classType || '').toLowerCase().includes('lab')
                              ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400'
                              : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                          }`}>
                            {cls.classType || 'THEORY'}
                          </span>
                        </div>
                        <h3 className="text-[var(--ink)] font-bold text-sm sm:text-[15px] leading-snug tracking-tight truncate mt-1">
                          {cls.title}
                        </h3>
                        {cls.instructor && (
                          <p className="text-[var(--mut)] text-xs leading-tight truncate mt-0.5">
                            {cls.instructor}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Grouped Horizontal Metadata Chips */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--line)]">
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--card2)] text-[var(--ink)] text-[11px] font-medium border border-[var(--line)]">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{cls.room || 'Room TBA'}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--card2)] text-[var(--ink)] text-[11px] font-medium border border-[var(--line)] font-mono">
                        <Tag className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>Slot {getSlotLine(cls)}</span>
                      </span>
                      {cls.attendanceTotal !== undefined && cls.attendanceTotal > 0 && (
                        <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold ${
                          Math.round(((cls.attendancePresent || 0) / cls.attendanceTotal) * 100) >= 75
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        }`}>
                          {Math.round(((cls.attendancePresent || 0) / cls.attendanceTotal) * 100)}% Attendance
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="p-8 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center space-y-3">
          <CalendarIcon className="w-10 h-10 text-[var(--mut)] mx-auto opacity-40" />
          <p className="text-sm font-semibold text-[var(--ink)]">
            {isSelectedDayToday ? 'No classes Today' : `No classes on ${selectedDayObj.name}`}
          </p>
          <p className="text-xs text-[var(--mut)]">
            Enjoy your free time or add a new lecture/lab session.
          </p>
          <button
            type="button"
            onClick={onAddClass}
            className="timetable-primary-btn mt-2 px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Class</span>
          </button>
        </div>
      )}
    </div>
  );
};
