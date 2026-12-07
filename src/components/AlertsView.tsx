import React from 'react';
import {
  Bell,
  Clock,
  Calendar,
  AlertTriangle,
  Play,
  Sliders,
  ArrowLeft,
  GraduationCap,
} from 'lucide-react';
import { ClassItem, Assignment, ExamItem, AlarmSettings } from '../types';
import { playAlarmSound, triggerHaptic } from '../services/soundService';

interface AlertsViewProps {
  classes: ClassItem[];
  assignments: Assignment[];
  exams: ExamItem[];
  settings: AlarmSettings;
  onOpenSettings: () => void;
  onBack?: () => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({
  classes,
  assignments,
  exams,
  settings,
  onOpenSettings,
  onBack,
}) => {
  const handleTestSound = () => {
    playAlarmSound(settings.soundTone, settings.volume);
    triggerHaptic('alarm');
  };

  const currentDayOfWeek = new Date().getDay();
  const todayClasses = classes
    .filter((c) => c.dayOfWeek === currentDayOfWeek)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const pendingAssignments = assignments
    .filter((a) => !a.completed)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <div className="space-y-4 pb-28 font-sans">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          {onBack && (
            <button
              onClick={onBack}
              className="p-2 rounded-xl bg-[#1D2128] hover:bg-[#252A33] text-[#98A2B3] hover:text-[#F5F7FA] border border-white/[0.06] transition-all cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <h2 className="text-xl font-semibold text-[#F5F7FA] tracking-tight">
              Notifications & Alarms
            </h2>
            <p className="text-xs text-[#98A2B3]">
              Active class chimes, timetable alerts & deadlines
            </p>
          </div>
        </div>

        <button
          onClick={onOpenSettings}
          className="px-3.5 py-2 rounded-[18px] bg-[#1D2128] hover:bg-[#252A33] text-[#F5F7FA] border border-white/[0.06] shadow-neu-btn active:shadow-neu-inset active:scale-[0.98] transition-all flex items-center space-x-1.5 text-xs font-medium"
        >
          <Sliders className="w-3.5 h-3.5 text-[#8EA6C4]" />
          <span>Config</span>
        </button>
      </div>

      {/* Alarm Status Banner Card */}
      <div className="p-4 rounded-[22px] bg-[#1D2128] border border-white/[0.05] space-y-3.5 shadow-neu-raised relative overflow-hidden">
        <div className="flex items-center justify-between relative z-10">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-[18px] bg-[#171A20] text-[#8EA6C4] flex items-center justify-center border border-white/[0.05] shadow-neu-inset">
              <Bell className="w-5 h-5 text-[#8EA6C4]" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h4 className="text-sm font-semibold text-[#F5F7FA]">
                  EduTrack Alarm Engine
                </h4>
                <span className="text-[10px] font-semibold text-[#86A88D] bg-[#86A88D]/15 border border-[#86A88D]/25 px-2 py-0.5 rounded-full">
                  Live
                </span>
              </div>
              <p className="text-[11px] text-[#98A2B3] mt-0.5">
                Chimes {settings.leadMinutes}m before every upcoming lecture
              </p>
            </div>
          </div>

          <button
            onClick={handleTestSound}
            className="px-3.5 py-1.5 rounded-[18px] bg-[#8EA6C4] hover:bg-[#9eb4cf] text-[#15171C] text-xs font-semibold flex items-center space-x-1.5 shadow-neu-accent active:shadow-neu-inset active:scale-[0.98] transition-all"
            title="Test Alarm Chime"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Test Chime</span>
          </button>
        </div>

        <div className="flex items-center space-x-3 pt-2.5 border-t border-white/[0.05] text-[11px] text-[#98A2B3]">
          <span>
            Tone: <strong className="text-[#F5F7FA] capitalize">{settings.soundTone}</strong>
          </span>
          <span>•</span>
          <span>
            Vibration: <strong className="text-[#F5F7FA]">{settings.vibrationEnabled ? 'Active' : 'Off'}</strong>
          </span>
          <span>•</span>
          <span>
            Status Bar: <strong className="text-[#F5F7FA]">{settings.notificationsEnabled ? 'Active' : 'Muted'}</strong>
          </span>
        </div>
      </div>

      {/* Today's Class Alerts */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-[#98A2B3] uppercase tracking-wider flex items-center space-x-1.5">
          <Clock className="w-3.5 h-3.5 text-[#8EA6C4]" />
          <span>Today's Class Alarm Timetable ({todayClasses.length})</span>
        </h3>

        {todayClasses.length === 0 ? (
          <div className="p-6 rounded-[22px] bg-[#1D2128] border border-white/[0.05] shadow-neu-raised text-center text-xs text-[#98A2B3]">
            No classes scheduled today. Alarms will automatically fire on your next active class day.
          </div>
        ) : (
          todayClasses.map((cls) => (
            <div
              key={cls.id}
              className="p-3.5 rounded-[22px] bg-[#1D2128] border border-white/[0.05] flex items-center justify-between text-xs shadow-neu-raised hover:border-white/[0.08] transition-colors"
            >
              <div className="flex items-center space-x-3 min-w-0 flex-1 mr-2">
                <div className="w-2.5 h-2.5 rounded-full bg-[#86A88D] shadow-sm" />
                <div className="min-w-0">
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-[#F5F7FA] truncate">
                      {cls.title}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-[12px] bg-[#171A20] text-[#8EA6C4] border border-white/[0.05] shadow-neu-inset">
                      {cls.code}
                    </span>
                  </div>
                  <p className="text-[#98A2B3] mt-0.5">
                    Starts at <strong className="text-[#F5F7FA] font-mono">{cls.startTime}</strong> in {cls.room || 'Classroom'}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="text-[10px] font-semibold text-[#86A88D] bg-[#86A88D]/15 border border-[#86A88D]/25 px-2.5 py-1 rounded-full">
                  Alarm Armed
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Upcoming Deadlines Alert */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-[#98A2B3] uppercase tracking-wider flex items-center space-x-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-[#8EA6C4]" />
          <span>Upcoming Assignment & Exam Alerts</span>
        </h3>

        {pendingAssignments.length === 0 && exams.length === 0 ? (
          <div className="p-6 rounded-[22px] bg-[#1D2128] border border-white/[0.05] shadow-neu-raised text-center text-xs text-[#98A2B3]">
            No pending assignment deadlines or exam dates. You're all clear!
          </div>
        ) : (
          <div className="space-y-2">
            {pendingAssignments.slice(0, 4).map((task) => (
              <div
                key={task.id}
                className="p-3.5 rounded-[22px] bg-[#1D2128] border border-white/[0.05] flex items-center justify-between text-xs shadow-neu-raised"
              >
                <div className="flex items-center space-x-3 min-w-0 flex-1 mr-2">
                  <div className="w-8 h-8 rounded-[14px] bg-[#171A20] text-[#8EA6C4] flex items-center justify-center shrink-0 border border-white/[0.05] shadow-neu-inset">
                    <Calendar className="w-4 h-4 text-[#8EA6C4]" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-[#F5F7FA] truncate">{task.title}</p>
                    <p className="text-[11px] text-[#98A2B3]">
                      Due: {task.dueDate} • {task.courseCode}
                    </p>
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-medium uppercase shrink-0 ${
                    task.priority === 'urgent'
                      ? 'bg-[#D97979]/15 text-[#D97979] border border-[#D97979]/25'
                      : task.priority === 'high'
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                      : 'bg-[#171A20] text-[#98A2B3] border border-white/[0.05] shadow-neu-inset'
                  }`}
                >
                  {task.priority}
                </span>
              </div>
            ))}

            {exams.map((ex) => (
              <div
                key={ex.id}
                className="p-3.5 rounded-[22px] bg-[#1D2128] border border-white/[0.05] flex items-center justify-between text-xs shadow-neu-raised"
              >
                <div className="flex items-center space-x-3 min-w-0 flex-1 mr-2">
                  <div className="w-8 h-8 rounded-[14px] bg-[#171A20] text-[#8EA6C4] flex items-center justify-center shrink-0 border border-white/[0.05] shadow-neu-inset">
                    <GraduationCap className="w-4 h-4 text-[#8EA6C4]" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-[#F5F7FA] truncate">{ex.title}</p>
                    <p className="text-[11px] text-[#98A2B3]">
                      Exam Date: {ex.examDate} • {ex.room || 'Hall'}
                    </p>
                  </div>
                </div>

                <span className="px-2.5 py-1 rounded-full text-[10px] font-medium uppercase bg-[#171A20] text-[#8EA6C4] border border-white/[0.05] shadow-neu-inset shrink-0">
                  Exam
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
