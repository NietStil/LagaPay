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
        // Ocean teal, the colours of the whole app. Hex values for props, and what each is for: kleuren.ts.
        ocean: {
          bg: '#0B132B',
          vlak: '#243052',
          lijn: '#3A506B',
          rand: '#6E89AB',
          accent: '#5BC0BE',
          tekst: '#F3F7FB',
          zacht: '#B7C2D6',
          geel: '#F2C14E',
          rood: '#C93540',
        },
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
