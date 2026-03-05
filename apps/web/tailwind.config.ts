import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          900: "#0d1117",
          800: "#161b22",
          700: "#1c2230",
          600: "#21262d",
          500: "#30363d",
        },
      },
    },
  },
  plugins: [],
};

export default config;
