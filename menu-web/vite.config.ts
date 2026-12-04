import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom", "@tanstack/react-query"],
          "swiper-vendor": ["swiper", "swiper/react", "swiper/modules"],
        },
      },
    },
  },
});
