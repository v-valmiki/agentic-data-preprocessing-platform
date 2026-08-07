/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        numa: {
          black: '#131313',
          dark: '#212121',
          gray: '#3C3C3C',
          white: '#FFFFFF',
          blue: '#3B82F6',
          'blue-dark': '#2563EB',
        },
      },
    },
  },
  plugins: [],
};
