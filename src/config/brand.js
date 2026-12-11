// ============================================================================
// Brand ng site na ito — pinipili ayon sa DOMAIN na binuksan (iisang Vercel project/build):
//   lpg.rdtsystems.fyi            → rdt (orihinal)
//   lpg-frontend-seven.vercel.app → fredren (FredRen Marketing; tatak sa login: LPG Ally)
// Ibang domain (localhost, Vercel preview) → VITE_BRAND kung naka-set, kung wala → rdt.
// Bagong domain ng isang brand? Idagdag sa DOMAIN_BRANDS (at sa CLIENT_ORIGIN ng Render).
// Iisang API at database; ang "hub" ay ipinapadala sa API bilang X-Hub header
// para makita/maka-login lang ang mga negosyo ng hub na ito.
//
// Mga larawan ng login background kada brand (parehong pangalan ng file):
//   <bgDir>/bg-landscape-1280.webp, bg-landscape-1920.webp, bg-portrait-720.webp, bg-portrait-1080.webp
//   <xmasDir>/bg-xmas-landscape-1280.webp, ... (Christmas edition, Dec 1 – Jan 6)
// Kailangang kumpleto ang 8 file sa bawat bagong brand.
// ============================================================================
const BRANDS = {
  rdt: {
    hub: "rdt",
    designer: "RDT Systems",
    bgDir: "/images",
    xmasDir: "/christmas",
    logo: "/images/logo-256.webp",
    wordmark: null, // malapad na logo sa login (null = square logo lang)
    icons: null,    // null = ang nasa index.html (/images)
  },
  fredren: {
    hub: "fredren",
    designer: "LPG ALLY",
    bgDir: "/brands/fredren",
    xmasDir: "/brands/fredren/christmas",
    // LPG Ally (reference: E:/SAAS/lpg/references/LPG Ally)
    logo: "/brands/fredren/logo-256.webp",
    wordmark: "/brands/fredren/logo-wide.webp",
    icons: {
      favicon: [["/brands/fredren/favicon-96x96.png", "96x96"], ["/brands/fredren/favicon-32x32.png", "32x32"]],
      apple: "/brands/fredren/apple-touch-icon.png",
      manifest: "/brands/fredren/manifest.webmanifest",
    },
  },
};

// Ang domain ang masusunod, kahit may VITE_BRAND sa build.
export const DOMAIN_BRANDS = {
  "lpg.rdtsystems.fyi": "rdt",
  "lpg-frontend-seven.vercel.app": "fredren",
};
export const brandKeyFor = (host, envBrand = "") => {
  const h = String(host || "").toLowerCase().replace(/^www\./, "");
  if (DOMAIN_BRANDS[h]) return DOMAIN_BRANDS[h];
  const env = String(envBrand || "").toLowerCase().trim();
  return BRANDS[env] ? env : "rdt";
};
const key = brandKeyFor(typeof window !== "undefined" ? window.location.hostname : "", import.meta.env.VITE_BRAND);
export const BRAND = BRANDS[key];

// Iisang index.html para sa lahat ng domain → palitan ang favicon, apple icon at PWA manifest
// kapag may sariling icons ang brand (tinatawag sa main.js bago i-mount ang app).
export const applyBrandHead = (brand = BRAND, doc = typeof document !== "undefined" ? document : null) => {
  if (!doc || !brand.icons) return;
  const head = doc.head;
  head.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]').forEach((l) => l.remove());
  for (const [href, sizes] of brand.icons.favicon) {
    const l = doc.createElement("link");
    Object.assign(l, { rel: "icon", type: "image/png", href });
    l.setAttribute("sizes", sizes);
    head.appendChild(l);
  }
  const apple = head.querySelector('link[rel="apple-touch-icon"]');
  if (apple) apple.href = brand.icons.apple;
  let mf = head.querySelector('link[rel="manifest"]');
  if (!mf) { mf = doc.createElement("link"); mf.rel = "manifest"; head.appendChild(mf); }
  mf.href = brand.icons.manifest;
};
export const DEFAULT_BRAND = BRANDS.rdt;
// Pangalang nakikita sa app (ang "fredren" na key ay pang-loob lang: DB, X-Hub, mga folder)
export const HUB_LABELS = { rdt: "RDT Systems", fredren: "LPG ALLY" };
// Hub ng tenant (SuperAdmin): isang site, o "both" = makaka-login sa lahat ng site
export const TENANT_HUB_LABELS = { ...HUB_LABELS, both: "Pareho (RDT + LPG ALLY)" };
