import React from 'react';

interface EduInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  helperText?: string;
  icon?: React.ReactNode;
}

export const EduInput = React.forwardRef<HTMLInputElement, EduInputProps>(
  ({ label, error, hint, helperText, icon, className = '', ...props }, ref) => {
    const displayHint = helperText || hint;
    return (
      <div className="w-full font-sans">
        {label && (
          <label className="block text-[#98A2B3] font-medium text-xs mb-1.5 font-sans">
            {label}
          </label>
        )}

        <div className="relative flex items-center">
          {icon && (
            <div className="absolute left-3.5 text-[#98A2B3] pointer-events-none">
              {icon}
            </div>
          )}
          <input
            ref={ref}
            className={`w-full bg-[#171A20] border ${
              error
                ? 'border-[#D97979] focus:border-[#D97979] focus:ring-[#D97979]/20'
                : 'border-white/[0.05] focus:border-[#8EA6C4] focus:ring-[#8EA6C4]/25'
            } rounded-[18px] ${
              icon ? 'pl-10' : 'px-3.5'
            } py-2.5 text-xs text-[#F5F7FA] placeholder-[#98A2B3]/40 focus:outline-none focus:ring-2 shadow-neu-inset transition-all duration-250 font-sans ${className}`}
            {...props}
          />
        </div>

        {displayHint && !error && (
          <p className="text-[11px] text-[#98A2B3] mt-1 font-sans">{displayHint}</p>
        )}
        {error && (
          <p className="text-[11px] text-[#D97979] mt-1 font-sans">{error}</p>
        )}
      </div>
    );
  }
);

EduInput.displayName = 'EduInput';
