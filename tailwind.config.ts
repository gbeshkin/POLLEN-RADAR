import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}", "./lib/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        mono: ["var(--font-radar)", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"]
      },
      colors: {
        radar: {
          bg: "#020604",
          panel: "#07120d",
          green: "#20ff88",
          dim: "#0f6f3f",
          amber: "#ffd166",
          red: "#ff4d6d"
        }
      },
      boxShadow: {
        radar: "0 0 30px rgba(32,255,136,0.18), inset 0 0 28px rgba(32,255,136,0.08)"
      }
    }
  },
  plugins: []
};

export default config;
