import axios from "axios";
import { sessionState } from "../utils/sessionState.js";
import { BRAND } from "../config/brand.js";

export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const api = axios.create({ baseURL: API_URL });

// --- Request: ikabit ang JWT sa bawat request ---
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers["X-Hub"] = BRAND.hub; // aling brand/site (tingnan ang config/brand.js)
  return config;
});

// --- Response: 401 (expired/revoked) → re-login banner; 403 TENANT_SUSPENDED → lock ---
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const code = err.response?.data?.code;
    // May token = expired/invalid na session. Walang token (maling login) → LoginView ang bahala.
    if (status === 401 && localStorage.getItem("token")) {
      sessionState.expired = true;
    }
    // Expired na subscription (gaya ng WRS) → Billing page lang
    if (status === 402 && code === "BILLING_LOCKED" && localStorage.getItem("token")) {
      sessionState.billingLocked = true;
    }
    if (status === 403 && code === "TENANT_SUSPENDED" && localStorage.getItem("token")) {
      sessionState.suspended = true;
      sessionState.message = err.response.data.message;
    }
    return Promise.reject(err);
  }
);

// Kunin ang error message na pang-display
export const errMsg = (e, fallback = "May error. Subukan ulit.") =>
  e?.response?.data?.message || (e?.response ? fallback : "Hindi maabot ang server. I-check ang internet.");

export default api;
