/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        tandavBg: '#0D0D10',
        tandavSurface: '#17171C',
        tandavSurface2: '#1F1F26',
        tandavBorder: '#2C2C34',
        brandRed: '#E11D2E',
        redText: '#FF5A64',
        redTint: '#2A1216',
        tandavGold: '#E8B04B',
      },
      fontFamily: {
        sans: ['"Mukta"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Teko"', '"Mukta"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
