import React from 'react';

interface EduTextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const EduTextArea = React.forwardRef<HTMLTextAreaElement, EduTextAreaProps>(
  ({ label, error, hint, className = '', rows = 3, ...props }, ref) => {
    return (
      <div className="w-full font-sans">
        {label && (
          <label className="block text-[#98A2B3] font-medium text-xs mb-1.5 font-sans">
            {label}
          </label>
        )}

        <textarea
          ref={ref}
          rows={rows}
          className={`w-full bg-[#171A20] border ${
            error
              ? 'border-[#D97979] focus:border-[#D97979] focus:ring-[#D97979]/20'
              : 'border-white/[0.05] focus:border-[#8EA6C4] focus:ring-[#8EA6C4]/25'
          } rounded-[18px] px-3.5 py-2.5 text-xs text-[#F5F7FA] placeholder-[#98A2B3]/40 focus:outline-none focus:ring-2 shadow-neu-inset transition-all duration-250 font-sans resize-none ${className}`}
          {...props}
        />

        {hint && !error && (
          <p className="text-[11px] text-[#98A2B3] mt-1 font-sans">{hint}</p>
        )}
        {error && (
          <p className="text-[11px] text-[#D97979] mt-1 font-sans">{error}</p>
        )}
      </div>
    );
  }
);

EduTextArea.displayName = 'EduTextArea';
