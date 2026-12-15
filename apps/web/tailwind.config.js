/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{vue,js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['Outfit', 'Inter', 'sans-serif'],
        sans: ['Inter', 'sans-serif'],
        serif: ['Newsreader', 'Georgia', 'serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        wala: {
          paper: '#FAF8F5',
          dot: '#E5DFD3',
          surface: '#FFFFFF',
          muted: '#EFECE6',
          quote: '#F4EFE6',
          divider: '#D6CFC4',
          ink: '#111827',
          'ink-secondary': '#374151',
          'ink-muted': '#6B7280',
          primary: '#E35336',
          'primary-hover': '#C2412B',
          'primary-soft': '#FFF2EE',
          'primary-dark': '#FF6446',
          system: '#2F6F73',
          'system-hover': '#245659',
          'system-soft': '#E7F2F2',
          highlight: '#FBECC8',
          in: '#059669',
          'in-soft': '#ECFDF5',
          out: '#DC2626',
          'out-soft': '#FEF2F2',
          // Alias temporales de compatibilidad mientras migra Fase 2
          hover: '#C2412B',
          soft: '#FFF2EE',
        },
      },
    },
  },
  plugins: [],
}