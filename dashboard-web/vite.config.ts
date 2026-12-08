import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  preview: process.env.E2E_MOCK_API === "1"
    ? { proxy: { "/api": "http://127.0.0.1:4175" } }
    : undefined,
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom", "@tanstack/react-query"],
          "charts-vendor": ["recharts"],
        },
      },
    },
  },
});
