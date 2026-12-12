/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#0B1613",
        forest: "#064E3B",
        emeraldAccent: "#34D399",
        mutedGold: "#D4AF77",
        saffron: "#E88B2E",
        warmIvory: "#F8F5ED",
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', '"Noto Sans Devanagari"', "system-ui", "sans-serif"],
      },
      boxShadow: {
        premium: "0 12px 36px -12px rgba(6, 78, 59, 0.16)",
        darkPremium: "0 16px 40px -12px rgba(0, 0, 0, 0.55)",
      },
    },
  },
  plugins: [],
};
