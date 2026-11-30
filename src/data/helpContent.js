// ============================================================================
// In-app guide (✅ Phase 6c) — Taglish, maikli, praktikal. Kada screen (route).
// Ang key ay ang simula ng path (hal. "/customers" ay para rin sa "/customers/:id").
// ============================================================================

export const HELP = {
  "/dashboard": {
    title: "Dashboard",
    sections: [
      { h: "Ano ang makikita dito", items: [
        "Benta ngayon at ngayong buwan — gas/set + accessories + hulugan (downpayment at hulog) + swap fee + delivery − discount. HINDI kasama ang deposit (ibinabalik iyon).",
        "Cash sa kaha = cash na benta + cash na bayad sa utang + cash na hulog + naiabot ng rider − refund na cash − bayad sa supplier na galing sa kaha.",
        "Kita kada tangke: hindi kasama ang accessories (iba ang presyo kada piraso).",
        "Cylinder Inventory: Full (handang ibenta), Empty (ibabalik sa refiller), Nasa Customer (hiniram, may deposit man o wala).",
        "Kita kada tangke: lumalabas lang kapag may nakalagay na puhunan sa Price Update.",
      ] },
    ],
  },
  "/pos": {
    title: "Bagong Benta (POS)",
    sections: [
      { h: "Mga uri ng benta", items: [
        "REFILL — sariling tangke ng customer ang pinuno. Gas lang ang bayad; walang galaw sa stock.",
        "SWAP — empty ng customer, kapalit ang full namin. FULL −1, EMPTY +1. Pwedeng ibang brand kung naka-on sa Settings (parehong size lang).",
        "NEW SET — bibili ng buong tangke + gas. FULL −1; sa customer na ang tangke (walang deposit).",
        "BORROW — hihiramin ang tangke: gas + refundable na deposit (default ng product; pwedeng palitan, ₱0 = pahiram na walang deposit). Itatala sa \"Nasa Customer\".",
        "HULUGAN — tangkeng hinuhulugan (kung naka-on sa Settings): gas + downpayment ngayon; ang natitira ay buwanang hulog sa menu na Hulugan.",
        "ACCESSORIES — hose, regulator, burner, atbp.: piliin sa ilalim ng \"Accessories\" sa Product. Bawas sa stock; hiwalay sa gas sa buod.",
        "RETURN — isasauli ang hiniram. Ibabalik ang AKTWAL na deposit na ibinayad noon — uunahin munang ibawas sa utang.",
      ] },
      { h: "Mga tip", items: [
        "Piliin ang customer para awtomatikong lumabas ang huling order niya: items, presyo, bayad (Cash/GCash, Utang), discount, note, at delivery (address, rider, fee). I-edit na lang kung may pagbabago.",
        "Hindi kinokopya ang halagang inabot, ref no., at schedule — ilagay ito kada benta.",
        "Dilaw ang presyo kapag mas mababa sa kasalukuyang presyo — pindutin ang \"Gamitin ang bagong presyo\" kung kailangan.",
        "Kapag 0 ang FULL sa system pero may stock pa sa aktwal: ituloy lang — itatama ng system at makikita ito ng admin.",
        "Delivery: i-on ang Delivery, piliin ang rider (o mamaya na), at COD kung babayaran sa rider.",
      ] },
    ],
  },
  "/sales": {
    title: "Mga Benta",
    sections: [
      { h: "Paano", items: [
        "I-tap ang benta para makita ang resibo at mag-print ulit (RawBT o USB).",
        "Void: kailangan ng dahilan. Ibinabalik ang stock, deposit, at utang. Hindi nabubura — nakatala na VOIDED.",
        "STAFF: ngayong araw lang ang pwedeng i-void. ADMIN: kahit kailan.",
      ] },
    ],
  },
  "/deliveries": {
    title: "Mga Delivery",
    sections: [
      { h: "Para sa rider", items: [
        "\"Kunin\" ang delivery na wala pang rider — isa lang ang makakakuha.",
        "\"Paalis na\" bago umalis; \"Na-deliver\" pagdating. Sa COD, ilagay ang aktwal na nakolekta — ang kulang ay magiging utang ng customer.",
        "\"Hindi natuloy\" — kakanselahin at ibabalik ang stock.",
        "I-on ang notifications para malaman agad kapag may bagong delivery.",
        "Iaabot sa admin ang nakolektang cash (remittance) — hindi pa ito \"cash sa kaha\" hangga't hindi natatanggap.",
      ] },
    ],
  },
  "/customers": {
    title: "Customers at Utang",
    sections: [
      { h: "Paano", items: [
        "Tanggap ng Bayad: kapag sobra ang inabot, ibinabawas muna sa utang at ibinibigay ang sukli.",
        "Ledger: lahat ng utang, bayad, deposit, at refund — may balanse pagkatapos ng bawat isa.",
        "Hiniram: ang mga tangke na nasa customer at ang aktwal na deposit na ibinayad.",
        "ADMIN: Opening na utang / hawak na tangke — para sa mga galing pa sa kuwaderno.",
        "Uri ng customer (Residential, Restaurant, Bakery…): ilagay sa Edit. Ang listahan ng uri ay nasa Settings.",
        "Konsumo: gaano kadalas umorder, ilang tangke, at kailan ang susunod (huling 3 order). May card din ng hulugang tangke kung mayroon.",
      ] },
    ],
  },
  "/follow-up": {
    title: "Follow-up",
    sections: [{ h: "Paano", items: [
      "May utang — pinakamalaki muna. I-tap ang tawag para tawagan.",
      "Malapit nang umorder — base sa huling 3 order nila (pareho sa Customer Tracking).",
      "Hulugan — mga hulugang tangke na overdue o malapit na ang due (kapag naka-on ang hulugan).",
    ] }],
  },
  "/deposits": {
    title: "Deposits",
    sections: [{ h: "Ano ito", items: [
      "Ang deposit ay pera ng customer na hawak ng negosyo — ibabalik kapag isinauli ang tangke (POS → Return).",
      "Tingnan kung gaano na katagal hawak ang tangke — pula kapag higit 180 araw.",
    ] }],
  },
  "/tracking": {
    title: "Customer Tracking",
    sections: [{ h: "Paano", items: [
      "Para sa bawat customer: gaano kadalas umorder (kada ilang araw), ilang tangke kada order, at kailan ang susunod — base sa HULING 3 ORDER.",
      "Overdue = lampas na sa inaasahang araw ng order. Malapit na = sa loob ng 2 araw. Matagal nang wala = lampas nang higit 2× ng kanyang pagitan (o 30 araw).",
      "Ang \"order\" ay isang araw na may binili na gas (Refill, Swap, New Set, Borrow). Hindi kasama ang Return o accessories lang.",
      "Ilagay ang uri ng customer (Residential, Restaurant, Bakery…) sa Edit ng customer; ang listahan ng uri ay nasa Settings.",
      "I-click ang customer para makita ang buong history; may Tawag na button kung may numero.",
    ] }],
  },
  "/installments": {
    title: "Hulugang Tangke",
    sections: [{ h: "Paano", items: [
      "Magsimula sa Bagong Benta: piliin ang customer, ang tangke, at ang uri na \"Hulugan\". Ilagay ang presyo ng tangke (default = New Set − Refill; pwedeng may patong), downpayment, at ilang buwan.",
      "Ang gas at downpayment ay babayaran nang buo ngayon (walang utang/COD). Ang tangke lang ang hinuhulugan.",
      "Sa dealer pa ang tangke (Inventory → Nasa Customer) hanggang bayad nang buo; pagkabayad, sa customer na.",
      "Bawat hulog ay Benta at pasok sa kaha sa araw ng bayad. Ang maling hulog ay i-void (hindi nabubura).",
      "Overdue = may hulog na lampas na sa due date. Makikita rin sa Follow-up → Hulugan. Walang awtomatikong multa.",
      "Bawiin ang tangke (ADMIN): kapag hindi na itutuloy — babalik sa inventory; ang naibayad ay mananatiling benta.",
    ] }],
  },
  "/inventory": {
    title: "Inventory",
    sections: [{ h: "Paano", items: [
      "Tanggap ng Stock → Refiller exchange: ibinigay ang empties, tinanggap ang full (FULL +N, EMPTY −N).",
      "Tanggap ng Stock → Bagong tangke / accessories: FULL (o stock ng accessory) +N lang.",
      "Accessories: nasa ibaba ng listahan; stock kada piraso, hindi kasama sa bilang ng tangke.",
      "Adjust (ADMIN): para sa paunang bilang o recount — kailangan ng dahilan; nasa audit list lahat ng galaw.",
    ] }],
  },
  "/safety": {
    title: "Safety Log",
    sections: [{ h: "Paano", items: [
      "Itala ang bawat leak check / inspection. Kapag Fail, ilagay ang aksyon at kung ano ang nakita.",
      "Tala lang ito — hindi nagbabawas sa inventory. Kung inalis ang tangke sa benta, mag-Adjust ang ADMIN sa Inventory.",
    ] }],
  },
  "/purchases": {
    title: "Pagbili (Purchase Orders)",
    sections: [{ h: "Paano", items: [
      "Bagong Pagbili: piliin ang supplier, ilagay ang invoice no., at ang bawat item (Refill = exchange ng empty; Bago = bagong tangke o accessory), dami at presyo kada piraso.",
      "Ilagay ang halaga at total na nakasulat sa invoice para ma-check kung tama ang compute ng supplier — pula kapag hindi tugma.",
      "Pag-save: dadagdag sa stock at awtomatikong ia-update ang average cost (puhunan) — hiwalay ang gas, ang bagong tangke, at ang accessories.",
      "Bayad: Hindi pa bayad → Partial → Bayad na. Itala ang bawat bayad (cash, GCash, bank, tseke). Ang maling bayad ay i-void (hindi nabubura).",
      "Piliin kung saan galing ang pambayad: OWNER (sariling pera — hindi apektado ang kaha) o KAHA (galing sa benta — ibabawas sa Cash sa kaha, o sa GCash/Bank, sa araw ng bayad). Ang tseke ay laging Owner.",
      "Utang sa Supplier: kabuuang balanse at mga lampas na sa due date. Ang due date ay galing sa terms ng supplier kung hindi inilagay.",
      "Presyo ng Supplier: ihambing ang huling presyo ng bawat supplier kada item para malaman kung sino ang pinakamura.",
    ] }],
  },
  "/pricing": {
    title: "Products at Pricing",
    sections: [{ h: "Paano", items: [
      "Magdagdag muna ng brands at sizes sa Settings, saka gumawa ng product (brand × size). Ang accessories (hose, regulator…) ay sa Add Accessory — hindi kailangan ng brand sa Settings.",
      "Ang bagong account ay may mga default na produkto na ₱0 at naka-off: lagyan ng presyo sa Price Update, saka Edit → Active. Burahin ang hindi binebenta (pwede lang kung hindi pa nagamit).",
      "Price Update: pwedeng ngayon na, o naka-schedule (simula 3:00 AM ng araw na iyon). Hindi pwedeng mag-backdate.",
      "Ilagay ang puhunan para makita ang tubo sa Dashboard at Reports (admin lang ang nakakakita).",
    ] }],
  },
  "/settings": {
    title: "Settings",
    sections: [{ h: "Paano", items: [
      "Brands at sizes na hawak ng negosyo; default na deposit kada size (pang-prefill lang).",
      "Mga feature: utang, hulugang tangke (default na buwan), delivery (default fee, scheduled), cross-brand swap. Naka-OFF ang mga bago hangga't hindi mo in-on.",
      "Mga uri ng customer — para sa Customer Tracking (pwedeng magdagdag o magtanggal).",
    ] }],
  },
  "/users": {
    title: "Manage Users",
    sections: [{ h: "Paano", items: [
      "STAFF: piliin ang mga menu na makikita (POS, Customers, Inventory).",
      "RIDER: \"Mga Delivery\" lang ang makikita.",
      "Reset password / i-deactivate: mala-logout agad ang user sa lahat ng device.",
    ] }],
  },
  "/reports": {
    title: "Reports",
    sections: [{ h: "Paano", items: [
      "Piliin ang range (Ngayon, Ngayong buwan, …) at i-export bilang CSV (Excel) o PDF.",
      "Utang Aging: ang bayad ay pambayad sa pinakamatandang utang.",
      "Audit: voided, discount, binagong presyo, at stock correction — para sa pag-review.",
      "Benta: may hiwalay na column ang accessories at hulugan. Cash: kasama ang hulog at ang bayad sa supplier na galing sa kaha.",
    ] }],
  },
  "/remittances": {
    title: "Rider Remittance",
    sections: [{ h: "Paano", items: [
      "Tanggapin ang cash na iniabot ng rider. Kung kulang, itatala bilang shortage.",
      "Ang COD na GCash/Bank ay diretso sa account — walang remittance.",
    ] }],
  },
};

export const helpFor = (path) => {
  const key = Object.keys(HELP).sort((a, b) => b.length - a.length).find((k) => path === k || path.startsWith(`${k}/`));
  return key ? HELP[key] : null;
};

// Guided tour sa unang login — iba kada role
export const TOUR = {
  ADMIN: [
    { icon: "bi-fire", title: "Maligayang pagdating!", text: "Ilang hakbang lang para makapagsimula. Pwede mong ulitin ang tour sa Help (?) button anumang oras." },
    { icon: "bi-gear", title: "1. Settings", text: "Ilagay ang mga brand at size na hawak mo, at i-on ang mga feature na kailangan (utang, hulugan, delivery).", to: "/settings" },
    { icon: "bi-tags", title: "2. Products at Presyo", text: "May mga default na produkto at accessories na ₱0 at naka-off: lagyan ng presyo sa Price Update, i-activate, at burahin ang hindi binebenta.", to: "/pricing" },
    { icon: "bi-box-seam", title: "3. Paunang stock", text: "Sa Inventory, gamitin ang Tanggap ng Stock o Adjust para ilagay ang kasalukuyang bilang ng Full at Empty (at stock ng accessories).", to: "/inventory" },
    { icon: "bi-bag-check", title: "4. Pagbili sa supplier", text: "Itala ang invoice sa Pagbili (PO): dagdag sa stock, auto average cost, at bayad sa supplier (Owner o Kaha).", to: "/purchases" },
    { icon: "bi-cart-plus", title: "5. Magbenta", text: "Sa Bagong Benta: Refill, Swap, New Set, Borrow, Return, Accessories, at Hulugan — ang system ang bahala sa stock, deposit, at utang.", to: "/pos" },
    { icon: "bi-graph-up-arrow", title: "6. Customer Tracking", text: "Tingnan kung sino ang overdue sa pag-order at kailan ang susunod, base sa huling 3 order.", to: "/tracking" },
    { icon: "bi-person-gear", title: "7. Staff", text: "Gumawa ng account para sa cashier at rider sa Manage Users.", to: "/users" },
  ],
  STAFF: [
    { icon: "bi-fire", title: "Maligayang pagdating!", text: "Mabilis na gabay sa mga gagamitin mo. Nandito lagi ang Help (?) button kung may tanong." },
    { icon: "bi-cart-plus", title: "Bagong Benta", text: "Piliin ang customer (o walk-in), ang uri (Refill, Swap, …), at ang product. Ang total ay galing sa system.", to: "/pos" },
    { icon: "bi-receipt-cutoff", title: "Mga Benta", text: "Dito ang mga benta ngayong araw — pwedeng mag-print ulit o mag-void (may dahilan).", to: "/sales" },
  ],
  RIDER: [
    { icon: "bi-truck", title: "Hello, rider!", text: "Dito mo makikita ang mga delivery mo at ang mga pwedeng kunin." },
    { icon: "bi-bell", title: "I-on ang notifications", text: "Para malaman agad kapag may bagong delivery. Sa iPhone: Add to Home Screen muna." },
    { icon: "bi-cash-coin", title: "COD", text: "Pag-deliver, ilagay ang aktwal na nakolekta. Iabot ang cash sa admin sa dulo ng araw." },
  ],
};
