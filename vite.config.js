/**
 * @fileoverview Leitet lokale API-Aufrufe an Express weiter und schließt
 * private Projektdateien von der Auslieferung durch den Entwicklungsserver
 * aus.
 */

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Express lauscht auf IPv4. Manche Systeme lösen localhost zuerst als ::1 auf.
    // Der ursprüngliche Host bleibt für die Origin-Prüfung der API erhalten.
    proxy: { "/api": { target: "http://127.0.0.1:3001", changeOrigin: false } },
    fs: {
      // Vite ersetzt bei eigener Konfiguration die Standardliste vollständig.
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "*.{db,sqlite,sqlite3}{,-shm,-wal,-journal}"],
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
        },
      },
    },
  },
});
