<script setup>
import { ref, computed } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { businessDay } from "../../utils/phTime.js";

// ============================================================================
// Data Backup — gaya ng online WRS: pumili ng Records at Reports, petsa
// (Current Day o From — To), tapos i-download bilang CSV o PDF.
// Dagdag sa LPG: Full backup (JSON) ng lahat ng data ng negosyo.
// ============================================================================

const auth = useAuthStore();
const today = businessDay();
const RECORDS = [
  ["sales", "Sales Record", "bi-receipt-cutoff"],
  ["deliveries", "Delivery Details", "bi-truck-flatbed"],
  ["payments", "Bayad sa Utang", "bi-cash-coin"],
  ["unsettled", "Unsettled Sales", "bi-exclamation-circle"],
  ["expenses", "Daily Expenses", "bi-cash-stack"],
  ["maintenance", "Maintenance", "bi-tools"],
  ["bills", "Monthly Bills", "bi-receipt"],
  ["purchases", "Purchase Orders", "bi-bag-check"],
  ["customers", "Customers Data", "bi-person-lines-fill"],
  ["inventory", "Inventory Data", "bi-box-seam"],
  ["installments", "Hulugang Tangke", "bi-calendar2-check"],
  ["attendance", "Attendance", "bi-person-check"],
  ["payslips", "Payslips", "bi-receipt"],
  ["loans", "Bale (Loans)", "bi-cash-coin"],
];
const REPORTS = [
  ["daily", "Daily Summary", "bi-calendar-day"],
  ["mtd", "Month to Date", "bi-calendar-month"],
  ["ytd", "Year to Date", "bi-calendar-range"],
];
const sel = ref(new Set());
const rangeMode = ref("today");
const from = ref(today);
const to = ref(today);
const busy = ref("");
const error = ref("");
const flash = ref("");

const toggle = (k) => { const s = new Set(sel.value); s.has(k) ? s.delete(k) : s.add(k); sel.value = s; };
const allKeys = [...RECORDS, ...REPORTS].map((x) => x[0]);
const allOn = computed(() => allKeys.every((k) => sel.value.has(k)));
const toggleAll = () => { sel.value = allOn.value ? new Set() : new Set(allKeys); };
const range = computed(() => (rangeMode.value === "today" ? { from: today, to: today } : { from: from.value, to: to.value }));

async function fetchTables() {
  const records = RECORDS.map((r) => r[0]).filter((k) => sel.value.has(k));
  const reports = REPORTS.map((r) => r[0]).filter((k) => sel.value.has(k));
  if (!records.length && !reports.length) throw new Error("Pumili ng kahit isang Record o Report.");
  if (range.value.from > range.value.to) throw new Error("Mas huli ang From kaysa sa To.");
  return (await api.get("/backup/tables", { params: { records: records.join(","), reports: reports.join(","), ...range.value } })).data;
}
const fname = (ext) => `${auth.slug || "lpg"}-backup-${range.value.from}${range.value.to !== range.value.from ? `_to_${range.value.to}` : ""}.${ext}`;

function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
}
const done = (m) => { flash.value = m; setTimeout(() => { if (flash.value === m) flash.value = ""; }, 4000); };

async function run(kind, fn) {
  error.value = "";
  busy.value = kind;
  try { await fn(); } catch (e) { error.value = e?.response ? errMsg(e) : e.message; } finally { busy.value = ""; }
}

// CSV: isang file, magkakasunod ang mga table (may pamagat bawat isa)
const downloadCsv = () => run("csv", async () => {
  const d = await fetchTables();
  const esc = (v) => { const t = String(v ?? ""); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const lines = [esc(auth.businessName), esc(`Data Backup: ${d.from} hanggang ${d.to}`), ""];
  for (const t of d.tables) {
    lines.push(esc(`== ${t.title} (${t.rows.length}) ==`), t.columns.map(esc).join(","));
    for (const r of t.rows) lines.push(r.map(esc).join(","));
    lines.push("");
  }
  saveBlob(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), fname("csv"));
  done(`Na-download ang CSV (${d.tables.length} table).`);
});

// PDF: landscape, isang table bawat seksiyon
const downloadPdf = () => run("pdf", async () => {
  const d = await fetchTables();
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const ascii = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/₱/g, "PHP ").replace(/[–—]/g, "-").replace(/[^\x20-\x7E]/g, "");
  const cell = (v) => (typeof v === "number" ? v.toLocaleString("en-PH", { maximumFractionDigits: 2 }) : ascii(v));
  doc.setFontSize(13);
  doc.text(ascii(auth.businessName), 40, 40);
  doc.setFontSize(10);
  doc.text(ascii(`Data Backup: ${d.from} hanggang ${d.to}`), 40, 56);
  let y = 72;
  for (const t of d.tables) {
    if (y > doc.internal.pageSize.getHeight() - 80) { doc.addPage(); y = 40; }
    doc.setFontSize(11);
    doc.text(ascii(`${t.title} (${t.rows.length})`), 40, y + 12);
    autoTable(doc, {
      startY: y + 18,
      head: [t.columns.map(ascii)],
      body: t.rows.length ? t.rows.map((r) => r.map(cell)) : [[{ content: "Walang data", colSpan: t.columns.length }]],
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [13, 110, 253] },
      margin: { left: 40, right: 40 },
    });
    y = doc.lastAutoTable.finalY + 16;
  }
  doc.save(fname("pdf"));
  done(`Na-download ang PDF (${d.tables.length} table).`);
});

// Full backup: lahat ng data ng negosyo (JSON) — para sa sariling archive
const downloadFull = () => run("full", async () => {
  const d = (await api.get("/backup/full")).data;
  saveBlob(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }), `${auth.slug || "lpg"}-full-backup-${today}.json`);
  const n = Object.values(d.counts || {}).reduce((s, x) => s + x, 0);
  done(`Na-download ang full backup (${n.toLocaleString("en-PH")} records).`);
});
</script>

<template>
  <div>
    <h5 class="fw-bold text-primary mb-4"><i class="bi bi-cloud-download me-2"></i>Data Backup</h5>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <div class="card shadow-sm border-0 rounded-4 mb-4">
      <div class="card-header bg-primary text-white rounded-top-4 py-2 px-3 d-flex justify-content-between align-items-center">
        <span><i class="bi bi-database me-2"></i>Records</span>
        <div class="form-check form-switch mb-0">
          <input id="tAll" class="form-check-input" type="checkbox" :checked="allOn" @change="toggleAll" />
          <label class="form-check-label small" for="tAll">Toggle All</label>
        </div>
      </div>
      <div class="card-body">
        <div class="mb-3">
          <label class="form-label small fw-semibold d-block">Date Range</label>
          <div class="d-flex flex-wrap gap-3 align-items-center">
            <div class="form-check mb-0"><input id="rToday" v-model="rangeMode" class="form-check-input" type="radio" value="today" /><label class="form-check-label small" for="rToday">Current Day</label></div>
            <div class="form-check mb-0"><input id="rRange" v-model="rangeMode" class="form-check-input" type="radio" value="range" /><label class="form-check-label small" for="rRange">From — To</label></div>
            <template v-if="rangeMode === 'range'">
              <input v-model="from" type="date" :max="today" class="form-control form-control-sm" style="width: 160px;" aria-label="From" />
              <span class="text-muted">—</span>
              <input v-model="to" type="date" :max="today" class="form-control form-control-sm" style="width: 160px;" aria-label="To" />
            </template>
          </div>
          <small class="text-muted">Hanggang 400 araw bawat download. Ang Customers, Inventory, Unsettled at Hulugan ay kasalukuyang listahan (hindi nakadepende sa petsa).</small>
        </div>
        <div class="row g-2">
          <div v-for="r in RECORDS" :key="r[0]" class="col-6 col-md-3">
            <button type="button" class="btn w-100 text-start small py-2" :class="sel.has(r[0]) ? 'btn-primary' : 'btn-outline-secondary'" :aria-pressed="sel.has(r[0])" @click="toggle(r[0])">
              <i :class="['bi', sel.has(r[0]) ? 'bi-check-square-fill' : 'bi-square', 'me-2']"></i><i :class="['bi', r[2], 'me-1']"></i>{{ r[1] }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="card shadow-sm border-0 rounded-4 mb-4">
      <div class="card-header bg-success text-white rounded-top-4 py-2 px-3"><i class="bi bi-bar-chart-line me-2"></i>Reports</div>
      <div class="card-body">
        <div class="row g-2">
          <div v-for="r in REPORTS" :key="r[0]" class="col-6 col-md-3">
            <button type="button" class="btn w-100 text-start small py-2" :class="sel.has(r[0]) ? 'btn-success' : 'btn-outline-secondary'" :aria-pressed="sel.has(r[0])" @click="toggle(r[0])">
              <i :class="['bi', sel.has(r[0]) ? 'bi-check-square-fill' : 'bi-square', 'me-2']"></i><i :class="['bi', r[2], 'me-1']"></i>{{ r[1] }}
            </button>
          </div>
        </div>
        <small class="text-muted d-block mt-2">Ang Month to Date at Year to Date ay batay sa "To" na petsa.</small>
      </div>
    </div>

    <div class="d-flex flex-wrap gap-2 mb-4">
      <button class="btn btn-primary px-4" :disabled="!!busy || !sel.size" @click="downloadCsv">
        <span v-if="busy === 'csv'" class="spinner-border spinner-border-sm me-2"></span><i v-else class="bi bi-filetype-csv me-2"></i>Download CSV
      </button>
      <button class="btn btn-danger px-4" :disabled="!!busy || !sel.size" @click="downloadPdf">
        <span v-if="busy === 'pdf'" class="spinner-border spinner-border-sm me-2"></span><i v-else class="bi bi-filetype-pdf me-2"></i>Download PDF
      </button>
    </div>

    <div class="card shadow-sm border-0 rounded-4">
      <div class="card-body d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <div class="fw-semibold"><i class="bi bi-archive me-2 text-secondary"></i>Full Backup (JSON)</div>
          <small class="text-muted">Lahat ng data ng negosyo (walang password). Itago sa ligtas na lugar — may personal na impormasyon ng customers.</small>
        </div>
        <button class="btn btn-outline-dark" :disabled="!!busy" @click="downloadFull">
          <span v-if="busy === 'full'" class="spinner-border spinner-border-sm me-2"></span><i v-else class="bi bi-download me-2"></i>Download Full Backup
        </button>
      </div>
    </div>
  </div>
</template>
