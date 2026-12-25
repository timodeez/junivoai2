/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        blue: {
          50: '#f4f2ff', 100: '#eae5ff', 200: '#d7ceff', 300: '#b9a8ff',
          400: '#9b80ff', 500: '#795aff', 600: '#6046ed', 700: '#4f34cf',
          800: '#422bad', 900: '#352482', 950: '#23184e',
        },
        slate: { 50: '#f8f9fe', 100: '#eff1fa', 200: '#e1e4ef', 900: '#141933' },
      },
    },
  },
  plugins: [],
}
