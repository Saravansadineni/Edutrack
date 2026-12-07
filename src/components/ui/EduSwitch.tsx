import React from 'react';
import { triggerHaptic } from '../../services/soundService';

interface EduSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}

export const EduSwitch: React.FC<EduSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}) => {
  const handleToggle = () => {
    if (disabled) return;
    triggerHaptic('short');
    onChange(!checked);
  };

  return (
    <div
      onClick={handleToggle}
      className={`flex items-center justify-between py-2 cursor-pointer select-none font-sans ${
        disabled ? 'opacity-50 cursor-not-allowed' : ''
      }`}
    >
      {(label || description) && (
        <div className="mr-3 flex-1">
          {label && <p className="text-xs font-semibold text-[#F5F7FA] font-sans">{label}</p>}
          {description && <p className="text-[11px] text-[#98A2B3] font-sans mt-0.5">{description}</p>}
        </div>
      )}

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-all duration-250 ease-in-out border ${
          checked
            ? 'bg-[#8EA6C4] border-[#8EA6C4] shadow-neu-accent'
            : 'bg-[#171A20] border-white/[0.05] shadow-neu-inset'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full transition duration-250 ease-in-out shadow-sm ${
            checked ? 'translate-x-6 bg-[#15171C]' : 'translate-x-1 bg-[#98A2B3]'
          }`}
        />
      </button>
    </div>
  );
};
