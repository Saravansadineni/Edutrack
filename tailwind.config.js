/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#3B5BFF',
          hover: '#2949EB',
          text: 'var(--primary-text)',
          soft: 'var(--blue-soft)',
        },
        navy: '#14213D',
        amber: '#F5A524',
        success: {
          DEFAULT: '#1F9D6B',
          soft: 'var(--success-soft)',
          text: 'var(--success-text)',
        },
        warning: {
          DEFAULT: '#E08A00',
          soft: 'var(--warning-soft)',
          text: 'var(--warning-text)',
        },
        danger: {
          DEFAULT: '#D6385A',
          soft: 'var(--danger-soft)',
          text: 'var(--danger-text)',
        },
        neu: {
          bg: 'var(--bg)',
          surface: 'var(--card)',
          secondary: 'var(--card2)',
          inset: 'var(--soft)',
          text: 'var(--ink)',
          muted: 'var(--mut)',
          accent: '#3B5BFF',
          success: '#1F9D6B',
          error: '#D6385A',
          divider: 'var(--line)',
        },
        charcoal: {
          bg: 'var(--bg)',
          card: 'var(--card)',
          elevated: 'var(--card2)',
          border: 'var(--line)',
          muted: 'var(--mut)',
        },
        klas: {
          DEFAULT: '#3B5BFF',
          hover: '#2949EB',
          light: '#6E85FF',
          soft: 'var(--blue-soft)',
          border: 'var(--line)',
        },
        campus: {
          bg: 'var(--bg)',
          card: 'var(--card)',
          ink: 'var(--ink)',
          mut: 'var(--mut)',
          line: 'var(--line)',
          acc: 'var(--acc)',
          accsoft: 'var(--accsoft)',
          hero: 'var(--hero)',
          ok: 'var(--ok)',
          warn: 'var(--warn)',
          bad: 'var(--bad)',
        },
      },
      boxShadow: {
        'neu-raised': '0 4px 20px rgba(0, 0, 0, 0.08)',
        'neu-floating': '0 8px 32px rgba(0, 0, 0, 0.12)',
        'neu-inset': 'inset 0 2px 4px rgba(0, 0, 0, 0.06)',
        'neu-btn': '0 2px 8px rgba(59, 91, 255, 0.25)',
        'neu-accent': '0 4px 16px rgba(59, 91, 255, 0.35)',
        'card': '0 8px 35px rgba(20, 33, 61, 0.05)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ["'JetBrains Mono'", 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      fontSize: {
        'edu-title': ['28px', { lineHeight: '34px', letterSpacing: '-0.02em', fontWeight: '700' }],
        'edu-heading': ['16px', { lineHeight: '22px', letterSpacing: '-0.01em', fontWeight: '600' }],
        'edu-body': ['14px', { lineHeight: '20px', fontWeight: '400' }],
        'edu-caption': ['12px', { lineHeight: '16px', fontWeight: '500' }],
      },
      borderRadius: {
        'card': '16px',
        'button': '12px',
        'input': '10px',
        'pill': '9999px',
        'neu': '16px',
        '2xl': '16px',
        '3xl': '20px',
      },
      transitionDuration: {
        '220': '220ms',
        '250': '250ms',
      },
      transitionTimingFunction: {
        'ease-out-custom': 'ease-out',
      },
    },
  },
  plugins: [],
}

