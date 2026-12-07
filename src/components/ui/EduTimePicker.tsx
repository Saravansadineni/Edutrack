import React, { useState, useRef, useCallback } from 'react';
import { Clock, ChevronUp, ChevronDown, Check, X, Plus, Minus } from 'lucide-react';
import { triggerHaptic } from '../../services/soundService';

interface EduTimePickerProps {
  value: string; // 'HH:MM' (24-hour format e.g. '09:30' or '14:15')
  onChange: (time: string) => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
}

type DialMode = 'hours' | 'minutes';

export const EduTimePicker: React.FC<EduTimePickerProps> = ({
  value,
  onChange,
  label,
  placeholder = 'Select time',
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [dialMode, setDialMode] = useState<DialMode>('hours');
  const [isDragging, setIsDragging] = useState(false);
  const dialRef = useRef<HTMLDivElement>(null);

  // Parse initial 24h string into 12h representation
  const parseTime = (timeStr: string) => {
    if (!timeStr || !timeStr.includes(':')) {
      return { hours24: 9, hours12: 9, minutes: 0, period: 'AM' as const };
    }
    const [h, m] = timeStr.split(':').map(Number);
    const hours24 = isNaN(h) ? 9 : h;
    const minutes = isNaN(m) ? 0 : m;
    const period = hours24 >= 12 ? ('PM' as const) : ('AM' as const);
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    return { hours24, hours12, minutes, period };
  };

  const initial = parseTime(value);
  const [selectedHour12, setSelectedHour12] = useState<number>(initial.hours12);
  const [selectedMinute, setSelectedMinute] = useState<number>(initial.minutes);
  const [selectedPeriod, setSelectedPeriod] = useState<'AM' | 'PM'>(initial.period);

  const openPicker = () => {
    if (disabled) return;
    const curr = parseTime(value);
    setSelectedHour12(curr.hours12);
    setSelectedMinute(curr.minutes);
    setSelectedPeriod(curr.period);
    setDialMode('hours');
    setIsOpen(true);
    triggerHaptic('short');
  };

  const handleConfirm = () => {
    let h24 = selectedHour12;
    if (selectedPeriod === 'PM' && h24 < 12) h24 += 12;
    if (selectedPeriod === 'AM' && h24 === 12) h24 = 0;

    const formattedH = String(h24).padStart(2, '0');
    const formattedM = String(selectedMinute).padStart(2, '0');
    onChange(`${formattedH}:${formattedM}`);
    triggerHaptic('short');
    setIsOpen(false);
  };

  const formatDisplay = (timeStr: string) => {
    if (!timeStr) return placeholder;
    const { hours12, minutes, period } = parseTime(timeStr);
    return `${String(hours12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
  };

  // Dial angle calculation from client coordinates
  const updateFromPointer = useCallback(
    (clientX: number, clientY: number, isFinalRelease = false) => {
      if (!dialRef.current) return;
      const rect = dialRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const dx = clientX - centerX;
      const dy = clientY - centerY;

      // Angle in degrees where 12 o'clock is 0 deg
      const angleRad = Math.atan2(dy, dx);
      let angleDeg = (angleRad * (180 / Math.PI) + 90 + 360) % 360;

      if (dialMode === 'hours') {
        let hour = Math.round(angleDeg / 30);
        if (hour === 0) hour = 12;
        setSelectedHour12(hour);
        triggerHaptic('short');
        if (isFinalRelease) {
          // Smooth transition to minute dial after setting hour
          setTimeout(() => setDialMode('minutes'), 180);
        }
      } else {
        // Minutes: exact 0..59 angle
        const minute = Math.round(angleDeg / 6) % 60;
        setSelectedMinute(minute);
        triggerHaptic('short');
      }
    },
    [dialMode]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY, false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updateFromPointer(e.clientX, e.clientY, false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    updateFromPointer(e.clientX, e.clientY, true);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  // Fine-tune minute adjustments
  const adjustMinute = (delta: number) => {
    setSelectedMinute((prev) => {
      let next = prev + delta;
      if (next >= 60) next = 0;
      if (next < 0) next = 59;
      return next;
    });
    triggerHaptic('short');
  };

  // Current dial hand angle in degrees
  const handAngle = dialMode === 'hours' ? selectedHour12 * 30 : selectedMinute * 6;

  // Render Hour Numbers (1-12)
  const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  // Render Minute Numbers (00, 05, 10, ... 55)
  const MINUTE_MARKS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  const DIAL_RADIUS = 88; // px from center

  return (
    <div className="w-full font-sans">
      {label && (
        <label className="block text-[#98A2B3] font-medium text-xs mb-1.5 font-sans">
          {label}
        </label>
      )}

      {/* Trigger Button: Apple / Linear minimal style */}
      <button
        type="button"
        onClick={openPicker}
        disabled={disabled}
        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[18px] bg-[#171A20] border border-white/[0.05] text-xs transition-all duration-250 ${
          disabled
            ? 'opacity-50 cursor-not-allowed'
            : 'hover:border-[#8EA6C4]/40 hover:bg-[#1D2128] active:opacity-90'
        } shadow-neu-inset`}
      >
        <div className="flex items-center space-x-2.5">
          <Clock className="w-4 h-4 text-[#8EA6C4]" />
          <span className="font-mono text-xs font-semibold text-[#F5F7FA]">
            {formatDisplay(value)}
          </span>
        </div>
        <span className="text-[11px] text-[#8EA6C4] font-medium px-2 py-0.5 rounded-full bg-[#252A33] border border-white/[0.05] shadow-neu-btn">
          Edit Dial
        </span>
      </button>

      {/* Interactive Dial Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in font-sans">
          <div className="bg-[#1D2128] border border-white/[0.06] rounded-t-[24px] sm:rounded-[22px] p-4 sm:p-6 w-full max-w-sm space-y-5 shadow-neu-floating relative max-h-[92vh] overflow-y-auto scrollbar-none transition-all duration-250">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.05] pb-3.5">
              <div>
                <h3 className="font-semibold text-sm text-[#F5F7FA] font-sans">Set Time Dial</h3>
                <p className="text-[11px] text-[#98A2B3]">
                  Drag or tap anywhere on the dial to pick any time
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl hover:bg-[#252A33] text-[#98A2B3] hover:text-[#F5F7FA] transition-all duration-250"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Digital Display & Mode Switcher */}
            <div className="flex items-center justify-center space-x-2">
              <div className="flex items-center bg-[#15171C] p-1 rounded-[18px] border border-white/[0.05] shadow-neu-inset">
                <button
                  type="button"
                  onClick={() => setDialMode('hours')}
                  className={`px-4 py-2 rounded-xl text-2xl font-mono font-bold transition-all duration-250 ${
                    dialMode === 'hours'
                      ? 'bg-[#252A33] text-[#F5F7FA] shadow-neu-btn border border-white/[0.05]'
                      : 'text-[#98A2B3] hover:text-[#F5F7FA]'
                  }`}
                >
                  {String(selectedHour12).padStart(2, '0')}
                </button>
                <span className="text-xl font-bold text-[#8EA6C4] px-1 animate-pulse">:</span>
                <button
                  type="button"
                  onClick={() => setDialMode('minutes')}
                  className={`px-4 py-2 rounded-xl text-2xl font-mono font-bold transition-all duration-250 ${
                    dialMode === 'minutes'
                      ? 'bg-[#252A33] text-[#F5F7FA] shadow-neu-btn border border-white/[0.05]'
                      : 'text-[#98A2B3] hover:text-[#F5F7FA]'
                  }`}
                >
                  {String(selectedMinute).padStart(2, '0')}
                </button>
              </div>

              {/* AM / PM Toggle */}
              <div className="flex flex-col bg-[#15171C] p-1 rounded-[18px] border border-white/[0.05] text-xs font-semibold font-sans shadow-neu-inset">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPeriod('AM');
                    triggerHaptic('short');
                  }}
                  className={`px-2.5 py-1 rounded-xl transition-all duration-250 ${
                    selectedPeriod === 'AM'
                      ? 'bg-[#252A33] text-[#F5F7FA] shadow-neu-btn'
                      : 'text-[#98A2B3] hover:text-[#F5F7FA]'
                  }`}
                >
                  AM
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPeriod('PM');
                    triggerHaptic('short');
                  }}
                  className={`px-2.5 py-1 rounded-xl transition-all duration-250 ${
                    selectedPeriod === 'PM'
                      ? 'bg-[#252A33] text-[#F5F7FA] shadow-neu-btn'
                      : 'text-[#98A2B3] hover:text-[#F5F7FA]'
                  }`}
                >
                  PM
                </button>
              </div>
            </div>

            {/* Mode Indicator Tabs */}
            <div className="flex rounded-[18px] bg-[#15171C] p-1 border border-white/[0.05] text-xs font-medium shadow-neu-inset">
              <button
                type="button"
                onClick={() => setDialMode('hours')}
                className={`flex-1 py-1.5 rounded-xl transition-all duration-250 ${
                  dialMode === 'hours'
                    ? 'bg-[#252A33] text-[#F5F7FA] font-semibold shadow-neu-btn'
                    : 'text-[#98A2B3] hover:text-[#F5F7FA]'
                }`}
              >
                Hour Dial (1–12)
              </button>
              <button
                type="button"
                onClick={() => setDialMode('minutes')}
                className={`flex-1 py-1.5 rounded-xl transition-all duration-250 ${
                  dialMode === 'minutes'
                    ? 'bg-[#252A33] text-[#F5F7FA] font-semibold shadow-neu-btn'
                    : 'text-[#98A2B3] hover:text-[#F5F7FA]'
                }`}
              >
                Minute Dial (00–59)
              </button>
            </div>

            {/* 360° Circular Analog Clock Dial Face */}
            <div className="flex justify-center py-2 select-none touch-none">
              <div
                ref={dialRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className="w-56 h-56 rounded-full bg-[#15171C] border border-white/[0.05] relative cursor-pointer shadow-neu-inset flex items-center justify-center transition-colors"
              >
                {/* Center Pivot Point */}
                <div className="w-3 h-3 rounded-full bg-[#8EA6C4] z-20 shadow-sm" />

                {/* Clock Hand Pointer */}
                <div
                  className="absolute w-0.5 bg-[#8EA6C4] origin-bottom z-10 pointer-events-none transition-transform duration-75"
                  style={{
                    height: `${DIAL_RADIUS}px`,
                    bottom: '50%',
                    left: 'calc(50% - 1px)',
                    transform: `rotate(${handAngle}deg)`,
                  }}
                >
                  {/* Outer Hand Indicator Node */}
                  <div className="absolute -top-3.5 -left-3.5 w-7 h-7 rounded-full bg-[#8EA6C4] text-[#15171C] flex items-center justify-center font-mono font-bold text-xs shadow-neu-accent">
                    {dialMode === 'hours'
                      ? selectedHour12
                      : String(selectedMinute).padStart(2, '0')}
                  </div>
                </div>

                {/* Dial Radial Numbers */}
                {dialMode === 'hours' ? (
                  HOURS.map((hr, i) => {
                    const angle = (i * 30 * Math.PI) / 180;
                    const x = DIAL_RADIUS * Math.sin(angle);
                    const y = -DIAL_RADIUS * Math.cos(angle);
                    const isSelected = selectedHour12 === hr;
                    return (
                      <span
                        key={hr}
                        className={`absolute w-6 h-6 flex items-center justify-center font-mono text-xs font-semibold rounded-full pointer-events-none transition-colors ${
                          isSelected ? 'text-transparent' : 'text-[#F5F7FA]'
                        }`}
                        style={{
                          transform: `translate(${x}px, ${y}px)`,
                        }}
                      >
                        {hr}
                      </span>
                    );
                  })
                ) : (
                  <>
                    {/* 60 Subtle Minute Ticks */}
                    {Array.from({ length: 60 }).map((_, m) => {
                      const angle = (m * 6 * Math.PI) / 180;
                      const tickR = m % 5 === 0 ? DIAL_RADIUS - 2 : DIAL_RADIUS;
                      const x = tickR * Math.sin(angle);
                      const y = -tickR * Math.cos(angle);
                      return (
                        <span
                          key={`tick-${m}`}
                          className={`absolute rounded-full pointer-events-none ${
                            m % 5 === 0
                              ? 'w-1 h-1 bg-[#98A2B3]'
                              : 'w-0.5 h-0.5 bg-[#252A33]'
                          }`}
                          style={{
                            transform: `translate(${x}px, ${y}px)`,
                          }}
                        />
                      );
                    })}

                    {/* Major 5-min numbers */}
                    {MINUTE_MARKS.map((m, i) => {
                      const angle = (i * 30 * Math.PI) / 180;
                      const x = (DIAL_RADIUS - 16) * Math.sin(angle);
                      const y = -(DIAL_RADIUS - 16) * Math.cos(angle);
                      const isSelected = selectedMinute === m;
                      return (
                        <span
                          key={`min-${m}`}
                          className={`absolute w-6 h-6 flex items-center justify-center font-mono text-[10px] font-semibold pointer-events-none ${
                            isSelected ? 'text-[#8EA6C4] font-bold' : 'text-[#98A2B3]'
                          }`}
                          style={{
                            transform: `translate(${x}px, ${y}px)`,
                          }}
                        >
                          {String(m).padStart(2, '0')}
                        </span>
                      );
                    })}
                  </>
                )}
              </div>
            </div>

            {/* Fine-Tune Minute Stepper Controls */}
            <div className="flex items-center justify-between px-2 pt-1 border-t border-white/[0.05] text-xs">
              <span className="text-[#98A2B3] font-medium font-sans">Fine-Tune Any Minute:</span>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => adjustMinute(-1)}
                  className="p-1.5 rounded-xl bg-[#171A20] hover:bg-[#252A33] text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset transition-all duration-250"
                  title="Subtract 1 minute"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono font-bold text-[#F5F7FA] px-2.5 py-0.5 rounded-lg bg-[#15171C] border border-white/[0.05] shadow-neu-inset">
                  {String(selectedMinute).padStart(2, '0')}m
                </span>
                <button
                  type="button"
                  onClick={() => adjustMinute(1)}
                  className="p-1.5 rounded-xl bg-[#171A20] hover:bg-[#252A33] text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset transition-all duration-250"
                  title="Add 1 minute"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-white/[0.05]">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2.5 rounded-[18px] bg-[#171A20] hover:bg-[#252A33] text-[#98A2B3] hover:text-[#F5F7FA] font-medium text-xs border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset transition-all duration-250"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="px-5 py-2.5 rounded-[18px] bg-[#8EA6C4] hover:bg-[#9DB4D1] text-[#15171C] font-semibold text-xs flex items-center space-x-1.5 shadow-neu-accent active:opacity-90 transition-all duration-250"
              >
                <Check className="w-4 h-4" />
                <span>Confirm Time</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
