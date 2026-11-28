import { reactive } from "vue";

// Reactive flags — itinatakda ng axios interceptor / session scheduler.
// Ginagamit ng App.vue para sa full-screen overlays (gaya ng Water Station / Laundry).
//   expired   — nag-expire/na-revoke ang session → re-login banner
//   suspended — na-suspend ang tenant → lock overlay
export const sessionState = reactive({ expired: false, suspended: false, message: "" });
