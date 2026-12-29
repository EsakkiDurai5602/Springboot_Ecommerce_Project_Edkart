/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Unified EDZIA Electric-Blue & Midnight-Navy Identity
        brand: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          300: '#93C5FD',
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8',
          800: '#1E40AF',
          900: '#1E3A8A',
          950: '#0B1633',
        },
        fintech: {
          navy: '#0B1220',
          navyDark: '#050B18',
          navyCard: '#0F172A',
          navyLight: '#1E293B',
          cyan: '#06B6D4',
          cyanLight: '#38BDF8',
          cyanDark: '#0891B2',
          gold: '#F59E0B',
          goldLight: '#FBBF24',
          emerald: '#10B981',
          rose: '#F43F5E',
        },
        coastal: {
          ivory: '#FAF8F3',
          sand: '#F5EFE4',
          sandSoft: '#FBF7F0',
          aqua: '#E6F7F5',
          seafoam: '#E4F6F0',
          sky: '#E8F4FD',
          ocean: '#DCEEFB',
          turquoise: '#0EA5A8',
          line: '#D3E5EC',
          ink: '#0E2438',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      boxShadow: {
        'fintech': '0 4px 20px -2px rgba(14, 36, 56, 0.07), 0 2px 6px -1px rgba(14, 165, 168, 0.05)',
        'fintech-lg': '0 14px 34px -6px rgba(14, 36, 56, 0.12), 0 4px 14px -2px rgba(37, 99, 235, 0.08)',
        'fintech-glow': '0 0 28px -5px rgba(37, 99, 235, 0.32)',
        'card-hover': '0 18px 36px -10px rgba(14, 116, 144, 0.18)',
        'coastal': '0 8px 28px -8px rgba(14, 36, 56, 0.08), 0 2px 8px -2px rgba(14, 165, 168, 0.06)',
      },
      animation: {
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.25s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'scale-in': 'scaleIn 0.2s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      }
    },
  },
  plugins: [],
};
