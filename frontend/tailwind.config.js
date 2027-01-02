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
      // Aspectul 1.21: griuri neutre, un singur accent (petrol, sub numele „indigo”) și albastru numai pentru stări.
      colors: {
        brand: { 50: '#eef5f5', 100: '#dcebec', 200: '#bcd8da', 300: '#8fbec2', 400: '#4e9399', 500: '#22757c', 600: '#0d5f66', 700: '#0a4b51', 800: '#083d42', 900: '#072f33', 950: '#051f22' },
        indigo: { 50: '#eef5f5', 100: '#dcebec', 200: '#bcd8da', 300: '#8fbec2', 400: '#4e9399', 500: '#22757c', 600: '#0d5f66', 700: '#0a4b51', 800: '#083d42', 900: '#072f33', 950: '#051f22' },
        blue: { 50: '#edf3fa', 100: '#dbe7f5', 200: '#bdd2ec', 300: '#94b5de', 400: '#6391cd', 500: '#3a72c9', 600: '#2f61b0', 700: '#274f8f', 800: '#213f70', 900: '#1c3357', 950: '#122138' },
        slate: { 50: '#f6f7f7', 100: '#eceeed', 200: '#d9dddc', 300: '#c1c8c7', 400: '#788386', 500: '#5d676a', 600: '#465053', 700: '#333c3f', 800: '#242b2e', 900: '#1a1f21', 950: '#101415' },
        gray: { 50: '#f6f7f7', 100: '#eceeed', 200: '#d9dddc', 300: '#c1c8c7', 400: '#788386', 500: '#5d676a', 600: '#465053', 700: '#333c3f', 800: '#242b2e', 900: '#1a1f21', 950: '#101415' },
      },
      borderRadius: { sm: '2px', DEFAULT: '3px', md: '3px', lg: '3px', xl: '3px', '2xl': '4px', '3xl': '4px', card: '3px', 'card-lg': '4px', panel: '3px' },
      boxShadow: {
        sm: 'none', DEFAULT: 'none', card: 'none',
        md: '0 4px 12px -6px rgb(20 25 27 / 0.3)',
        'card-hover': '0 4px 12px -6px rgb(20 25 27 / 0.3)',
        lg: '0 8px 24px -10px rgb(20 25 27 / 0.35)',
        xl: '0 14px 36px -12px rgb(20 25 27 / 0.4)',
        '2xl': '0 22px 60px -14px rgb(0 0 0 / 0.5)',
        elevated: '0 22px 60px -14px rgb(0 0 0 / 0.5)',
        sidebar: '4px 0 24px -8px rgb(20 25 27 / 0.3)',
      },
      transitionDuration: { 'ui': '160ms', 'smooth': '240ms' },
      transitionTimingFunction: { 'smooth': 'cubic-bezier(0.4, 0, 0.2, 1)' },
    },
  },
  plugins: [],
}
