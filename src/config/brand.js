// ============================================================================
// Brand ng site na ito — pinipili sa build gamit ang VITE_BRAND (Vercel env).
//   (walang laman) / rdt → https://lpg.rdtsystems.fyi (orihinal)
//   fredren              → FredRen Marketing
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

const key = String(import.meta.env.VITE_BRAND || "rdt").toLowerCase().trim();
export const BRAND = BRANDS[key] || BRANDS.rdt;
export const DEFAULT_BRAND = BRANDS.rdt;
export const HUB_LABELS = { rdt: "RDT Systems", fredren: "FredRen Marketing" };
// Hub ng tenant (SuperAdmin): isang site, o "both" = makaka-login sa lahat ng site
export const TENANT_HUB_LABELS = { ...HUB_LABELS, both: "Pareho (RDT + FredRen)" };
