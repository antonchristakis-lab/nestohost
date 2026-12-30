/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        'dark-bg': '#0B0B0F',
        'dark-card': '#14141C',
        'dark-border': '#242433',
        'accent': '#9D174D',
        'text-primary': '#F3F4F6',
        'text-muted': '#9CA3AF',
      },
    },
  },
  plugins: [],
};