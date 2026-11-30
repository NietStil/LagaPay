/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/lib/**/*.{ts,tsx}",
    "./src/hooks/**/*.{ts,tsx}",
  ],
  // 'class' instead of the default 'media': with 'media', NativeWind on web throws
  // "Cannot manually set color scheme" at startup. The app is dark-only and uses no dark: classes.
  darkMode: 'class',
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        lagared: {
          DEFAULT: '#ea1a35',
          light: '#f48a97',
          dark: '#b2071b',
        },
      },
    },
  },
  plugins: [],
};
