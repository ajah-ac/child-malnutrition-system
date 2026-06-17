/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        // Deep teal + clay palette from the proposal (easy to retune here)
        teal: {
          50:  "#f0f5f4",
          100: "#d6e4e2",
          600: "#1f4e4a",
          700: "#173d3a",
          800: "#102b29",
          900: "#0a1c1b",
        },
        clay: {
          50:  "#faf3ef",
          100: "#f1ddd2",
          500: "#c06a4b",
          600: "#a8543a",
          700: "#8a4430",
        },
        sand: "#f7f4ef",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Fraunces", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};
