// Leaflet helpers (Delivery Map at pin ng customer) — gaya ng online WRS:
// Normal Map (OpenStreetMap) at Satellite View (Esri), parehong libre at walang API key.
// Lazy-load: hindi kasama sa unang download ng app; kinukuha lang kapag binuksan ang mapa.
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

export const DEFAULT_CENTER = [14.5995, 120.9842]; // Manila

let cached = null;
export async function loadLeaflet() {
  if (cached) return cached;
  const mod = await import("leaflet");
  await import("leaflet/dist/leaflet.css");
  const L = mod.default || mod;
  // Lokal na icons (hindi galing CDN)
  delete L.Icon.Default.prototype._getIconUrl;
  L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow });
  cached = L;
  return L;
}

// Mapa na may Normal / Satellite na pagpipilian
export function createBaseMap(L, el, { center = DEFAULT_CENTER, zoom = 13 } = {}) {
  const street = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 });
  const satellite = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    { attribution: "Tiles © Esri", maxZoom: 19 }
  );
  const map = L.map(el, { center, zoom, layers: [street] });
  L.control.layers({ "Normal Map": street, "Satellite View": satellite }).addTo(map);
  return map;
}

// Kasalukuyang lokasyon ng device (GPS)
export const currentPosition = (timeout = 10000) =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Walang GPS / location sa device na ito."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => reject(new Error("Hindi makuha ang location. I-allow ang location access sa browser.")),
      { enableHighAccuracy: true, timeout }
    );
  });

// Link para sa direksyon (Google Maps app / web)
export const directionsUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

export const PIN_COLORS = ["#e74c3c", "#3498db", "#2ecc71", "#f39c12", "#9b59b6", "#1abc9c", "#e67e22", "#e91e63", "#00bcd4", "#8bc34a"];

// Pin na may kulay at inisyal (gaya ng WRS)
export function colorPin(L, color, text) {
  const t = String(text || "").slice(0, 2).toUpperCase().replace(/[<>&"']/g, "");
  return L.divIcon({
    html: `<div style="background:${color};width:32px;height:32px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(45deg);color:#fff;font-size:9px;font-weight:bold;">${t}</span></div>`,
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32],
  });
}

export const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
