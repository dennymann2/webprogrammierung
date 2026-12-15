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
        // Die Geometrie und der WebGL-Renderer werden unabhängig vom
        // Übungscode zwischengespeichert und erst mit der Szene geladen.
        manualChunks(id) {
          if (id.endsWith("/three/build/three.core.js")) return "three-core";
          if (id.endsWith("/three/build/three.module.js")) return "three-renderer";
          if (/\/node_modules\/(?:react|react-dom|react-router-dom)\//.test(id))
            return "react";
        },
      },
    },
  },
});
