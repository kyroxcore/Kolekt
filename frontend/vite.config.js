import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// En développement, /api et /media sont redirigés vers Django (port 8000).
// changeOrigin : Django reçoit « localhost » même quand l'appli est ouverte depuis un téléphone (http://<IP-du-PC>:5173).
const backend = { target: "http://localhost:8000", changeOrigin: true };
const proxy = { "/api": backend, "/media": backend };

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true, // accessible depuis un téléphone sur le même Wi-Fi : http://<IP-du-PC>:5173
    proxy,
  },
  preview: {
    port: 4173,
    host: true,
    proxy,
  },
});
