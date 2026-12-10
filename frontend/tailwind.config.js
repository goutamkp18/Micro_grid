/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: '#181E1E',
        glassBase: '#303B3B',
        glassElevated: '#252E2E',
        ivory: '#F3F0E8',
        brand: '#F4510B',
        safe: '#22C55E',
        solar: '#FACC15',
        load: '#38BDF8',
        gridRose: '#FB7185',
        muted: '#9CAAAA',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
