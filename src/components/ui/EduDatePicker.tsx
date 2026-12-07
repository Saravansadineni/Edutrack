import React, { useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X, Check } from 'lucide-react';
import { triggerHaptic } from '../../services/soundService';

interface EduDatePickerProps {
  value: string; // 'YYYY-MM-DD'
  onChange: (date: string) => void;
  label?: string;
  placeholder?: string;
  minDate?: string;
  disabled?: boolean;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const WEEK_DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export const EduDatePicker: React.FC<EduDatePickerProps> = ({
  value,
  onChange,
  label,
  placeholder = 'Select date',
  minDate,
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  // Parse current value or default to today
  const parseDate = (dStr: string) => {
    if (!dStr || !dStr.includes('-')) {
      return new Date();
    }
    const [y, m, d] = dStr.split('-').map(Number);
    const date = new Date(y, (m || 1) - 1, d || 1);
    return isNaN(date.getTime()) ? new Date() : date;
  };

  const initialDate = parseDate(value);
  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth()); // 0-11
  const [tempSelectedDate, setTempSelectedDate] = useState<string>(value || new Date().toISOString().slice(0, 10));

  const openPicker = () => {
    if (disabled) return;
    const curr = parseDate(value);
    setViewYear(curr.getFullYear());
    setViewMonth(curr.getMonth());
    setTempSelectedDate(value || new Date().toISOString().slice(0, 10));
    setIsOpen(true);
    triggerHaptic('short');
  };

  const handlePrevMonth = () => {
    triggerHaptic('short');
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    triggerHaptic('short');
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    const formattedY = viewYear;
    const formattedM = String(viewMonth + 1).padStart(2, '0');
    const formattedD = String(day).padStart(2, '0');
    const str = `${formattedY}-${formattedM}-${formattedD}`;
    setTempSelectedDate(str);
    triggerHaptic('short');
  };

  const handleConfirm = () => {
    onChange(tempSelectedDate);
    triggerHaptic('short');
    setIsOpen(false);
  };

  const handleQuickSelect = (daysOffset: number) => {
    const target = new Date();
    target.setDate(target.getDate() + daysOffset);
    const str = target.toISOString().slice(0, 10);
    setViewYear(target.getFullYear());
    setViewMonth(target.getMonth());
    setTempSelectedDate(str);
    triggerHaptic('short');
  };

  // Helper calculations for calendar matrix
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0 is Sunday
  const startingDayOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1; // 0 for Monday

  const todayStr = new Date().toISOString().slice(0, 10);

  const formatDisplay = (dStr: string) => {
    if (!dStr) return placeholder;
    const [y, m, d] = dStr.split('-').map(Number);
    if (!y || !m || !d) return dStr;
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <div className="w-full font-sans">
      {label && (
        <label className="block text-[#98A2B3] font-medium text-xs mb-1.5 font-sans">
          {label}
        </label>
      )}

      {/* Trigger Button */}
      <button
        type="button"
        onClick={openPicker}
        disabled={disabled}
        className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-[18px] bg-[#171A20] border border-white/[0.05] hover:border-[#8EA6C4]/40 focus:border-[#8EA6C4] focus:ring-1 focus:ring-[#8EA6C4]/25 text-left transition-all duration-250 shadow-neu-inset group"
      >
        <div className="flex items-center space-x-2.5">
          <CalendarIcon className="w-4 h-4 text-[#8EA6C4] transition-colors" />
          <span className={`text-xs font-medium ${value ? 'text-[#F5F7FA]' : 'text-[#98A2B3]'}`}>
            {formatDisplay(value)}
          </span>
        </div>
        <span className="text-[11px] font-mono text-[#98A2B3] bg-[#15171C] px-2 py-0.5 rounded-lg border border-white/[0.05]">
          {value || 'YYYY-MM-DD'}
        </span>
      </button>

      {/* Apple / Notion Minimal Date Picker Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in font-sans">
          <div className="bg-[#1D2128] border border-white/[0.06] rounded-[22px] p-5 w-full max-w-xs space-y-3.5 shadow-neu-floating relative">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/[0.05] pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-7 h-7 rounded-xl bg-[#252A33] text-[#8EA6C4] flex items-center justify-center border border-white/[0.05] shadow-neu-btn">
                  <CalendarIcon className="w-4 h-4" />
                </div>
                <h3 className="font-semibold text-sm text-[#F5F7FA] font-sans">Select Date</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl text-[#98A2B3] hover:text-[#F5F7FA] hover:bg-[#252A33] transition-all duration-250"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Presets */}
            <div className="flex items-center space-x-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => handleQuickSelect(0)}
                className="px-2.5 py-1 rounded-xl bg-[#171A20] text-[#98A2B3] hover:text-[#F5F7FA] hover:bg-[#252A33] border border-white/[0.05] text-[10px] font-medium shadow-neu-btn active:shadow-neu-inset transition-all duration-250"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => handleQuickSelect(1)}
                className="px-2.5 py-1 rounded-xl bg-[#171A20] text-[#98A2B3] hover:text-[#F5F7FA] hover:bg-[#252A33] border border-white/[0.05] text-[10px] font-medium shadow-neu-btn active:shadow-neu-inset transition-all duration-250"
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => handleQuickSelect(7)}
                className="px-2.5 py-1 rounded-xl bg-[#171A20] text-[#98A2B3] hover:text-[#F5F7FA] hover:bg-[#252A33] border border-white/[0.05] text-[10px] font-medium shadow-neu-btn active:shadow-neu-inset transition-all duration-250"
              >
                +1 Week
              </button>
            </div>

            {/* Month & Year Bar */}
            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 rounded-xl bg-[#171A20] hover:bg-[#252A33] text-[#98A2B3] hover:text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset transition-all duration-250"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-[#F5F7FA] font-sans tracking-wide">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 rounded-xl bg-[#171A20] hover:bg-[#252A33] text-[#98A2B3] hover:text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset transition-all duration-250"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Calendar Grid */}
            <div className="bg-[#15171C] rounded-[18px] p-2.5 border border-white/[0.05] shadow-neu-inset">
              {/* Day names header */}
              <div className="grid grid-cols-7 gap-1 text-center mb-1">
                {WEEK_DAYS.map((wd) => (
                  <span key={wd} className="text-[10px] font-mono font-semibold text-[#98A2B3]">
                    {wd}
                  </span>
                ))}
              </div>

              {/* Day cells */}
              <div className="grid grid-cols-7 gap-1">
                {/* Empty slots for starting offset */}
                {Array.from({ length: startingDayOffset }).map((_, idx) => (
                  <div key={`offset-${idx}`} className="h-7" />
                ))}

                {/* Day buttons */}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const dayNum = idx + 1;
                  const currentCellStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                  const isSelected = tempSelectedDate === currentCellStr;
                  const isToday = todayStr === currentCellStr;

                  return (
                    <button
                      key={dayNum}
                      type="button"
                      onClick={() => handleSelectDay(dayNum)}
                      className={`h-7 w-full text-xs font-mono rounded-lg flex items-center justify-center transition-all relative ${
                        isSelected
                          ? 'bg-[#8EA6C4] text-[#15171C] font-bold shadow-neu-accent scale-105'
                          : isToday
                          ? 'bg-[#252A33] text-[#F5F7FA] border border-[#8EA6C4] font-semibold'
                          : 'text-[#F5F7FA] hover:bg-[#252A33]'
                      }`}
                    >
                      <span>{dayNum}</span>
                      {isToday && !isSelected && (
                        <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-[#8EA6C4]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center space-x-2 pt-1 border-t border-white/[0.05]">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="flex-1 py-2 rounded-[18px] bg-[#171A20] text-[#98A2B3] hover:text-[#F5F7FA] hover:bg-[#252A33] border border-white/[0.05] text-xs font-medium shadow-neu-btn active:shadow-neu-inset transition-all duration-250"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="flex-1 py-2 rounded-[18px] bg-[#8EA6C4] hover:bg-[#9DB4D1] text-[#15171C] text-xs font-semibold flex items-center justify-center space-x-1 shadow-neu-accent active:opacity-90 transition-all duration-250"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Confirm</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
