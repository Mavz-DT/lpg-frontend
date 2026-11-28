import { createApp } from "vue";
import { createPinia } from "pinia";
import "./pwa.js";
import App from "./App.vue";
import router from "./router/index.js";

// Bootstrap 5 CSS + JS bundle (dropdown, modal, atbp.) + icons
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "bootstrap/dist/js/bootstrap.bundle.min.js";

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount("#app");
