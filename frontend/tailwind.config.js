/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#eef2ff', 100: '#e0e7ff', 200: '#c5d1ff', 300: '#a1b3fc', 400: '#7b93f7', 500: '#5777ee', 600: '#3659e3', 700: '#2948c4', 800: '#263c9e', 900: '#25367c' },
        slate: { 50: '#f7f9fc', 100: '#eef2f7', 200: '#dce4ef', 300: '#c3cede', 400: '#8899b0', 500: '#60728b', 600: '#465a74', 700: '#30445f', 800: '#1d3049', 900: '#102238', 950: '#091728' },
        gray: { 50: '#f7f9fc', 100: '#eef2f7', 200: '#dce4ef', 300: '#c3cede', 400: '#8899b0', 500: '#60728b', 600: '#465a74', 700: '#30445f', 800: '#1d3049', 900: '#102238', 950: '#091728' },
      },
      borderRadius: {
        'card': '0.875rem',
        'card-lg': '1.125rem',
        'panel': '0.75rem',
      },
      boxShadow: {
        'sm': '0 1px 3px rgb(23 43 69 / 0.04)',
        'DEFAULT': '0 2px 6px -2px rgb(23 43 69 / 0.07)',
        'md': '0 3px 12px -4px rgb(23 43 69 / 0.09)',
        'lg': '0 8px 24px -8px rgb(23 43 69 / 0.13)',
        'xl': '0 14px 36px -12px rgb(23 43 69 / 0.17)',
        '2xl': '0 24px 64px -18px rgb(15 30 55 / 0.24)',
        'card': '0 2px 6px -2px rgb(23 43 69 / 0.06)',
        'card-hover': '0 5px 16px -5px rgb(23 43 69 / 0.13)',
        'elevated': '0 24px 64px -18px rgb(15 30 55 / 0.24), 0 4px 16px -4px rgb(15 30 55 / 0.08)',
        'sidebar': '4px 0 24px -8px rgb(15 30 55 / 0.2)',
      },
      transitionDuration: { 'ui': '160ms', 'smooth': '240ms' },
      transitionTimingFunction: { 'smooth': 'cubic-bezier(0.4, 0, 0.2, 1)' },
    },
  },
  plugins: [],
}
