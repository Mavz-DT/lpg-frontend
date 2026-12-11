import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";

// PWA (✅ Phase 6b) — gaya ng Laundry: installable, "prompt" na update, push handlers
export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["images/favicon.ico", "images/favicon-96x96.png", "images/apple-touch-icon.png", "images/logo-256.webp"],
      workbox: {
        globPatterns: ["**/*.{js,css,html}", "**/*.{svg,png,woff2}"],
        navigateFallback: "/index.html",
        // Huwag i-cache ang API (laging live ang pera at stock)
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        importScripts: ["push-sw.js"],
        // Huwag i-precache ang malalaking orihinal (favicon.svg 2.5MB, mga .jpg ~4MB) — sayang sa data
        // brands/: icons at larawan ng ibang brand — hindi kailangan ng lahat ng site
        globIgnores: ["images/favicon.svg", "images/*.jpg", "brands/**"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      manifest: {
        name: "LPG Management System",
        short_name: "LPG",
        description: "Benta, inventory, utang, at delivery para sa LPG dealer",
        theme_color: "#0d6efd",
        background_color: "#ffffff",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [
          // Buong-kulay ang background ng icon kaya pwede sa "any" at "maskable"
          { src: "/images/web-app-manifest-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/images/web-app-manifest-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/images/web-app-manifest-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  server: { port: 5180, strictPort: true },
});
