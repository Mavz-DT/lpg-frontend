import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// PWA (vite-plugin-pwa) — idadagdag sa Phase 6, gaya ng Laundry
export default defineConfig({
  plugins: [vue()],
  server: { port: 5180, strictPort: true },
});
