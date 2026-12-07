import React from 'react';
import { Check } from 'lucide-react';
import { triggerHaptic } from '../../services/soundService';

interface EduCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string | React.ReactNode;
  description?: string;
  disabled?: boolean;
  className?: string;
}

export const EduCheckbox: React.FC<EduCheckboxProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className = '',
}) => {
  const handleClick = () => {
    if (disabled) return;
    triggerHaptic('short');
    onChange(!checked);
  };

  return (
    <div
      onClick={handleClick}
      className={`flex items-start space-x-2.5 cursor-pointer select-none font-sans ${
        disabled ? 'opacity-50 cursor-not-allowed' : ''
      } ${className}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        disabled={disabled}
        className={`w-5 h-5 mt-0.5 rounded-lg flex items-center justify-center transition-all duration-250 shrink-0 border ${
          checked
            ? 'bg-[#8EA6C4] border-[#8EA6C4] text-[#15171C] shadow-neu-accent'
            : 'bg-[#171A20] border-white/[0.05] shadow-neu-inset hover:border-[#8EA6C4]/50 text-transparent'
        }`}
      >
        <Check className={`w-3.5 h-3.5 stroke-[3] transition-transform duration-250 ${checked ? 'scale-100' : 'scale-0'}`} />
      </button>
      {(label || description) && (
        <div className="flex-1">
          {label && (
            <span className="text-xs font-semibold text-[#F5F7FA] font-sans block">{label}</span>
          )}
          {description && (
            <span className="text-[11px] text-[#98A2B3] font-sans block mt-0.5">{description}</span>
          )}
        </div>
      )}
    </div>
  );
};
