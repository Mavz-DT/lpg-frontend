import { createApp } from "vue";
import { createPinia } from "pinia";
import "./pwa.js";
import App from "./App.vue";
import { applyBrandHead } from "./config/brand.js";
import router from "./router/index.js";

// Bootstrap 5 CSS + JS bundle (dropdown, modal, atbp.) + icons
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
// Lahat ng table: sticky na column headers + alternating rows
import "./styles/tables.css";
import "bootstrap/dist/js/bootstrap.bundle.min.js";

// Lazy na page (hal. SuperAdmin, jsPDF) na wala na pagkatapos ng bagong deploy → i-reload nang isang beses
window.addEventListener("vite:preloadError", (e) => {
  try { if (sessionStorage.getItem("lpgStaleReload")) return; sessionStorage.setItem("lpgStaleReload", "1"); } catch { return; }
  e.preventDefault();
  window.location.reload();
});

applyBrandHead(); // favicon/app icon ng brand (hal. LPG Ally sa FredRen)
const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount("#app");
