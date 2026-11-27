import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// En développement, /api et /media sont redirigés vers Django (port 8000).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:8000",
      "/media": "http://localhost:8000",
    },
  },
});
