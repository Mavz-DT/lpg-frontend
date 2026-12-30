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
        "Cash sa kaha = cash na benta + cash na bayad sa utang + cash na hulog − refund na cash − lahat ng binayaran mula sa kaha (supplier, expenses, maintenance, bills, sahod at bale) − kinuha ng may-ari (personal). Kusang bumabalik sa ₱0 tuwing 3:00 AM para sa bagong araw; hindi na kailangang i-reset.",
        "Gastos = Daily Expenses + Maintenance + Sahod (attendance) + Monthly Bills na hinati sa operating days. Net kita = Tubo sa benta − Gastos.",
        "Kita kada tangke: hindi kasama ang accessories (iba ang presyo kada piraso).",
        "Cylinder Inventory: Full (handang ibenta), Empty (ibabalik sa refiller), Nasa Customer (hiniram, may deposit man o wala).",
        "Kita kada tangke: lumalabas lang kapag may nakalagay na puhunan sa Price Update.",
        "Due ng utang (banner sa itaas): bilang at halaga ng overdue, due ngayon, at sa loob ng 7 araw. I-click para buksan ang Follow-up → Due ng utang.",
      ] },
      { h: "May branch? (ADMIN ng main)", items: [
        "Sa kanang itaas, piliin ang pangalan ng branch (datos ng branch na nakabukas) o \"Lahat ng branch\" (pinagsamang benta, gastos, kaha, utang, stock at charts).",
        "Sa \"Lahat ng branch\", may table na \"Kada branch\": benta ngayon at ngayong buwan, net kita, kaha, utang at Full/Empty ng bawat branch, at ang kabuuan.",
        "Ang mga link (hal. Follow-up, Deposits) ay papunta pa rin sa branch na nakabukas.",
      ] },
    ],
  },
  "/pos": {
    title: "Daily Sales (POS)",
    sections: [
      { h: "Offline (walang internet)", items: [
        "Kapag nawala ang internet, may dilaw na \"Offline\" sa itaas at tuloy pa rin ang POS: kinukuwenta sa device ang total at sine-save sa device ang benta.",
        "Ang resibo ay may tatak na \"Offline — ipapadala pa\" (wala pang numero). Pwedeng i-print.",
        "Pagbalik ng internet, kusang ipinapadala ang mga benta (makikita ang bilang sa itaas, hal. \"Offline 2\"). Pindutin iyon para makita ang listahan o \"Ipadala ngayon\".",
        "Ang server ang huling magkukuwenta (presyo sa oras ng benta). Sa Sales Record, may tatak na \"Ginawa offline\".",
        "Offline: Refill, Swap, New Set, Borrow at Accessories lang; Bayad, Utang o Split. Hindi pa pwede ang Return, Hulugan, Delivery, backdate, due dates at bagong customer.",
        "Kailangang mabuksan muna ang app habang may internet (para may kopya ng products at customers sa device). Hanggang 7 araw ang offline na benta.",
        "Kapag tinanggihan ng server ang isang benta (hal. na-deactivate ang produkto), pula ang bilang sa itaas: buksan para makita ang dahilan.",
      ] },
      { h: "Mga uri ng benta", items: [
        "REFILL — may dalang empty ang customer at papalitan ng full namin na PAREHONG brand at size (hal. empty Petron 11kg → full Petron 11kg). Gas ang bayad. FULL −1, EMPTY +1.",
        "SWAP — IBANG brand ang empty ng customer (parehong size), at kukuha siya ng full namin na ibang brand (hal. empty Solane 11kg → full Petron 11kg). Piliin ang brand ng empty. Gas + swap fee (default sa Settings; pwedeng palitan). FULL −1 sa ibinigay, EMPTY +1 sa brand ng empty.",
        "NEW SET — bibili ng buong tangke + gas. FULL −1; sa customer na ang tangke (walang deposit).",
        "BORROW — hihiramin ang tangke: gas + refundable na deposit (default ng product; pwedeng palitan, ₱0 = pahiram na walang deposit). Itatala sa \"Nasa Customer\".",
        "HULUGAN — tangkeng hinuhulugan (kung naka-on sa Settings): gas + downpayment ngayon; ang natitira ay buwanang hulog sa menu na Hulugan.",
        "ACCESSORIES — hose, regulator, burner, atbp.: i-type sa search box ng \"Accessories\" (o pindutin ang ▼) at piliin. Kapag pinili ulit, +1 ang dami. Bawas sa stock; hiwalay sa gas sa buod.",
        "RETURN — isasauli ang hiniram. Ibabalik ang AKTWAL na deposit na ibinayad noon — uunahin munang ibawas sa utang.",
      ] },
      { h: "Cash drawer", items: [
        "Giveaways (kapag naka-on): may \"+ Giveaway\" sa resibo kapag may customer — para maitala agad ang libreng regalo kasabay ng benta.",
        "Naka-off ito bilang default: i-on sa Settings → Mga Feature → Cash drawer.",
        "Pagka-save ng benta, may \"Buksan ang drawer\" sa resibo — para maipasok ang bayad at makakuha ng panukli. Pwede rin sa resibo ng bayad sa utang at sa hulog.",
        "Sa ▾ sa tabi ng button, piliin ang paraan (naka-save sa device na ito): RawBT (Bluetooth printer sa Android) o USB / System.",
        "USB / System: sa Windows, i-on ang \"Open cash drawer\" (o \"Cash drawer: before/after printing\") sa Printer properties ng printer driver. Magpi-print ito ng maliit na slip para bumukas ang drawer.",
        "Kailangang nakakabit ang drawer sa printer (RJ11 na kable sa likod ng printer).",
        "\"Naipadala\" = naipadala ang utos sa printer. Hindi alam ng app kung bumukas talaga ang drawer.",
        "Hindi bumukas? Subukan munang mag-print ng resibo sa parehong paraan. Kung walang resibo, printer o RawBT ang aayusin. Kung may resibo pero sarado ang drawer: tingnan ang kable, ang susi ng drawer, at ang setting ng printer driver (USB / System).",
      ] },
      { h: "Split payment (hating bayad)", items: [
        "Sa Status ng Bayad, piliin ang \"Split\" (dating \"Partial\") at ilagay kung magkano ang Cash, GCash at Bank. Hal. ₱100: ₱50 cash + ₱50 GCash.",
        "\"Natitira\" = ilagay sa paraang iyon ang lahat ng kulang pa. May sariling Reference No. ang GCash at Bank.",
        "May bahaging utang? Pumili ng customer at ilagay lang ang ibinayad: ang kulang ay kusang magiging utang. Hal. ₱50 cash, ₱50 utang. Kapag walang customer, hindi masi-save hangga't may kulang.",
        "Ang \"Cash na Inabot\" at sukli ay para sa bahaging cash lang. Sa Cash Count at reports, ang cash lang ang pumapasok sa kaha; ang GCash at Bank ay hiwalay.",
        "Makikita ang hati sa resibo, Sales Record, at history ng customer.",
      ] },
      { h: "Due dates ng utang", items: [
        "Kapag Utang, o Split na may kulang, may \"Due dates ng utang (optional)\" sa Buod. Piliin kung ilan (1–5) — hal. 1 = buong utang sa isang petsa; 2 = 50% kada due date.",
        "Pantay ang hati bilang default (ang sobrang sentimo ay sa huli). Pwedeng palitan ang petsa at halaga, basta tugma ang kabuuan sa magiging utang. \"Pantay ulit\" para ibalik.",
        "Lalabas ang due dates sa resibo. Kapag may overdue o malapit nang due ang customer, may pula/dilaw na babala sa ilalim ng pangalan niya.",
        "Walang bagong paraan ng pagbayad: Customers → Tanggap ng Bayad pa rin. Ang bayad ay pambayad muna sa pinakamatandang utang, saka sa unang due date.",
      ] },
      { h: "\"Hawak\" sa customer", items: [
        "Ang \"Hawak\" sa ilalim ng pangalan ng customer (hal. \"Hawak: Petron 11kg ×8\") = mga tangkeng HINIRAM niya na hindi pa naisasauli. Pareho ito ng tab na Hiniram sa detalye ng customer.",
        "Kasama rito ang mga Borrow sa POS at ang mga in-encode sa Admin → Opening na hawak na cylinder (pahiram bago ang system).",
        "Kapag isinauli na, gamitin ang RETURN para mabawasan ang Hawak at ma-refund ang deposit (kung meron).",
        "Hindi kasama ang tangkeng hinuhulugan — nasa menu na Hulugan iyon at sa card na \"Hulugang tangke\" ng customer.",
      ] },
      { h: "Paano pumili ng produkto", items: [
        "Tangke: i-type sa field na \"Tangke\" (hal. \"petron 11\") o pindutin ang ▼, saka piliin. Para sa isa pang tangke, pindutin ang \"Magdagdag ng Tangke\".",
        "Pwedeng tangke lang, accessories lang, o pareho sa iisang benta — hindi kasama ang tangke na walang napili.",
        "Kung naka-on ang \"QR code ng produkto\" sa Settings: may Scan button (📷) sa loob ng field. Sa Tangke → ilalagay ang na-scan sa line na iyon. Sa Accessories → idadagdag; tuloy-tuloy ang pag-scan.",
        "Gumagana rin ang scanner gun kahit hindi nakabukas ang Scan.",
      ] },
      { h: "Mga tip", items: [
        "Piliin ang customer para awtomatikong lumabas ang huling order niya: items, bayad (Cash/GCash, Utang), discount at note. Ang presyo ng gas ay ang kasalukuyang list price, bawas ang discount ng customer. I-edit na lang kung may pagbabago.",
        "Discount ng customer (kada tangke): kusang ibinabawas sa Refill, Swap, Borrow at gas ng Hulugan. Hindi kasama ang New Set at accessories.",
        "Binago ang presyo ng customer? Lalabas ang \"I-save bilang bagong discount\" na naka-check na: iyon na ang gagamitin sa susunod na order. Alisin ang check kung minsanan lang. Hindi ito lumalabas sa backdated na benta.",
        "Ang huling hulugan ng customer ay lalabas bilang Refill sa susunod na bili (palit ng parehong tangke).",
        "Hindi kinokopya ang halagang inabot, ref no., at schedule — ilagay ito kada benta.",
        "Dilaw ang presyo kapag mas mababa sa kasalukuyang presyo — pindutin ang \"Gamitin ang bagong presyo\" kung kailangan.",
        "Kapag ubos na ang stock sa system (hal. late ang pag-input ng Purchase Order): ituloy lang ang benta — may babala, at magiging negative ang stock sa Inventory hanggang ma-input ang PO o Tanggap ng Stock.",
        "ADMIN: may \"Petsa ng benta\" sa itaas para mag-backdate (hanggang 31 araw pabalik). Itatala ang benta sa araw na iyon — presyo, kaha, reports, at utang. Hindi ito nare-reset sa Clear, kaya tuloy-tuloy ang pag-encode; pindutin ang \"Ibalik sa ngayon\" pagkatapos.",
        "Ang backdated na benta ay may tatak na \"Backdated\" sa Sales Record, resibo, at Audit Trail (kasama kung kailan talaga in-encode). Ang stock ay ibinabawas sa bilang ngayon.",
      ] },
    ],
  },
  "/sales": {
    title: "Sales Record",
    sections: [
      { h: "Paano", items: [
        "Bawat item ng order ay may sariling row (iisang #): Tangke o Accessory, item, uri (Refill, Swap, Borrow…), qty, presyo at halaga. Nasa ilalim ng uri ang detalye (empty na brand, deposit, refund, list price kung binago).",
        "Halaga = presyo × qty + swap fee + deposit + downpayment − refund. Kabuuan = lahat ng halaga − discount + delivery.",
        "Mahabang listahan: sa loob ng table mag-scroll, at nakadikit sa itaas ang column headers. Salitan ang kulay kada order (zebra) para madaling sundan. Ganito rin ang lahat ng table sa app.",
        "Para magbenta, buksan ang Daily Sales sa menu (wala nang Daily Sales button dito para kasya sa cellphone ang itaas ng page).",
        "Actions (sa dulo ng bawat order): ✏️ I-edit, ✖ Void, 🖨 Print. Ang 🖨 ang nagbubukas ng resibo: doon pipiliin ang RawBT o USB/System at ang lapad ng papel. Walang nangyayari kapag na-tap ang row mismo.",
        "Search: i-type ang pangalan ng customer, at piliin ang 'Recorded by' para sa benta ng isang cashier. Makikita ang bilang at kabuuan ng tugma; Clear para ibalik lahat.",
        "Void: kailangan ng dahilan. Ibinabalik ang stock, deposit, at utang. Hindi nabubura — nakatala na VOIDED.",
        "I-edit (✏️): dito mismo sa Sales Record bubukas ang edit form (naka-prefill), hindi na kailangang pumunta sa Daily Sales. Mae-edit ang customer, items at uri, presyo, discount, at bayad. Hindi nababago ang #, petsa at oras, at Recorded by. Ilagay ang Dahilan ng pag-edit, tapos I-save ang Edit: lalabas agad ang bagong resibo para ma-print.",
        "Ang Edit ay void ng luma + bagong benta sa PAREHONG petsa at oras, sabay (hindi napapalitan ang oras ng kahit anong account). Ang luma ay \"NA-EDIT → #bago\"; ang bago ay may badge na \"Edit\" at \"Kapalit ng #luma\". Kusang naaayos ang stock, kaha, utang, deposit at hiniram.",
        "Hindi ma-edit ang delivery na benta (i-void at gumawa ng bago). Kapareho ng Void ang bawal: hulugang may hulog na, hiniram na naisauli na, o tangkeng inalis sa \"I-edit ang dami\".",
        "STAFF: ngayong araw lang ang pwedeng i-void o i-edit. ADMIN: kahit kailan.",
        "ADMIN: piliin ang petsa sa itaas para makita ang benta ng ibang araw. Ang may dilaw na \"Backdated\" ay in-encode sa ibang araw (i-hover para makita kung kailan).",
      ] },
    ],
  },
  "/cash-count": {
    title: "Cash Count (Daily Cash Reconciliation)",
    sections: [
      { h: "Paano", items: [
        "1) Sa umaga: ilagay ang Panimulang pera, ang perang nasa kaha bago magbenta (panukli), tapos I-save. Hindi ito benta. Ang default ay nasa Settings.",
        "2) Sa pagsara: bilangin ang pera sa kaha. Kada denomination (₱1,000 ×, ₱500 ×, … 25¢) para hindi na magkuwenta sa papel, o Kabuuan lang.",
        "Lalabas agad kung Tugma, Kulang (pula) o Sobra (dilaw). Kapag may kulang o sobra, ilagay ang paliwanag (hal. kulang ng sukli, hindi na-encode na benta), tapos I-save ang bilang.",
        "Dapat na laman = Panimulang pera + Cash na pumasok (benta, bayad sa utang, hulog, remit ng rider) − Cash na lumabas (refund, supplier, expenses, bills, sahod/bale na galing sa kaha, kinuha ng may-ari).",
        "Cash lang ang binibilang. Hindi kasama ang GCash at Bank (wala sa kaha).",
      ] },
      { h: "Kinuha ng may-ari (personal)", items: [
        "Kapag kumuha ang may-ari ng pera sa kaha para sa personal na gamit: ilagay ang halaga at kung para saan, tapos Itala.",
        "Bawas ito sa Cash sa kaha at sa Dapat na laman, pero HINDI gastos: walang bawas sa kita (Net kita). Ang gastos ng negosyo ay sa Daily Expenses pa rin.",
        "Itala bago magbilang para hindi lumabas na Kulang. STAFF: ngayong araw lang. ADMIN: puwede rin sa lumang araw, at siya lang ang puwedeng mag-Void (may dahilan).",
        "Listahan at kabuuan: Reports → Cash Count (ADMIN). Kailangan ng internet para magtala nito.",
      ] },
      { h: "Tips", items: [
        "Isang bilang kada araw. Puwedeng bilangin ulit; nakatala sa Kasaysayan kung sino at kailan.",
        "Kapag may benta o void pagkatapos ng bilang, nagbabago ang Dapat na laman at ang resulta. May paalala kung ganoon.",
        "Offline: puwede pa ring maglagay ng panimulang pera at bilang. Tantiya lang ang resulta habang offline (huling datos mula sa server + offline na benta sa device). Kusang ipinapadala pagbalik ng internet, pagkatapos ng mga benta.",
        "STAFF: ngayong araw lang. ADMIN: puwedeng pumili ng lumang araw para tingnan o itama.",
        "ADMIN: makikita ang lahat ng araw sa Reports → Cash Count (kabuuang kulang at sobra, PDF/CSV). Nasa Dashboard din kung nabilang na ang kaha ngayon.",
      ] },
    ],
  },
  "/deliveries": {
    title: "Delivery Details",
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
    title: "Customers",
    sections: [
      { h: "Discount kada tangke", items: [
        "Sa Bagong Customer o Edit, ilagay ang bawas kada tangke (hal. Petron 11kg −₱20). Magagamit ito agad kahit wala pang benta ang customer. Blangko = walang discount.",
        "Ibinabawas ito sa kasalukuyang list price, kaya kapag nagbago ang presyo sa Price Update, susunod din ang presyo niya.",
        "Puwede ring baguhin sa Daily Sales. Ang pinakabagong discount ang gagamitin sa susunod.",
        "History: sa detalye ng customer, makikita ang bawat pagbabago (dati, bago, saan, kailan at sino). Nasa Audit Trail din (ADMIN).",
      ] },
      { h: "Paano", items: [
        "Singil sa utang (sa tabi ng Tanggap ng Bayad): i-print ang listahan ng lahat ng hindi pa bayad ng customer at ang kabuuan ngayon.",
        "Tanggap ng Bayad: kapag sobra ang inabot, ibinabawas muna sa utang at ibinibigay ang sukli.",
        "Ledger: lahat ng utang, bayad, deposit, at refund — may balanse pagkatapos ng bawat isa.",
        "Hiniram: ang mga tangke na nasa customer at ang aktwal na deposit na ibinayad. Ito rin ang \"Hawak\" na makikita sa POS at sa listahan ng customers (hindi kasama ang hinuhulugan). ADMIN: may \"I-edit ang deposit\" dito para itama ang deposit (hindi galaw ang kaha).",
        "ADMIN → Opening / adjust ng utang: utang na galing sa kuwaderno (bago ang system). + = dagdag, − = bawas.",
        "ADMIN → Opening na hawak na cylinder: pahiram na tangke bago ang system — ilagay ang dami at deposit na naibayad (0 kung libre).",
        "ADMIN → I-merge ang doble dito: kapag nadoble ang customer (hal. mali ang spelling). Buksan ang TAMANG customer, hanapin ang doble, tingnan ang pagsasamahin, tapos I-merge. Ililipat ang lahat: benta, bayad, utang, deposit, hiniram, hulugan at giveaways. Mabubura ang dobleng pangalan; hindi na ito maibabalik.",
        "ADMIN → I-deactivate: mawawala siya sa paghahanap sa POS, tracking, follow-up at listahan (makikita sa filter na Inactive), pero buo pa rin ang record. Bawal kapag may utang o hawak pang tangke. Puwedeng i-activate ulit.",
        "ADMIN → I-delete ang customer: tuluyang mabubura ang profile, ledger ng utang/deposit, history ng hiniram at tapos na hulugan. I-type ang pangalan para kumpirmahin. Ang mga benta at bayad ay naiiwan sa reports bilang \"Binurang customer\" para hindi magbago ang kita at kaha. Bawal kapag may utang, deposit, hawak, o aktibong hulugan.",
        "ADMIN → I-edit ang dami ng hawak (sa tab na Hiniram, ang \"Dami\" sa tabi ng bilang, o Admin menu): kapag mali ang bilang ng hawak. Ilagay ang tamang dami at ang dahilan. Dagdag: may deposit kada isa kung meron. Bawas: inaalis muna ang ₱0 na deposit, tapos ang pinakabago; ang deposit ng inalis ay aalisin nang walang refund. Walang galaw sa kaha at sa FULL/EMPTY, \"Nasa Customer\" lang. Kung talagang ibinalik ang tangke, gamitin ang Return sa POS.",
        "ADMIN → Opening na hulugan: hulugan na nasimulan bago ang system — ilagay ang tangke, kabuuang presyo, nabayaran na, natitirang buwan at susunod na due date. Hindi ito papasok sa benta o kaha ngayon; ang mga susunod na hulog lang.",
        "Uri ng customer (Residential, Restaurant, Bakery…): ilagay sa Edit. Ang listahan ng uri ay nasa Settings. Makikita ito sa column na \"Uri\" ng listahan at sa POS pagkapili ng customer.",
        "I-filter ayon sa uri: piliin sa \"Lahat ng uri\" (hal. Restaurant), o \"Walang uri\" para makita ang mga wala pang nakalagay.",
        "Konsumo: gaano kadalas umorder, ilang tangke, at kailan ang susunod (huling 3 order). May card din ng hulugang tangke kung mayroon.",
        "Due dates ng utang: card kada benta na may due dates — natitira, Overdue / Due ngayon / Paparating / Bayad na. Ang bayad ay FIFO (pinakamatandang utang muna, saka unang due date).",
        "ADMIN → I-edit sa card: palitan ang petsa o halaga, o \"Wala\" para tanggalin. Nakatala kung sino at kailan nag-edit.",
        "Giveaways (kapag naka-on sa Settings): button na Giveaway para magtala ng libreng regalo, at tab na Giveaways kung ano at kailan natanggap.",
      ] },
    ],
  },
  "/follow-up": {
    title: "Follow-up",
    sections: [{ h: "Paano", items: [
      "May utang — pinakamalaki muna. I-tap ang tawag para tawagan.",
      "Malapit nang umorder — base sa huling 3 order nila (pareho sa Customer Tracking).",
      "Hulugan — mga hulugang tangke na overdue o malapit na ang due (kapag naka-on ang hulugan).",
      "Due ng utang — mga due date ng utang na overdue, due ngayon, o sa loob ng 7 araw (\"Ipakita lahat\" para sa lahat). Ang natitira ay pagkatapos ibawas ang mga bayad.",
      "ADMIN: \"I-on ang notifications\" sa tab na ito para makatanggap ng paalala sa phone tuwing umaga (8 AM) kapag may overdue o due ngayon. Sa iPhone, i-install muna ang app (Add to Home Screen).",
    ] }],
  },
  "/giveaways": {
    title: "Giveaways",
    sections: [
      { h: "Ano ito", items: [
        "Libreng regalo sa customer (calendar, payong, tasa…). May stock pero walang presyo at walang cost, kaya hindi kasama sa benta, kita, kaha o reports.",
        "Lumalabas lang kapag naka-on sa Settings → Mga Feature → Giveaways (naka-off bilang default).",
      ] },
      { h: "Paano", items: [
        "Items at stock: idagdag ang item at paunang stock. \"Stock\" para sa dumating (+) o adjust (+/−, may dahilan). May low-stock alert kung gusto. Kailangan ng ADMIN o Inventory menu.",
        "Magbigay: sa detalye ng customer (button na Giveaway), sa resibo ng benta (+ Giveaway), o sa tab na \"Hindi pa nabibigyan\" (Bigyan). Piliin ang item at dami; ibabawas sa stock.",
        "Kapag nakatanggap na ang customer ngayong taon, may dilaw na paalala (hindi harang) para walang madoble.",
        "Ibinigay: lahat ng naibigay sa napiling taon, at ilan kada item. Hindi pa nabibigyan: mga customer na wala pang natanggap ngayong taon.",
        "ADMIN: pwedeng maglagay ng nakaraang petsa, at mag-void (ibinabalik sa stock, may dahilan).",
      ] },
    ],
  },
  "/deposits": {
    title: "Deposits",
    sections: [{ h: "Ano ito", items: [
      "Ang deposit ay pera ng customer na hawak ng negosyo — ibabalik kapag isinauli ang tangke (POS → Return).",
      "Tingnan kung gaano na katagal hawak ang tangke — pula kapag higit 180 araw.",
    ] }, { h: "I-edit ang deposit (ADMIN)", items: [
      "Para sa tangkeng walang nailagay o mali ang deposit: lagyan ng check ang mga tangke (o pindutin ang \"Piliin ang walang deposit (₱0)\"), tapos \"I-edit ang deposit\". Pwede ring ang lapis sa dulo ng hilera para sa isang tangke.",
      "Ilagay ang tamang deposit kada tangke at Save. Tataas o bababa ang Deposit liability at ang deposit na hawak ng customer. Ito ang ire-refund kapag isinauli.",
      "Hindi nito ginagalaw ang Cash sa kaha — pagtatama lang ito ng rekord. Makikita sa Ledger ng customer, at may markang \"na-edit\" sa tab na Hiniram.",
      "Pwede rin ito sa customer → tab na Hiniram. Hawak pa lang (hindi pa naisauli) ang pwedeng i-edit.",
    ] }],
  },
  "/expenses": {
    title: "Daily Expenses",
    sections: [{ h: "Paano", items: [
      "Dito itatala ang mga gastos araw-araw (gasolina, supplies, pagkain, atbp.) — gaya ng online WRS.",
      "Ilagay ang item, Total Price, at kung saan galing ang pambayad: OWNER (sariling pera) o KAHA (ibabawas sa Cash sa kaha).",
      "STAFF: ngayong araw lang. ADMIN: pwedeng ibang petsa, at may edit at delete.",
      "Ibinabawas ang lahat ng expenses sa Net kita sa Dashboard at Reports.",
      "Buksan ang drawer (itaas, kanan; kapag naka-on ang Cash drawer sa Settings): binubuksan ang cash drawer na nakakabit sa printer. Kapag Kaha + Cash ang pinili, may \"Kumuha sa kaha\" din sa tabi. Hindi ito nagtatala ng gastos; i-Record pa rin.",
    ] }],
  },
  "/maintenance": {
    title: "Maintenance",
    sections: [{ h: "Paano", items: [
      "Dito itatala ang pagpapagawa at serbisyo — hal. change oil ng tricycle, gulong, calibration ng timbangan, regulator ng tindahan (gaya ng online WRS).",
      "Ang 'Last Changed' ay nagpapakita kung ilang araw na mula sa huling pagpapagawa ng parehong item — pula kapag 90 araw pataas.",
      "Kapag may Total Price, piliin kung OWNER o KAHA (ibabawas sa Cash sa kaha). Kasama ito sa gastos at ibinabawas sa Net kita.",
      "STAFF: ngayong araw lang. ADMIN: pwedeng ibang petsa, at may edit at delete.",
      "Buksan ang drawer (itaas, kanan; kapag naka-on ang Cash drawer sa Settings): binubuksan ang cash drawer na nakakabit sa printer. Kapag Kaha + Cash ang pinili, may \"Kumuha sa kaha\" din sa tabi. Hindi ito nagtatala ng gastos; i-Record pa rin.",
    ] }],
  },
  "/driver-locator": {
    title: "Driver Locator",
    sections: [{ h: "Paano", items: [
      "Makikita ang huling lokasyon ng bawat rider at ang mga delivery na dala niya (gaya ng online WRS). Nagre-refresh kada 15 segundo.",
      "Nagbabahagi lang ng lokasyon ang rider HABANG may delivery na naka-OUT (Paalis). Pagka-deliver, kusang humihinto at nabubura ang lokasyon.",
      "Online = may lokasyon sa huling 5 minuto. Kailangang naka-allow ang Location sa phone ng rider.",
      "ADMIN: pindutin ang 'Set Store Location' at i-click ang mapa para i-pin ang tindahan.",
    ] }],
  },
  "/attendance": {
    title: "Attendance",
    sections: [{ h: "Paano", items: [
      "I-mark araw-araw ang bawat empleyado: Present, Late (ilagay ang oras), Half day, OT (ilagay ang oras ng OT), Absent o Rest day.",
      "Sahod sa araw: Present/Late = daily rate · Half day = kalahati · OT = daily + (daily ÷ 8 × OT rate × oras) · Absent/Rest day = wala.",
      "Monthly rate: ang daily rate = monthly ÷ bilang ng bukas na araw ng buwan (batay sa sarado na araw sa Settings).",
      "Ang sahod ay ibinabawas sa Net kita sa araw ng attendance (gaya ng WRS).",
      "STAFF: ngayong araw lang. ADMIN: kahit anong petsa. Naka-lock ang araw na kasama na sa payslip.",
      "Pagka-mark, makikita ang sahod ng araw at ang kabuuang labor cost sa Salary Table.",
    ] }],
  },
  "/employees": {
    title: "Employees",
    sections: [{ h: "Paano", items: [
      "Idagdag ang empleyado. Uri ng bayad: Araw-araw (makikita at babayaran sa Salary Table, walang payslip) o May payslip (weekly / kinsenas / buwanan).",
      "Rate: daily rate o monthly rate (para sa may payslip). Pwedeng lagyan ng default SSS / PhilHealth / Pag-IBIG — optional, ikaw ang bahala kung sino at kailan.",
      "Pwedeng i-link sa STAFF o RIDER account para makita niya ang sariling attendance, sahod/payslip at bale.",
      "Pindutin ang pangalan para sa Attendance, Payslips at Bale ng empleyado. Sa Salary Table makikita ang sahod ng lahat kada araw at ang labor cost.",
      "Payslip: Generate mula sa attendance (From–To) → i-Edit ang adjustments, allowance, bonus, cash advance, SSS/PhilHealth/Pag-IBIG at kaltas sa bale → Publish (para makita ng empleyado) → Mark as paid (Owner o Kaha).",
      "Bale / Cash Advance: pautang sa empleyado (hindi gastos). Kapag galing sa Kaha, bawas sa Cash sa kaha; ang bayad ay pwedeng ikaltas sa sahod o cash na ibalik. Lahat ay nasa Loans & Advances page.",
    ] }],
  },
  "/salary": {
    title: "Salary Table",
    sections: [
      { h: "Ano ito", items: [
        "Sahod ng LAHAT ng empleyado sa isang araw, galing sa Attendance. Pumili ng araw sa itaas (gamit ang mga arrow o ang kalendaryo).",
        "Labor cost ng araw (lahat): kabuuang gastos sa sahod ng araw — Araw-araw + May payslip. Kapareho ito ng 'Sahod' sa Reports at ibinabawas sa Net kita.",
        "Kailangang naka-mark ang attendance. Kung wala pa, pindutin ang 'I-mark' para pumunta sa Attendance.",
      ] },
      { h: "Araw-araw ang bayad (unang table)", items: [
        "Para sa mga empleyadong 'Araw-araw' ang uri ng bayad — dito sila binabayaran, walang payslip na kailangang gawin.",
        "Pindutin ang Bayaran: ilagay ang Bonus, Allowance, Cash Advance, SSS/PhilHealth/Pag-IBIG (optional — may 'Gamitin ang default') at kaltas sa bale. Makikita agad ang Net na iaabot.",
        "I-save lang (draft, hindi pa bayad) o Bayaran — piliin kung galing sa Kaha (bawas sa Cash sa kaha) o sa Owner.",
        "Bayaran lahat: sabay-sabay na babayaran ang lahat ng 'Hindi pa bayad' sa araw na iyon.",
        "Ang Cash Advance ay awtomatikong nagiging bale sa Loans & Advances. Ang bonus at allowance ay kasama sa labor cost; ang cash advance ay HINDI (pautang ito).",
        "Bayad na: may Print at ↺ (ibalik sa hindi pa bayad). Hindi ma-unpaid kung may bayad na ang cash advance na galing dito.",
        "Makikita ng empleyado ang sahod niya sa My Payslips.",
      ] },
      { h: "May payslip (ikalawang table)", items: [
        "Para makita ang sahod ng araw ng mga empleyadong may payslip (weekly / kinsenas / buwanan) — read-only; babayaran sila sa payslip.",
        "Monthly rate: sahod kada araw = monthly ÷ bilang ng bukas na araw ng buwan. Kasama ang OT.",
        "Status: 'Wala pang payslip', 'Nasa payslip' o 'Bayad' — pindutin para buksan ang empleyado.",
      ] },
    ],
  },
  "/loans": {
    title: "Loans & Advances",
    sections: [{ h: "Paano", items: [
      "Lahat ng bale at cash advance ng mga empleyado: balanse, ibinigay at binayaran ngayong buwan.",
      "Bagong Bale: piliin ang empleyado, uri (Bale o Cash Advance), halaga at kung saan galing ang pera (Kaha = bawas sa Cash sa kaha; Owner = sariling pera).",
      "Bayad: cash na ibinalik ng empleyado (pindutin ang Bayad), o ikaltas sa sahod mula sa Salary Table / payslip. Walang takdang schedule.",
      "Ang cash advance na galing sa sahod ay mabubura lang kapag in-unpaid ang sahod na iyon.",
    ] }],
  },
  "/my-payslips": {
    title: "My Payslips",
    sections: [{ h: "Ano ito", items: [
      "Ang mga payslip mo na ipinadala ng admin. Kung araw-araw ang bayad mo, nandito rin ang 'Sahod' mo kada araw (kasama ang OT, bonus, allowance, cash advance at bawas). Pindutin ang printer para sa buong detalye o i-print.",
      "Nasa My Attendance ang mga araw mo, at nasa My Loans ang bale mo at mga bayad.",
    ] }],
  },
  "/my-attendance": {
    title: "My Attendance",
    sections: [{ h: "Ano ito", items: ["Ang mga araw mo ngayong buwan (Present, Late, Half day, OT, Absent) at ang sahod kada araw. Pumili ng buwan sa itaas."] }],
  },
  "/my-loans": {
    title: "My Loans",
    sections: [{ h: "Ano ito", items: ["Ang mga bale at cash advance mo, ang mga bayad (kinaltas sa sahod/payslip o cash), at ang natitirang balanse."] }],
  },
  "/reminders": {
    title: "Admin Reminders",
    sections: [{ h: "Ano ito", items: [
      "Mga paalala mula sa admin para sa lahat ng staff at rider. Nauuna ang URGENT (pula).",
      "Kapag may active na reminder, dito ka unang dadalhin pagka-login.",
      "Ang admin ang nagpo-post, nag-e-edit at nagtatago ng reminders sa Manage Users → Staff Reminders.",
    ] }],
  },
  "/backup": {
    title: "Data Backup",
    sections: [{ h: "Paano", items: [
      "Piliin ang Records (Sales, Expenses, Customers, atbp.) at Reports (Daily Summary, Month to Date, Year to Date).",
      "Piliin ang petsa: Current Day o From — To (hanggang 400 araw), tapos Download CSV (bubuksan sa Excel) o PDF.",
      "Full Backup (JSON): lahat ng data ng negosyo para sa sariling archive. Itago nang ligtas — may personal na impormasyon ng customers.",
    ] }],
  },
  "/bills": {
    title: "Monthly Bills",
    sections: [{ h: "Paano", items: [
      "Mga buwanang gastusin: kuryente, tubig, upa, internet, atbp.",
      "Piliin ang buwan na sinasaklaw ng bill. Kapag bayad na, ilagay ang Date Paid at kung Owner o Kaha.",
      "Hinahati ang kabuuang bills sa operating days ng buwan (hal. ÷26 kapag sarado tuwing Linggo) at ibinabawas sa Net kita — gaya ng WRS. Ang mga araw na sarado ay nasa Settings → Schedule.",
      "Buksan ang drawer (itaas, kanan; kapag naka-on ang Cash drawer sa Settings): binubuksan ang cash drawer na nakakabit sa printer. Kapag Kaha + Cash ang pinili, may \"Kumuha sa kaha\" din sa tabi. Hindi ito nagtatala ng gastos; i-Record pa rin.",
    ] }],
  },
  "/unsettled": {
    title: "Unsettled Sales (Utang)",
    sections: [{ h: "I-print ang singil sa utang", items: [
      "Pindutin ang 🖨 sa tabi ng customer. Nakalista sa isang papel ang LAHAT ng hindi pa niya bayad: petsa, items, bayad na, balanse, at ang kabuuang utang ngayon. Kasama ang dating utang sa kuwaderno at ang mga due date.",
      "Piliin ang lapad ng papel, tapos RawBT (Bluetooth sa Android) o USB / System. May parehong button na \"Singil sa utang\" sa detalye ng customer.",
      "Hindi kasama ang hulugang tangke. Ang mismong lumang resibo ay nasa Customers → customer → Mga Benta (i-tap ang benta), pero ang utang doon ay ang halaga noong araw ng benta.",
    ] }, { h: "Paano", items: [
      "Lahat ng benta na hindi pa fully bayad — ang listahan ng utang, kada benta (gaya ng online WRS).",
      "I-sort ayon sa petsa, customer, o balance; i-filter ayon sa customer (pangalan o numero) o driver (Delivered By). Sakop din ng customer search ang Partially Paid at Settled sa ibaba.",
      "Bayad: buo o partial. Ang bayad ay ibinabawas sa PINAKAMATANDANG utang muna, kaya ang luma ang unang mawawala sa listahan.",
      "Partially Paid / Settled: mga bayad sa napiling petsa — may balanse pa, o bayad na lahat.",
    ] }],
  },
  "/delivery-map": {
    title: "Delivery Map",
    sections: [{ h: "Paano", items: [
      "Mapa ng lokasyon ng mga customer para sa paghahatid (Normal Map o Satellite View).",
      "Mag-type ng pangalan para idagdag sa mapa (hanggang 10), o pindutin ang \"Ipakita ang open deliveries\".",
      "Pindutin ang pin para sa address, numero, utang, at Direksyon (Google Maps).",
      "Paano mag-pin: Customers → buksan ang customer → Edit → Pin Location (click sa mapa o Use My Location). O sa Delivery Details, pindutin ang pin button pagdating sa bahay ng customer.",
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
      "Magsimula sa Daily Sales: piliin ang customer, ang tangke, at ang uri na \"Hulugan\". Ilagay ang presyo ng tangke (default = New Set − Refill; pwedeng may patong), downpayment, at ilang buwan.",
      "Ang gas at downpayment ay babayaran nang buo ngayon (walang utang/COD). Ang tangke lang ang hinuhulugan.",
      "Sa dealer pa ang tangke (Inventory → Nasa Customer) hanggang bayad nang buo; pagkabayad, sa customer na.",
      "Bawat hulog ay Benta at pasok sa kaha sa araw ng bayad. Ang maling hulog ay i-void (hindi nabubura).",
      "Overdue = may hulog na lampas na sa due date. Makikita rin sa Follow-up → Hulugan. Walang awtomatikong multa.",
      "Bawiin ang tangke (ADMIN): kapag hindi na itutuloy — babalik sa inventory; ang naibayad ay mananatiling benta.",
      "Dating hulugan (bago ang system): Customers → buksan ang customer → Admin → Opening na hulugan. May tatak na \"Opening\"; ang naunang bayad ay \"Bago ang system\" (hindi benta ngayon). Kung mali at wala pang hulog: buksan → Burahin (mali).",
    ] }],
  },
  "/inventory": {
    title: "Inventory",
    sections: [{ h: "Paano", items: [
      "Tanggap ng Stock → Refiller exchange: ibinigay ang empties, tinanggap ang full (FULL +N, EMPTY −N).",
      "Tanggap ng Stock → Bagong tangke / accessories: FULL (o stock ng accessory) +N lang.",
      "Accessories: nasa ibaba ng listahan; stock kada piraso, hindi kasama sa bilang ng tangke.",
      "Search sa Kasalukuyang Stock: i-type ang brand, size o code (hal. \"solane 11\").",
      "Adjust (ADMIN): para sa paunang bilang o recount — kailangan ng dahilan; nasa audit list lahat ng galaw.",
      "Pulang negative na bilang (hal. −2): mas marami ang nabenta kaysa naka-record — karaniwang late ang Purchase Order. Kusang maitatama pagka-input ng PO o Tanggap ng Stock.",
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
    title: "Purchase Orders",
    sections: [{ h: "Paano", items: [
      "Bagong Pagbili: piliin ang supplier, ilagay ang invoice no., at ang bawat item: product, Uri, dami at presyo kada piraso. Uri ng tangke: Refill (exchange) = empty kapalit ng full; Bago (new set) = bagong tangke. Ang accessory ay laging \"Accessory (bago)\" (walang refill), kaya hindi ito napapalitan.",
      "Sa phone, isang card kada item (Product, Uri, Dami, Presyo, Halaga sa invoice). \"Isa pang item\" para magdagdag; \"Tanggalin\" para alisin.",
      "Ilagay ang halaga at total na nakasulat sa invoice para ma-check kung tama ang compute ng supplier — pula kapag hindi tugma.",
      "Pag-save: dadagdag sa stock at awtomatikong ia-update ang average cost (puhunan) — hiwalay ang gas, ang bagong tangke, at ang accessories.",
      "Mali ang nailagay (uri, dami, presyo, supplier, invoice no.)? Buksan ang PO → I-edit → I-save ang pagbabago. Kapag binago ang item, ibinabalik muna ang dating stock at average cost, tapos inilalapat ang bago. Nananatili ang mga bayad (pero hindi puwedeng bumaba ang total sa nabayaran na). Makikita ang \"Na-edit\" at ang dating total.",
      "Hindi na mababago ang item kapag may mas bagong PO para sa parehong item (masisira ang average cost); header lang ang puwede. Para sa maling dami, gamitin ang Adjust sa Inventory.",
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
      "Search: i-type ang brand, size o code ng product. Gumagana kasama ang 'Ipakita ang inactive'.",
      "Ilagay ang puhunan para makita ang tubo sa Dashboard at Reports (admin lang ang nakakakita).",
    ] }],
  },
  "/settings": {
    title: "Settings",
    sections: [{ h: "Paano", items: [
      "Brands at sizes na hawak ng negosyo; default na deposit kada size (pang-prefill lang).",
      "Setup Wizard (button sa itaas): ulitin ang unang setup (negosyo, presyo, paunang stock, features, staff).",
      "Mga feature: utang, hulugang tangke (default na buwan), QR code ng produkto, Giveaways, Cash drawer. Naka-OFF ang mga bago hangga't hindi mo in-on.",
      "Resibo: ilagay ang pangalan sa resibo, address, contact number at footer (hanggang 5 linya). May preview bago i-save. Gamit ito sa resibo ng benta, resibo ng bayad, at singil sa utang.",
      "Kapag blangko ang pangalan sa resibo, ang registered name ang lalabas. Hindi nito binabago ang pangalan sa app, reports at billing; i-message ang support para palitan ang registered name. Hiwalay ang resibo ng bawat branch.",
      "Swap fee: dagdag na singil kada tangke kapag Swap (ibang brand ang empty ng customer). Walang swap fee ang Refill (parehong brand).",
      "Mga uri ng customer — para sa Customer Tracking (pwedeng magdagdag o magtanggal).",
      "Default na panimulang pera sa kaha: panukli sa umaga, para sa Cash Count. Puwedeng baguhin kada araw.",
      "Schedule: piliin ang mga araw na sarado ang tindahan (default Linggo) — dito nakabase ang paghati ng Monthly Bills (hal. ÷26).",
    ] }],
  },
  "/users": {
    title: "Manage Users",
    sections: [{ h: "Paano", items: [
      "STAFF: piliin ang mga menu na makikita (POS, Customers, Inventory, Daily Expenses, Maintenance, Attendance).",
      "Kapag naka-link ang STAFF/RIDER sa isang empleyado (Employees), may \"My Attendance\", \"My Payslips\" at \"My Loans\" siya.",
      "Staff Reminders (ibaba ng page): mag-post ng paalala para sa lahat ng staff at rider; URGENT ay pula at nauuna.",
      "Reset password / i-deactivate: mala-logout agad ang user sa lahat ng device.",
      "May branch? Hiwalay ang users ng bawat branch — gumawa ng staff habang nakabukas ang branch na iyon (Branch switcher sa sidebar).",
    ] }],
  },
  "/branches": {
    title: "Mga Branch (multi-branch)",
    sections: [
      { h: "Paano magdagdag ng branch", items: [
        "Tab na \"Humiling ng branch\": ilagay ang pangalan, Business ID (para sa login ng staff ng branch), address at contact, tapos \"Ipadala ang hiling\".",
        "Ang admin ng system ang mag-aapruba. Makakatanggap ka ng notification kapag naaprubahan o hindi.",
        "Pagka-approve: may libreng trial ang branch, at kinokopya ang Settings at mga produkto (may presyo) ng main. Walang stock — i-receive sa Inventory ng branch.",
      ] },
      { h: "Paglipat ng branch", items: [
        "Gamitin ang \"Branch\" dropdown sa sidebar (o \"Buksan\" sa listahan). Iisang login lang — ang ADMIN ng main ang nakakalipat sa lahat ng branch.",
        "Hiwalay ang customers, benta, stock, gastos at staff ng bawat branch.",
        "Ang staff ng branch ay nagla-login gamit ang Business ID ng branch; hindi sila nakakakita ng ibang branch.",
      ] },
      { h: "Pinagsamang buod", items: [
        "\"Lahat ng branch\": benta, tubo, gastos, net kita, cash sa kaha, utang ng customers at stock ng bawat branch, at ang kabuuan. Pumili ng Ngayon / Ngayong buwan / 30 araw o sariling petsa.",
        "\"Stock kada branch\": Full / Empty ng bawat tangke sa bawat branch; pula kapag mababa na.",
      ] },
      { h: "Lipat ng stock", items: [
        "Tab na \"Lipat ng stock\": piliin ang \"Mula sa\" at \"Papunta sa\", ilagay ang bilang ng Full at Empty na ililipat, tapos \"Ilipat\".",
        "Agad na mababawas sa pinagmulan at madadagdag sa patutunguhan. Makikita sa Inventory history ng dalawa bilang \"Lipat palabas/papasok\".",
        "Ang puhunan ng Full ay isinasama sa average na puhunan ng patutunguhan. Kapag wala pang ganoong produkto doon, gagawin ito gamit ang presyo ng pinagmulan.",
        "Maling lipat? Pindutin ang \"Void\" (may dahilan) para ibalik. Hindi ito pwede kapag nagamit na ang stock sa patutunguhan.",
      ] },
      { h: "Hanap ng customer", items: [
        "Hanapin ang pangalan o numero: lalabas ang suki sa bawat branch, kasama ang utang, hulugan, hawak na tangke at deposit, at ang kabuuan.",
        "\"Buksan\": lilipat sa branch na iyon at bubuksan ang detalye ng customer.",
      ] },
      { h: "Kopya ng presyo", items: [
        "Kinokopya ang presyo (Refill/Swap, New set, Deposit) ng branch na nakabukas papunta sa napiling mga branch. Pwedeng ngayon o sa susunod na petsa.",
        "Hindi kasama ang puhunan — may sariling average ang bawat branch. Iniuulat kung may produktong wala pa sa isang branch.",
      ] },
      { h: "Bayad", items: [
        "Isang bayarin lang: monthly fee ng main + branch fee × bilang ng branch na tapos na ang trial. Makikita sa \"Listahan at bayad\" at sa Billing.",
        "Kapag hindi nakabayad, sabay na maka-lock ang main at lahat ng branch.",
      ] },
    ],
  },
  "/billing": {
    title: "Billing & Subscription",
    sections: [
      { h: "Paano magbayad", items: [
        "I-scan ang QR o magpadala sa GCash number na nasa Billing page. Ang nasa page na iyon ang sundin: maaaring iba ang number at QR ng bawat system provider.",
        "Tingnan muna kung tugma ang pangalan ng account bago ipadala ang bayad.",
        "Ilagay ang GCash Reference No., halaga at petsa, tapos \"I-submit ang Bayad\". ADMIN lang ang makakapag-submit.",
        "PENDING muna ang bayad habang vine-verify. Kapag na-verify, madadagdagan ng 1 buwan ang subscription. Makikita ang status sa Payment History.",
      ] },
    ],
  },
  "/setup": {
    title: "Setup Wizard",
    sections: [
      { h: "Mga hakbang", items: [
        "Negosyo: may-ari, address at contact number (lumalabas sa resibo).",
        "Produkto at presyo: i-check ang binebenta at ilagay ang Refill/Swap, New Set at Deposit; Idagdag para sa ibang brand/size o accessory. Ang hindi naka-check ay hindi lalabas sa Daily Sales.",
        "Paunang stock: bilang ng Full at Empty (at stock ng accessories) na hawak ngayon.",
        "Mga feature: Utang, Hulugan, at panimulang pera sa kaha.",
        "Staff (opsyonal): account ng cashier.",
        "Tapos: Magbenta na, o pumunta sa Dashboard.",
      ] },
      { h: "Tips", items: [
        "Bawat hakbang ay pwedeng Laktawan muna. Ang \"Gagawin ko mamaya\" ay nagsasara sa wizard.",
        "Mabubuksan ulit anumang oras sa Settings → Setup Wizard, o sa Help (?) → Setup Wizard. Pareho ang resulta sa Products & Pricing, Inventory, Settings at Manage Users.",
      ] },
    ],
  },
  "/audit": {
    title: "Audit Trail",
    sections: [
      { h: "Ano ito", items: [
        "Mga benta na dapat bantayan: void, edit (pinalitan), discount, binagong presyo, kulang ang stock, at backdated (kasama kung kailan in-encode).",
        "Pagbabago sa discount ng customer: hiwalay na table sa ibaba (dati, bago, saan at sino). Ang bentang gumamit lang ng naka-set na discount ay hindi na lumalabas bilang \"Binagong presyo\".",
        "Piliin ang range: Ngayon, Huling 7 araw, Huling 31 araw, o ilagay ang petsa.",
        "Huling 31 araw lang ang ipinapakita. Ang mas lumang benta ay hindi nabubura (nasa Sales Record, Reports at Customer pa rin).",
      ] },
      { h: "Tips", items: [
        "May PDF at CSV (Excel) na button sa kanang itaas ng table.",
        "Kada branch lang: piliin ang isang branch, hindi ang \"Lahat ng branch\".",
      ] },
    ],
  },
  "/reports": {
    title: "Reports & Analytics",
    sections: [
      { h: "Mga tab", items: [
        "Daily Summary: benta, gastos, net profit, bayad (Cash/GCash/Bank), utang, Cash on Hand, Walk-in vs Delivery, at Sales by Item ng isang araw.",
        "Month to Date: kada araw ng buwan (o Custom Range) — may TOTAL at DAILY AVG (hinati sa mga araw na may benta), Sales Breakdown at Per-unit Average.",
        "Item Summary: araw × item ng isang buwan. Pumili ng Qty o Sales, at Lahat / Walk-in / Delivery.",
        "YTD Items: buwan × item ng isang taon, Total o Daily Avg.",
        "Year to Date: kada buwan ng taon, may Open Days at GRAND TOTAL; pwedeng Daily Average.",
        "Charts: Sales, Expenses at Net Profit kada araw, at buwanang Sales at Kg.",
        "Cash, Utang Aging at Cashiers: pera kada araw, tagal ng utang, at benta kada cashier.",
        "Ang Audit ay sariling page na: Audit Trail sa menu.",
        "Cash Count: kada araw, ang panimulang pera, dapat na laman, nabilang, at kung Tugma, Kulang o Sobra (may paliwanag at kung sino ang nagbilang). Sa itaas ang kabuuang kulang at sobra ng range.",
      ] },
      { h: "Tips", items: [
        "Bawat table ay may Fullscreen, PDF at CSV (Excel) na button sa kanang itaas.",
        "May branch? Piliin ang \"Lahat ng branch\" sa kanang itaas para sa pinagsamang Daily Summary, Month to Date, Item Summary, YTD Items, Year to Date at Charts. Iisang hilera ang parehong brand × size. Ang PDF/CSV ay may tatak na \"Lahat ng branch\".",
        "Kada branch lang ang Cash, Cash Count, Utang Aging, Cashiers at Drivers — piliin ang isang branch para makita ang mga ito.",
        "Net Profit = (Benta − Puhunan) − Expenses − Maintenance − Sahod − Bills. Kung paano hinahati ang Bills at Sahod at kung ano ang ibinabawas sa Cash on Hand ay nasa Summary Calculations.",
        "Ang Qty ng tangke ay Refill + Swap + New Set + Hiram + Hulugan; ang accessories ay bilang ng piraso.",
        "Utang Aging: ang bayad ay pambayad sa pinakamatandang utang. I-click ang customer para buksan.",
      ] },
    ],
  },
  "/summary-calculations": {
    title: "Summary Calculations",
    sections: [
      { h: "Ano ito", items: [
        "Kontrol kung paano kinukuwenta ang mga total sa Dashboard, Reports at Salary Table (gaya ng online WRS). Pindutin ang Save Settings pagkatapos.",
      ] },
      { h: "Cash on Hand", items: [
        "Laging bawas ang binayaran mula sa Kaha (aktwal na pera). Hindi kasama ang GCash/Bank at utang dahil hindi ito cash.",
        "I-ON ang Labor, Operations, Bills o Maintenance para ibawas DIN ang binayaran ng Owner. Makikita ito bilang 'Bawas (Owner)' sa Reports → Cash.",
      ] },
      { h: "Monthly Bills at Payslip Labor", items: [
        "Bills: Spread (hinati sa bukas na araw — default) o On paid date only (buong halaga sa araw ng bayad).",
        "Payslip: Per covered date (sahod sa bawat araw ng attendance — default) o On paid date only (buong payslip sa araw na naging paid).",
        "Pareho ang kabuuan sa buong buwan — nag-iiba lang kung saang araw lumalabas ang gastos sa Net kita.",
      ] },
    ],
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
    { icon: "bi-fire", title: "Maligayang pagdating!", text: "Ilang hakbang lang para makapagsimula. Pwede mong ulitin ang tour sa Help (?) button sa itaas, kanan, anumang oras." },
    { icon: "bi-gear", title: "1. Settings", text: "Nandito rin ang Setup Wizard para ulitin ang unang setup. Ilagay ang mga brand at size na hawak mo, at i-on ang mga feature na kailangan (utang, hulugan).", to: "/settings" },
    { icon: "bi-tags", title: "2. Products at Presyo", text: "May mga default na produkto at accessories na ₱0 at naka-off: lagyan ng presyo sa Price Update, i-activate, at burahin ang hindi binebenta.", to: "/pricing" },
    { icon: "bi-box-seam", title: "3. Paunang stock", text: "Sa Inventory, gamitin ang Tanggap ng Stock o Adjust para ilagay ang kasalukuyang bilang ng Full at Empty (at stock ng accessories).", to: "/inventory" },
    { icon: "bi-bag-check", title: "4. Pagbili sa supplier", text: "Itala ang invoice sa Purchase Orders: dagdag sa stock, auto average cost, at bayad sa supplier (Owner o Kaha).", to: "/purchases" },
    { icon: "bi-cart-plus", title: "5. Magbenta", text: "Sa Daily Sales: Refill (palit ng parehong brand), Swap (ibang brand ang empty), New Set, Borrow, Return, Accessories, at Hulugan — ang system ang bahala sa stock, deposit, at utang.", to: "/pos" },
    { icon: "bi-graph-up-arrow", title: "6. Customer Tracking", text: "Tingnan kung sino ang overdue sa pag-order at kailan ang susunod, base sa huling 3 order.", to: "/tracking" },
    { icon: "bi-cash-stack", title: "7. Gastos", text: "Itala ang Daily Expenses, Maintenance at Monthly Bills (Owner o Kaha) — ibinabawas sa Net kita gaya ng WRS.", to: "/expenses" },
    { icon: "bi-person-gear", title: "8. Staff at Reminders", text: "Gumawa ng account para sa cashier sa Manage Users, at mag-post ng Staff Reminders.", to: "/users" },
    { icon: "bi-people", title: "9. Employees", text: "Ilagay ang rate at uri ng bayad (Araw-araw o May payslip), i-mark ang Attendance araw-araw, at tingnan sa Salary Table ang sahod at labor cost ng araw. Bayaran doon ang araw-araw; ang iba ay sa Payslip. Itala ang bale sa Loans.", to: "/employees" },
    { icon: "bi-cloud-download", title: "10. Data Backup", text: "Mag-download ng CSV/PDF ng records at reports, o Full Backup (JSON), para may sariling kopya.", to: "/backup" },
  ],
  STAFF: [
    { icon: "bi-fire", title: "Maligayang pagdating!", text: "Mabilis na gabay sa mga gagamitin mo. Nasa itaas, kanan lagi ang Help (?) button kung may tanong." },
    { icon: "bi-cart-plus", title: "Daily Sales", text: "Piliin ang customer (o walk-in), ang uri — Refill kapag parehong brand ang empty ng customer, Swap kapag ibang brand — at ang tangke (i-type o ▼). Ang total ay galing sa system.", to: "/pos" },
    { icon: "bi-receipt-cutoff", title: "Sales Record", text: "Dito ang mga benta ngayong araw — pwedeng mag-print ulit, mag-edit, o mag-void (may dahilan).", to: "/sales" },
    { icon: "bi-calculator", title: "Cash Count", text: "Sa umaga, ilagay ang panimulang pera sa kaha. Sa pagsara, bilangin ang pera — makikita kung Tugma, Kulang o Sobra.", to: "/cash-count" },
    { icon: "bi-megaphone", title: "Reminders", text: "Basahin ang mga paalala ng admin — dito ka dadalhin pagka-login kapag may bago.", to: "/reminders" },
  ],
  RIDER: [
    { icon: "bi-truck", title: "Hello, rider!", text: "Dito mo makikita ang mga delivery mo at ang mga pwedeng kunin." },
    { icon: "bi-bell", title: "I-on ang notifications", text: "Para malaman agad kapag may bagong delivery. Sa iPhone: Add to Home Screen muna." },
    { icon: "bi-cash-coin", title: "COD", text: "Pag-deliver, ilagay ang aktwal na nakolekta. Iabot ang cash sa admin sa dulo ng araw." },
    { icon: "bi-geo-alt", title: "Lokasyon", text: "Habang may delivery na naka-OUT (Paalis), makikita ng admin kung nasaan ka. I-allow ang Location. Humihinto ito pagka-deliver." },
  ],
};
