import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { triggerHaptic } from '../../services/soundService';

export interface SelectOption {
  value: string | number;
  label: string;
  icon?: React.ReactNode;
}

interface EduSelectProps {
  value: string | number;
  onChange: (val: any) => void;
  options: SelectOption[];
  label?: string;
  placeholder?: string;
  disabled?: boolean;
}

export const EduSelect: React.FC<EduSelectProps> = ({
  value,
  onChange,
  options,
  label,
  placeholder = 'Select option',
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => String(opt.value) === String(value));

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (val: string | number) => {
    triggerHaptic('short');
    onChange(val);
    setIsOpen(false);
  };

  return (
    <div className="w-full relative font-sans" ref={containerRef}>
      {label && (
        <label className="block text-[#98A2B3] font-medium text-xs mb-1.5 font-sans">
          {label}
        </label>
      )}

      {/* Select Field Trigger */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            triggerHaptic('short');
            setIsOpen(!isOpen);
          }
        }}
        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[18px] bg-[#171A20] border border-white/[0.05] hover:border-[#8EA6C4]/40 focus:border-[#8EA6C4] focus:ring-1 focus:ring-[#8EA6C4]/25 text-left transition-all duration-250 shadow-neu-inset ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer active:opacity-90'
        }`}
      >
        <div className="flex items-center space-x-2 truncate">
          {selectedOption?.icon && <span className="text-[#8EA6C4]">{selectedOption.icon}</span>}
          <span className={`text-xs font-medium font-sans ${selectedOption ? 'text-[#F5F7FA]' : 'text-[#98A2B3]'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[#98A2B3] transition-transform duration-250 ${
            isOpen ? 'rotate-180 text-[#8EA6C4]' : ''
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1.5 py-1.5 bg-[#1D2128] border border-white/[0.06] rounded-[20px] shadow-neu-floating max-h-60 overflow-y-auto scrollbar-none animate-fade-in">
          {options.map((opt) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => handleSelect(opt.value)}
                className={`w-full flex items-center justify-between px-3.5 py-2 text-left text-xs font-sans transition-all duration-250 ${
                  isSelected
                    ? 'bg-[#252A33] text-[#F5F7FA] font-semibold'
                    : 'text-[#98A2B3] hover:text-[#F5F7FA] hover:bg-[#252A33]/70'
                }`}
              >
                <div className="flex items-center space-x-2 truncate">
                  {opt.icon && <span className="text-[#8EA6C4]">{opt.icon}</span>}
                  <span>{opt.label}</span>
                </div>
                {isSelected && <Check className="w-3.5 h-3.5 text-[#8EA6C4] ml-2 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
