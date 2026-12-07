import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface EduModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg';
}

export const EduModal: React.FC<EduModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  children,
  maxWidth = 'sm',
}) => {
  // Lock body scroll and listen for Escape key when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      document.body.classList.add('no-scroll');
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          onClose();
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = '';
        document.body.classList.remove('no-scroll');
        window.removeEventListener('keydown', handleKeyDown);
      };
    } else {
      document.body.style.overflow = '';
      document.body.classList.remove('no-scroll');
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidthClass =
    maxWidth === 'lg' ? 'max-w-lg' : maxWidth === 'md' ? 'max-w-md' : 'max-w-sm';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 font-sans animate-fade-in"
      style={{ background: 'rgba(0, 0, 0, 0.55)', backdropFilter: 'blur(4px)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} space-y-4 relative max-h-[90vh] overflow-y-auto scrollbar-none transition-all duration-200 rounded-t-[24px] sm:rounded-[20px] p-4 sm:p-5 pb-[max(1.25rem,calc(env(safe-area-inset-bottom,0px)+1rem))] sm:pb-5`}
        style={{
          background: 'var(--card)',
          border: '1px solid var(--line)',
          color: 'var(--ink)',
          boxShadow: '0 12px 36px rgba(0, 0, 0, 0.25)',
        }}
      >
        {/* Mobile Drag Indicator Handle */}
        <div
          className="sm:hidden w-10 h-1 rounded-full mx-auto -mt-1 mb-2"
          style={{ background: 'var(--line)' }}
        />

        {/* Modal Header */}
        {(title || icon) && (
          <div
            className="flex items-start justify-between pb-3"
            style={{ borderBottom: '1px solid var(--line)' }}
          >
            <div className="flex items-center space-x-3 min-w-0 flex-1 mr-2">
              {icon && (
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: 'var(--accsoft)',
                    color: 'var(--acc)',
                  }}
                >
                  {icon}
                </div>
              )}
              <div className="min-w-0">
                {title && (
                  <h3
                    className="font-bold text-sm tracking-tight truncate font-sans"
                    style={{ color: 'var(--ink)' }}
                  >
                    {title}
                  </h3>
                )}
                {subtitle && (
                  <p
                    className="text-xs mt-0.5 truncate font-sans"
                    style={{ color: 'var(--mut)' }}
                  >
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <button
              onClick={onClose}
              type="button"
              className="p-1.5 rounded-xl transition-all shrink-0 cursor-pointer"
              style={{ color: 'var(--mut)' }}
              title="Close Dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Modal Content */}
        <div className="pt-0.5" style={{ color: 'var(--ink)' }}>
          {children}
        </div>
      </div>
    </div>
  );
};
