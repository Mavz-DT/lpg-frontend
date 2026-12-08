// ============================================================================
// Brand ng site na ito — pinipili ayon sa DOMAIN na binuksan (iisang Vercel project/build):
//   lpg.rdtsystems.fyi            → rdt (orihinal)
//   lpg-frontend-seven.vercel.app → fredren (FredRen Marketing)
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
  },
  fredren: {
    hub: "fredren",
    designer: "FredRen Marketing",
    bgDir: "/brands/fredren",
    xmasDir: "/brands/fredren/christmas",
    logo: "/images/logo-256.webp", // palitan ng "/brands/fredren/logo-256.webp" kapag may sariling logo na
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
export const DEFAULT_BRAND = BRANDS.rdt;
export const HUB_LABELS = { rdt: "RDT Systems", fredren: "FredRen Marketing" };
// Hub ng tenant (SuperAdmin): isang site, o "both" = makaka-login sa lahat ng site
export const TENANT_HUB_LABELS = { ...HUB_LABELS, both: "Pareho (RDT + FredRen)" };
