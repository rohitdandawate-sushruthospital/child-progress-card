/* Shared code for the clinic dashboard and the parent app. */

/* =====================================================================
   1. HELPERS
   ===================================================================== */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad2 = n => String(n).padStart(2, "0");
const toISO = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseISO = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const today0 = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const todayISO = () => toISO(today0());
const isISO = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && toISO(parseISO(s)) === s;
const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + Math.round(n)); return toISO(d); };
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
const daysAgoISO = n => addDays(todayISO(), -n);
const ageDays = (dob, on = todayISO()) => Math.max(0, daysBetween(dob, on));
const MO = 30.4375, YR = 365.25;
const fmtDate = iso => { if (!isISO(iso)) return esc(iso || "—"); const d = parseISO(iso); return `${d.getDate()} ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()]} ${d.getFullYear()}`; };
function calMonths(dob, on = todayISO()) {
  const b = parseISO(dob), t = parseISO(on);
  let m = (t.getFullYear() - b.getFullYear()) * 12 + (t.getMonth() - b.getMonth());
  if (t.getDate() < b.getDate()) m--;
  return Math.max(0, m);
}
function ageText(dob, on = todayISO()) {
  const d = ageDays(dob, on), m = calMonths(dob, on);
  if (m < 1) return `${d} day${d === 1 ? "" : "s"}`;
  if (m < 24) { const extra = daysBetween(addMonthsISO(dob, m), on); return `${m} m${extra ? " " + extra + " d" : ""}`; }
  return `${Math.floor(m / 12)} y ${m % 12} m`;
}
function addMonthsISO(iso, m) { const d = parseISO(iso); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + m); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return toISO(d); }
// Corrected age for preterm babies (<37 weeks), used for growth & development until 24 months
function correctionDays(child) { const ga = Number(child.gaWeeks) || 40; return ga < 37 ? Math.round((40 - ga) * 7) : 0; }
function devAgeMonths(child, on = todayISO()) {
  const chrono = ageDays(child.dob, on) / MO, corr = correctionDays(child);
  return corr && chrono < 24 ? (ageDays(child.dob, on) - corr) / MO : chrono;
}
function nextBirthday(dob) {
  const b = parseISO(dob), t = today0();
  const mk = y => { const d = new Date(y, b.getMonth(), b.getDate()); return d.getMonth() === b.getMonth() ? d : new Date(y, 1, 28); };
  let d = mk(t.getFullYear());
  if ((d - t) / 86400000 < -1 || d <= b) d = mk(t.getFullYear() + 1);
  return d;
}
const uid = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const SAFE_IMG = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const SAFE_PDF = /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/;
const safeImg = u => typeof u === "string" && SAFE_IMG.test(u) ? u : "";
function waNumber(phone) { let d = String(phone || "").replace(/\D/g, ""); if (d.length === 11 && d.startsWith("0")) d = d.slice(1); if (d.length === 10) d = "91" + d; return d; }

function toast(msg, bad) { const t = $("toast"); t.textContent = msg; t.className = "toast show" + (bad ? " bad" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => t.className = "toast", bad ? 6000 : 2800); }

function openDialog({ title, body = "", ok = "OK", cancel = "Cancel", danger = false, onOk }) {
  $("dlgTitle").textContent = title; $("dlgBody").innerHTML = body; $("dlgErr").textContent = "";
  const okB = $("dlgOk"), cB = $("dlgCancel");
  okB.textContent = ok; okB.className = danger ? "danger" : ""; okB.disabled = false;
  cB.textContent = cancel || ""; cB.style.display = cancel ? "" : "none";
  okB.onclick = async () => {
    okB.disabled = true;
    try { const r = onOk ? await onOk() : true; if (r !== false) closeDialog(); }
    catch (e) { dlgErr("Something went wrong: " + (e?.code || e?.message || e)); }
    finally { okB.disabled = false; }
  };
  cB.onclick = closeDialog;
  $("dlgBody").onkeydown = e => { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); okB.click(); } };
  $("dialog").classList.add("open");
  ($("dlgBody").querySelector("input,select,textarea") || okB).focus();
}
const closeDialog = () => { $("dialog").classList.remove("open"); if (typeof onDialogClosed === "function") setTimeout(onDialogClosed, 0); };
const dlgErr = m => { $("dlgErr").textContent = m; };

function readAsDataURL(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(file); }); }
function compressImage(file, maxSide, q) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", q));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("unreadable image")); };
    img.src = url;
  });
}


/* =====================================================================
   3. SCHEDULES — IAP ACVIP 2023 and Government UIP
   at/end are days from birth. end = last day of the recommended window
   (default at+28). expires: a missed dose is not caught up later.
   after: [doseId, minDays] — due no earlier than that many days after it.
   ===================================================================== */
const r = Math.round, M_ = x => r(x * MO), Y_ = x => r(x * YR);
const IAP_SCHEDULE = [
  { id: "bcg", at: 0, end: Y_(1), label: "Birth", name: "BCG", uip: 1 },
  { id: "opv0", at: 0, end: 15, label: "Birth", name: "OPV-0", uip: 1, expires: 1 },
  { id: "hepb1", at: 0, end: 1, label: "Birth", name: "Hep B-1", note: "Within 24 hours of birth", uip: 1, expires: 1 },
  { id: "dtp1", stop: Y_(7), stopText: "Past 7 y: catch up with Tdap/Td", at: 42, label: "6 weeks", name: "DTwP/DTaP-1 + IPV-1 + Hib-1 + Hep B-2", note: "Hexavalent or separate vaccines", uip: 1, uipAs: "Pentavalent-1 (+ OPV, fIPV) in UIP" },
  { id: "rota1", at: 42, end: 105, label: "6 weeks", name: "Rotavirus-1", note: "First dose by 15 weeks", uip: 1, expires: 1 },
  { id: "pcv1", stop: Y_(5), stopText: "Not needed after 5 y (healthy child)", at: 42, label: "6 weeks", name: "PCV-1", uip: 1 },
  { id: "dtp2", stop: Y_(7), stopText: "Past 7 y: catch up with Tdap/Td", at: 70, label: "10 weeks", name: "DTwP/DTaP-2 + IPV-2 + Hib-2 + Hep B-3", uip: 1, uipAs: "Pentavalent-2 in UIP" },
  { id: "rota2", at: 70, end: M_(8), label: "10 weeks", name: "Rotavirus-2", uip: 1, expires: 1 },
  { id: "pcv2", stop: Y_(5), stopText: "Not needed after 5 y (healthy child)", at: 70, label: "10 weeks", name: "PCV-2", uip: 0 },
  { id: "dtp3", stop: Y_(7), stopText: "Past 7 y: catch up with Tdap/Td", at: 98, label: "14 weeks", name: "DTwP/DTaP-3 + IPV-3 + Hib-3 (± Hep B-4)", note: "Hep B-4 optional when in a combination vaccine", uip: 1, uipAs: "Pentavalent-3 in UIP" },
  { id: "rota3", at: 98, end: M_(8), label: "14 weeks", name: "Rotavirus-3", note: "Not needed if 2-dose RV1 was used", uip: 1, expires: 1, skippable: 1 },
  { id: "pcv3", stop: Y_(5), stopText: "Not needed after 5 y (healthy child)", at: 98, label: "14 weeks", name: "PCV-3", uip: 1, uipAs: "PCV-2 at 14 weeks in UIP" },
  { id: "flu1", at: M_(6), end: M_(12), label: "6 months", name: "Influenza-1", note: "First season: 2 doses 4 weeks apart", uip: 0 },
  { id: "flu2", at: M_(7), end: M_(12), label: "7 months", name: "Influenza-2", after: ["flu1", 28], uip: 0 },
  { id: "tcv", stop: Y_(15), at: M_(6), end: M_(9), label: "6–9 months", name: "Typhoid conjugate (TCV)", note: "Single dose; no booster recommended", uip: 0 },
  { id: "mmr1", at: M_(9), label: "9 months", name: "MMR-1", uip: 1, uipAs: "MR-1 in UIP" },
  { id: "hepa1", at: M_(12), label: "12 months", name: "Hep A-1", note: "Live vaccine = single dose; inactivated = 2 doses", uip: 0 },
  { id: "mmr2", at: M_(15), label: "15 months", name: "MMR-2", uip: 1, uipAs: "MR-2 at 16–24 m in UIP" },
  { id: "var1", at: M_(15), label: "15 months", name: "Varicella-1", uip: 0 },
  { id: "pcvb", stop: Y_(5), stopText: "Not needed after 5 y (healthy child)", at: M_(15), label: "15 months", name: "PCV booster", uip: 1, uipAs: "at 9 m in UIP" },
  { id: "dtpb1", stop: Y_(7), stopText: "Past 7 y: catch up with Tdap/Td", at: M_(16), end: M_(18), label: "16–18 months", name: "DTwP/DTaP-B1 + Hib-B1 + IPV-B1", uip: 1, uipAs: "DPT booster-1 at 16–24 m in UIP" },
  { id: "hepa2", at: M_(18), end: M_(19), label: "18–19 months", name: "Hep A-2", note: "Inactivated vaccine only; mark not required if live vaccine used", after: ["hepa1", 180], uip: 0, skippable: 1 },
  { id: "var2", at: M_(18), end: M_(19), label: "18–19 months", name: "Varicella-2", note: "3–6 months after dose 1", after: ["var1", 90], uip: 0 },
  { id: "flu_y2", at: Y_(2), end: Y_(3) - 1, label: "2 years", name: "Influenza (annual)", uip: 0, expires: 1 },
  { id: "flu_y3", at: Y_(3), end: Y_(4) - 1, label: "3 years", name: "Influenza (annual)", uip: 0, expires: 1 },
  { id: "flu_y4", at: Y_(4), end: Y_(5) - 1, label: "4 years", name: "Influenza (annual)", uip: 0, expires: 1 },
  { id: "flu_y5", at: Y_(5), end: Y_(6) - 1, label: "5 years", name: "Influenza (annual)", uip: 0, expires: 1 },
  { id: "dtpb2", stop: Y_(7), stopText: "Past 7 y: catch up with Tdap/Td", at: Y_(4), end: Y_(6), label: "4–6 years", name: "DTwP/DTaP-B2 + IPV-B2", uip: 1, uipAs: "DPT-B2 at 5–6 y in UIP" },
  { id: "mmr3", at: Y_(4), end: Y_(6), label: "4–6 years", name: "MMR-3", uip: 0 },
  { id: "hpv1", at: Y_(9), end: Y_(14), label: "9–14 years", name: "HPV-1", note: "Boys and girls; 2 doses if started before 15 y", uip: 0 },
  { id: "hpv2", at: Y_(9.5), end: Y_(15), label: "6 months after HPV-1", name: "HPV-2", after: ["hpv1", 180], uip: 0 },
  { id: "tdap10", at: Y_(10), end: Y_(12), label: "10 years", name: "Tdap", uip: 1, uipAs: "Td at 10 y in UIP" },
  { id: "td16", at: Y_(16), end: Y_(18), label: "16–18 years", name: "Td", uip: 1, uipAs: "Td at 16 y in UIP" }
];
// Government programme (UIP) doses that have no matching IAP row. Shown for
// children on the government schedule; JE also for IAP children in endemic districts.
const UIP_EXTRAS = [
  { id: "u_opv1", at: 42, label: "6 weeks", name: "OPV-1" },
  { id: "u_fipv1", at: 42, label: "6 weeks", name: "fIPV-1 (fractional IPV)" },
  { id: "u_opv2", at: 70, label: "10 weeks", name: "OPV-2" },
  { id: "u_opv3", at: 98, label: "14 weeks", name: "OPV-3" },
  { id: "u_fipv2", at: 98, label: "14 weeks", name: "fIPV-2" },
  { id: "u_fipv3", at: M_(9), end: M_(12), label: "9–12 months", name: "fIPV-3" },
  { id: "u_je1", at: M_(9), end: M_(12), label: "9–12 months", name: "JE-1", je: 1, note: "JE-endemic districts" },
  { id: "u_vita1", at: M_(9), end: M_(12), label: "9–12 months", name: "Vitamin A-1 (1 lakh IU)", supp: 1, expires: 1 },
  { id: "u_je2", at: M_(16), end: M_(24), label: "16–24 months", name: "JE-2", je: 1, note: "JE-endemic districts" },
  { id: "u_opvb", at: M_(16), end: M_(24), label: "16–24 months", name: "OPV booster" },
  ...[18, 24, 30, 36, 42, 48, 54, 60].map((m, i) => ({ id: `u_vita${i + 2}`, at: M_(m), end: M_(m) + 180, label: `${m} months`, name: `Vitamin A-${i + 2} (2 lakh IU)`, supp: 1, expires: 1 }))
].map(v => ({ ...v, uip: 1, extra: 1 }));
const byAge = (a, b) => a.at - b.at;
// Doses the child is expected to get (drives due / overdue)
const scheduleFor = child => child.schedule === "UIP"
  ? [...IAP_SCHEDULE.filter(v => v.uip), ...UIP_EXTRAS.filter(v => !v.je || child.jeEndemic)].sort(byAge)
  : [...IAP_SCHEDULE, ...UIP_EXTRAS.filter(v => v.je && child.jeEndemic)].sort(byAge);
// Rows shown on the vaccine card: always the full IAP schedule
const displaySchedule = child => child.schedule === "UIP"
  ? [...IAP_SCHEDULE, ...UIP_EXTRAS.filter(v => !v.je || child.jeEndemic)].sort(byAge)
  : scheduleFor(child);
const ANY_DOSE = Object.fromEntries([...UIP_EXTRAS, ...IAP_SCHEDULE].map(v => [v.id, v]));

function doseInfo(child, v) {
  const rec = child.doses[v.id];
  const age = ageDays(child.dob);
  let start = v.at, end = v.end ?? v.at + 28, waiting = null;
  if (v.after) {
    const dep = child.doses[v.after[0]];
    if (dep?.skip) return { key: "notreq", text: "Not required", start, end };
    if (!dep?.date) waiting = v.after[0];
    else { const s2 = daysBetween(child.dob, dep.date) + v.after[1]; if (s2 > start) { end += s2 - start; start = s2; } }
  }
  const due = addDays(child.dob, start), until = addDays(child.dob, end);
  const base = { start, end, due, until };
  if (rec?.date) return { ...base, key: "given", text: "Given " + fmtDate(rec.date) };
  if (rec?.skip) return { ...base, key: "notreq", text: "Not required" + (rec.reason ? ` (${rec.reason})` : "") };
  if (waiting) return { ...base, key: "waiting", text: `After ${ANY_DOSE[waiting]?.name || waiting}` };
  if (age < start) return { ...base, key: "upcoming", text: "Upcoming" };
  if (age <= end) return { ...base, key: "due", text: "Due now" };
  if (v.expires) return { ...base, key: "missed", text: "Window passed" };
  if (v.stop && age > v.stop) return { ...base, key: "missed", text: v.stopText || "Age passed: follow catch-up plan" };
  return { ...base, key: "overdue", text: "Overdue" };
}

/* =====================================================================
   4. GROWTH REFERENCES
   WHO Child Growth Standards 0–5 y (LMS, monthly) and IAP 2015 charts
   for 5–18 y (Khadilkar et al., Indian Pediatr 2015;52:47-55, centiles).
   ===================================================================== */
const GD = /*GROWTH_DATA*/null;
const lmsAt = (tbl, sex, m) => { if (m < 0 || m > 60) return null; const t = GD.who[tbl][sex], i = Math.floor(m), f = m - i, a = t[i], b = t[Math.min(i + 1, 60)]; return a.map((x, k) => x + (b[k] - x) * f); };
const lmsVal = ([L, M, S], z) => L === 0 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L);
function lmsZ(x, lms, restricted) {
  const [L, M, S] = lms;
  let z = L === 0 ? Math.log(x / M) / S : (Math.pow(x / M, L) - 1) / (L * S);
  if (restricted && Math.abs(z) > 3) {
    const sd = k => lmsVal(lms, k);
    if (z > 3) z = 3 + (x - sd(3)) / (sd(3) - sd(2));
    else z = -3 + (x - sd(-3)) / (sd(-2) - sd(-3));
  }
  return z;
}
const Z_HW = [-1.8808, -1.2816, -0.6745, 0, 0.6745, 1.2816, 1.8808];
// IAP BMI columns: 3rd, 5th, 10th, 25th, 50th, then adult-equivalent 23 and 27
// (71st & 90th centile in boys, 75th & 95th in girls)
const Z_BMI = { 1: [-1.8808, -1.6449, -1.2816, -0.6745, 0, 0.5534, 1.2816], 2: [-1.8808, -1.6449, -1.2816, -0.6745, 0, 0.6745, 1.6449] };
function iapRow(ind, sex, y) { if (y < 5 || y > 18) return null; const rows = GD.iap[ind][sex], p = (y - 5) / 0.5, i = Math.floor(p), f = p - i, a = rows[i], b = rows[Math.min(i + 1, rows.length - 1)]; return a.slice(1).map((x, k) => x + (b[k + 1] - x) * f); }
function iapZ(ind, sex, y, x) {
  const v = iapRow(ind, sex, y); if (!v) return null;
  const zs = ind === "bmi" ? Z_BMI[sex] : Z_HW;
  let i = 0; while (i < v.length - 2 && x > v[i + 1]) i++;
  return zs[i] + (x - v[i]) * (zs[i + 1] - zs[i]) / (v[i + 1] - v[i]);
}
function normCdf(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
const fmtZ = z => z == null || !isFinite(z) ? "—" : (z >= 0 ? "+" : "−") + Math.abs(z).toFixed(1);
const fmtC = z => { if (z == null || !isFinite(z)) return "—"; const c = normCdf(z) * 100; return c < 0.1 ? "<0.1" : c > 99.9 ? ">99.9" : c < 1 || c > 99 ? c.toFixed(1) : String(Math.round(c)); };
const sexN = child => child.sex === "F" ? 2 : child.sex === "M" ? 1 : 0;

function assess(child, g) {
  const sex = sexN(child);
  const chronoM = ageDays(child.dob, g.date) / MO;
  const ageM = devAgeMonths(child, g.date);
  const bmi = g.wt && g.ht ? g.wt / Math.pow(g.ht / 100, 2) : null;
  const out = { ageM, chronoM, bmi, flags: [], ref: "" };
  if (!sex) { out.ref = "Set sex to calculate"; return out; }
  if (ageM < 0) { out.ref = "Before term age: use Fenton / INTERGROWTH charts"; return out; }
  if (ageM <= 60) {
    out.ref = "WHO";
    if (g.wt) out.wz = lmsZ(g.wt, lmsAt("wfa", sex, ageM), true);
    if (g.ht) out.hz = lmsZ(g.ht, lmsAt("lhfa", sex, ageM), false);
    if (bmi) out.bz = lmsZ(bmi, lmsAt("bfa", sex, ageM), true);
    if (g.hc) out.hcz = lmsZ(g.hc, lmsAt("hcfa", sex, ageM), false);
    if (out.hz < -3) out.flags.push("Severe stunting (L/H < −3 SD)"); else if (out.hz < -2) out.flags.push("Stunting (L/H < −2 SD)");
    if (out.wz < -3) out.flags.push("Severely underweight (< −3 SD)"); else if (out.wz < -2) out.flags.push("Underweight (< −2 SD)");
    if (out.bz < -3) out.flags.push("Severe wasting (BMI < −3 SD)"); else if (out.bz < -2) out.flags.push("Wasting (BMI < −2 SD)");
    if (out.bz > 3) out.flags.push("Obese (BMI > +3 SD)"); else if (out.bz > 2) out.flags.push("Overweight (BMI > +2 SD)");
    if (out.hcz < -2) out.flags.push("Head circumference < −2 SD"); else if (out.hcz > 2) out.flags.push("Head circumference > +2 SD");
  } else if (ageM <= 216) {
    out.ref = "IAP 2015";
    const y = Math.max(5, ageM / 12);
    if (g.wt) out.wz = iapZ("weight", sex, y, g.wt);
    if (g.ht) out.hz = iapZ("height", sex, y, g.ht);
    if (bmi) {
      out.bz = iapZ("bmi", sex, y, bmi);
      const row = iapRow("bmi", sex, y);
      if (bmi >= row[6]) out.flags.push("Obese (≥ 27 adult-equivalent)");
      else if (bmi >= row[5]) out.flags.push("Overweight (≥ 23 adult-equivalent)");
      else if (bmi < row[0]) out.flags.push("BMI < 3rd centile");
    }
    if (out.hz < -1.8808) out.flags.push("Height < 3rd centile");
    if (out.wz < -1.8808) out.flags.push("Weight < 3rd centile");
  } else out.ref = "Over 18 years";
  return out;
}
function midParental(child) {
  const f = Number(child.fatherHt), m = Number(child.motherHt);
  if (!(f > 100 && m > 100) || !sexN(child)) return null;
  const t = (f + m + (child.sex === "M" ? 13 : -13)) / 2;
  return { t, lo: t - 8.5, hi: t + 8.5 };
}

/* =====================================================================
   5. DEVELOPMENT — six domains, milestone ages and red-flag limits
   med = age (months) by which about half to three-quarters of children
   achieve it; lim = age by which nearly all do (not yet after this = red flag).
   Compiled from: Ghai Essential Pediatrics (10th ed., Development chapter);
   Nelson Textbook of Pediatrics (22nd ed., Developmental surveillance);
   Mary Sheridan's "From Birth to Five Years" (5th ed.); Illingworth,
   "The Development of the Infant and Young Child"; CDC "Learn the Signs.
   Act Early." (2022); AAP developmental surveillance guidance.
   ===================================================================== */
const DOMAINS = [
  { k: "GM", name: "Gross motor", short: "Gross motor", color: "#3E8E41" },
  { k: "FM", name: "Fine motor & vision", short: "Fine motor", color: "#2A7AA0" },
  { k: "RL", name: "Understanding (receptive language)", short: "Understanding", color: "#7B4DB5" },
  { k: "EL", name: "Talking (expressive language)", short: "Talking", color: "#C0397B" },
  { k: "SE", name: "Social & emotional", short: "Social", color: "#D9762B" },
  { k: "CA", name: "Thinking & self-help (cognitive / adaptive)", short: "Thinking", color: "#8A6D1F" }
];
const DOM = Object.fromEntries(DOMAINS.map(d => [d.k, d]));
const MS = [
  ["gm1", "GM", 1, 3, "Lifts head briefly when on tummy"],
  ["gm2", "GM", 3, 5, "Holds head steady when held upright (head control)"],
  ["gm3", "GM", 5, 7, "Rolls over"],
  ["gm4", "GM", 6, 8, "Sits with support"],
  ["gm5", "GM", 8, 10, "Sits alone steadily without support"],
  ["gm6", "GM", 9, 12, "Crawls or creeps"],
  ["gm7", "GM", 9, 12, "Pulls to stand"],
  ["gm8", "GM", 10, 13, "Walks holding on to furniture (cruises)"],
  ["gm9", "GM", 12, 15, "Stands alone"],
  ["gm10", "GM", 13, 18, "Walks alone"],
  ["gm11", "GM", 18, 24, "Runs"],
  ["gm12", "GM", 24, 30, "Kicks a ball"],
  ["gm13", "GM", 24, 30, "Goes up stairs, two feet per step"],
  ["gm14", "GM", 30, 36, "Jumps with both feet off the ground"],
  ["gm15", "GM", 36, 48, "Pedals a tricycle"],
  ["gm16", "GM", 36, 48, "Goes up stairs, one foot per step"],
  ["gm17", "GM", 48, 60, "Hops on one foot"],
  ["gm18", "GM", 60, 72, "Skips"],
  ["fm1", "FM", 2, 3, "Follows a moving object past the midline"],
  ["fm2", "FM", 3, 5, "Hands open; brings hands together"],
  ["fm3", "FM", 4, 6, "Reaches for and grasps a toy"],
  ["fm4", "FM", 6, 8, "Passes a toy from one hand to the other"],
  ["fm5", "FM", 9, 11, "Picks up small things with thumb and finger (immature pincer)"],
  ["fm6", "FM", 12, 15, "Neat pincer grasp; releases objects on request"],
  ["fm7", "FM", 15, 24, "Scribbles with a crayon"],
  ["fm8", "FM", 15, 21, "Builds a tower of 2 blocks"],
  ["fm9", "FM", 24, 30, "Builds a tower of 6 blocks"],
  ["fm10", "FM", 24, 30, "Copies a vertical line"],
  ["fm11", "FM", 36, 42, "Copies a circle"],
  ["fm12", "FM", 48, 54, "Copies a cross (+)"],
  ["fm13", "FM", 54, 60, "Copies a square"],
  ["fm14", "FM", 60, 66, "Copies a triangle"],
  ["fm15", "FM", 60, 72, "Writes own name"],
  ["rl1", "RL", 1, 3, "Startles or quietens to sounds"],
  ["rl2", "RL", 4, 6, "Turns head towards a voice"],
  ["rl3", "RL", 9, 12, "Responds to own name"],
  ["rl4", "RL", 9, 12, "Understands “no”"],
  ["rl5", "RL", 12, 15, "Follows a simple request with a gesture (“give me”)"],
  ["rl6", "RL", 15, 18, "Follows a one-step command without a gesture"],
  ["rl7", "RL", 18, 24, "Points to 2 or more body parts when asked"],
  ["rl8", "RL", 18, 24, "Points to pictures in a book when named"],
  ["rl9", "RL", 24, 30, "Follows two-step commands"],
  ["rl10", "RL", 30, 36, "Understands in / on / under"],
  ["rl11", "RL", 36, 42, "Answers simple “what” and “where” questions"],
  ["rl12", "RL", 48, 54, "Answers “why” questions; understands same and different"],
  ["rl13", "RL", 48, 60, "Follows three-step commands"],
  ["el1", "EL", 2, 4, "Coos (vowel sounds)"],
  ["el2", "EL", 6, 8, "Babbles single syllables (ba, da)"],
  ["el3", "EL", 9, 12, "Babbles “mama / dada” (not yet meaningful)"],
  ["el4", "EL", 12, 16, "Says 1–2 meaningful words"],
  ["el5", "EL", 18, 21, "Says 8–10 words"],
  ["el6", "EL", 24, 27, "Joins two words (“more milk”)"],
  ["el7", "EL", 24, 30, "Uses about 50 words; half of speech understood by strangers"],
  ["el8", "EL", 30, 36, "Says 3-word sentences; says own name"],
  ["el9", "EL", 36, 42, "Asks “what / where / why” questions"],
  ["el10", "EL", 36, 48, "Speech mostly understood by strangers"],
  ["el11", "EL", 48, 54, "Tells a simple story in sentences of 4+ words"],
  ["el12", "EL", 60, 72, "Speaks fluently; describes past events"],
  ["se1", "SE", 2, 3, "Social smile"],
  ["se2", "SE", 3, 5, "Recognises mother"],
  ["se3", "SE", 4, 6, "Laughs aloud"],
  ["se4", "SE", 8, 12, "Shows stranger anxiety"],
  ["se5", "SE", 10, 12, "Waves bye-bye"],
  ["se6", "SE", 10, 13, "Plays pat-a-cake / peek-a-boo"],
  ["se7", "SE", 14, 18, "Points to show you something interesting (joint attention)"],
  ["se8", "SE", 18, 24, "Pretend play (feeds a doll, talks on a toy phone)"],
  ["se9", "SE", 24, 30, "Plays alongside other children"],
  ["se10", "SE", 36, 42, "Takes turns and shares"],
  ["se11", "SE", 48, 54, "Plays cooperatively; has a friend"],
  ["se12", "SE", 60, 66, "Follows rules in group games"],
  ["ca1", "CA", 8, 10, "Looks for a dropped toy"],
  ["ca2", "CA", 9, 12, "Finds a toy hidden under a cloth (object permanence)"],
  ["ca3", "CA", 12, 18, "Drinks from a cup"],
  ["ca4", "CA", 15, 20, "Feeds self with a spoon (some spilling)"],
  ["ca5", "CA", 18, 24, "Copies household tasks"],
  ["ca6", "CA", 24, 36, "Tells you when wet or needs the toilet"],
  ["ca7", "CA", 36, 42, "Knows own full name, age and whether boy or girl"],
  ["ca8", "CA", 42, 54, "Names 3 or more colours"],
  ["ca9", "CA", 48, 54, "Counts 4–5 objects correctly"],
  ["ca10", "CA", 48, 60, "Dresses and undresses with little help"],
  ["ca11", "CA", 60, 72, "Counts 10 or more objects; knows home address or area"]
].map(([id, d, med, lim, t]) => ({ id, d, med, lim, t }));
const MS_BY = Object.fromEntries(MS.map(m => [m.id, m]));
const MAX_MS_AGE = 72;

// Developmental age in one domain on a date: age of the most advanced milestone
// achieved; if every milestone typical for the child's age is achieved, at least
// the child's age. null when no milestone in the domain is expected yet.
function daAt(child, dom, date, ageM) {
  const items = MS.filter(m => m.d === dom);
  if (!items.some(m => m.med <= ageM)) return null;
  let hi = 0, allBelow = true;
  items.forEach(m => { const r = child.ms[m.id], ok = r?.date && r.date <= date; if (ok && m.med > hi) hi = m.med; if (!ok && m.med <= ageM) allBelow = false; });
  return allBelow ? Math.max(hi, Math.round(ageM * 2) / 2) : hi;
}
function makeSnapshot(child, date, extra = {}) {
  const ageM = Math.max(0, devAgeMonths(child, date)), da = {};
  DOMAINS.forEach(d => { da[d.k] = daAt(child, d.k, date, ageM); });
  return { id: uid(), date, ageM, da, ...extra };
}
function devStatus(child) {
  const age = devAgeMonths(child);
  const checks = [...(child.devChecks || [])].sort((a, b) => a.date.localeCompare(b.date));
  const latest = checks[checks.length - 1] || null;
  const assessed = checks.length > 0 || Object.keys(child.ms).length > 0;
  const flags = [];
  if (assessed && age <= MAX_MS_AGE + 12) MS.forEach(m => { if (!child.ms[m.id]?.date && age > m.lim) flags.push(m); });
  const other = [];
  if (latest?.regression) other.push("Loss of skills (regression) reported");
  if (latest?.mchat != null && latest.mchat >= 3) other.push(`M-CHAT-R score ${latest.mchat}`);
  const inRange = age >= 1 && age <= MAX_MS_AGE;
  const gap = latest ? daysBetween(latest.date, todayISO()) : Infinity;
  const due = inRange && gap > (age < 24 ? 90 : 180);
  return { age, latest, checks, flags, other, due, inRange, any: flags.length + other.length > 0 };
}
const dq = (da, age) => da != null && age > 0.5 ? Math.round(da / age * 100) : null;

// Bar profile: developmental age per domain against corrected age
function devProfileSVG(child, snap) {
  const W = 760, rowH = 34, ml = 170, mr = 70, H = DOMAINS.length * rowH + 46;
  const age = snap ? snap.ageM : Math.max(0, devAgeMonths(child));
  const maxX = Math.max(12, Math.ceil(Math.max(age, ...DOMAINS.map(d => snap?.da[d.k] || 0)) / 6) * 6 + 6);
  const X = v => ml + v / maxX * (W - ml - mr);
  let g = "";
  for (let x = 0; x <= maxX; x += maxX > 48 ? 12 : 6) g += `<line x1="${X(x)}" x2="${X(x)}" y1="20" y2="${H - 24}" stroke="#E6E9E0"/><text x="${X(x)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#556">${x}m</text>`;
  const bars = DOMAINS.map((d, i) => {
    const y = 24 + i * rowH, raw = snap?.da[d.k], v = raw || 0, q = dq(raw, age);
    return `<text x="${ml - 8}" y="${y + 17}" text-anchor="end" font-size="12" fill="#223">${d.short}</text>
      <rect x="${ml}" y="${y + 4}" width="${Math.max(0, X(v) - ml)}" height="20" rx="4" fill="${d.color}"><title>${d.name}: developmental age ${v} m</title></rect>
      <text x="${X(v) + 6}" y="${y + 18}" font-size="12" fill="#223" font-weight="700">${raw == null ? "not yet measurable" : `${v} m${q != null ? ` · DQ ${q}` : ""}`}</text>`;
  }).join("");
  const ax = X(age), a70 = X(age * 0.7);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Developmental profile"><rect width="${W}" height="${H}" fill="#fff"/>${g}
    <rect x="${a70}" y="20" width="${ax - a70}" height="${H - 44}" fill="#F4C430" opacity=".16"/>
    <line x1="${ax}" x2="${ax}" y1="16" y2="${H - 24}" stroke="#1F2617" stroke-width="2" stroke-dasharray="4 3"/>
    <text x="${ax}" y="13" font-size="11" text-anchor="middle" fill="#1F2617" font-weight="700">age ${age.toFixed(1)} m</text>
    <line x1="${a70}" x2="${a70}" y1="20" y2="${H - 24}" stroke="#D9653B" stroke-width="1.5" stroke-dasharray="2 3"/>${bars}</svg>`;
}
// Progress over time: developmental age vs age, one line per domain
function devProgressSVG(child) {
  const checks = [...child.devChecks].sort((a, b) => a.date.localeCompare(b.date));
  if (!checks.length) return "";
  const W = 760, H = 380, ml = 48, mr = 130, mt = 16, mb = 36, pw = W - ml - mr, ph = H - mt - mb;
  const maxA = Math.max(12, Math.ceil(Math.max(...checks.map(c => c.ageM), ...checks.flatMap(c => Object.values(c.da).filter(v => v != null))) / 6) * 6);
  const X = v => ml + v / maxA * pw, Y = v => mt + ph - v / maxA * ph;
  let g = "";
  const step = maxA > 48 ? 12 : 6;
  for (let v = 0; v <= maxA; v += step) g += `<line x1="${X(v)}" x2="${X(v)}" y1="${mt}" y2="${mt + ph}" stroke="#E6E9E0"/><text x="${X(v)}" y="${mt + ph + 15}" font-size="11" text-anchor="middle" fill="#556">${v}</text><line x1="${ml}" x2="${ml + pw}" y1="${Y(v)}" y2="${Y(v)}" stroke="#E6E9E0"/><text x="${ml - 6}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#556">${v}</text>`;
  const ref = `<polygon points="${X(0)},${Y(0)} ${X(maxA)},${Y(maxA)} ${X(maxA)},${Y(maxA * 0.7)}" fill="#F4C430" opacity=".14"/>
    <line x1="${X(0)}" y1="${Y(0)}" x2="${X(maxA)}" y2="${Y(maxA)}" stroke="#1F2617" stroke-width="1.6" stroke-dasharray="5 4"/>
    <line x1="${X(0)}" y1="${Y(0)}" x2="${X(maxA)}" y2="${Y(maxA * 0.7)}" stroke="#D9653B" stroke-width="1.4" stroke-dasharray="2 3"/>
    <text x="${X(maxA) + 4}" y="${Y(maxA) + 4}" font-size="11" fill="#1F2617">expected</text><text x="${X(maxA) + 4}" y="${Y(maxA * 0.7) + 4}" font-size="11" fill="#D9653B">DQ 70</text>`;
  const lines = DOMAINS.map((d, i) => {
    const pts = checks.filter(c => c.da[d.k] != null).map(c => [X(c.ageM), Y(c.da[d.k]), c]);
    const path = pts.map((p, j) => `${j ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
    return `<path d="${path}" fill="none" stroke="${d.color}" stroke-width="2.2"/>${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.6" fill="${d.color}"><title>${d.short}: ${p[2].da[d.k]} m at age ${p[2].ageM.toFixed(1)} m (${fmtDate(p[2].date)})</title></circle>`).join("")}`;
  }).join("");
  const ly = mt + ph - DOMAINS.length * 18;
  const legend = DOMAINS.map((d, i) => `<rect x="${ml + pw + 14}" y="${ly + i * 18}" width="12" height="4" fill="${d.color}"/><text x="${ml + pw + 30}" y="${ly + 6 + i * 18}" font-size="11" fill="#223">${d.short}</text>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Developmental progress over time"><rect width="${W}" height="${H}" fill="#fff"/>${g}${ref}${lines}${legend}
    <text x="${ml + pw / 2}" y="${H - 4}" font-size="11" text-anchor="middle" fill="#556">Age${correctionDays(child) ? " (corrected under 2 y)" : ""} in months</text>
    <text x="12" y="${mt + ph / 2}" font-size="11" fill="#556" transform="rotate(-90 12 ${mt + ph / 2})" text-anchor="middle">Developmental age (months)</text></svg>`;
}


function growthSVG(c, ind, ref) {
  const sex = sexN(c); if (!sex) return "";
  const W = 760, H = 430, ml = 50, mr = 70, mt = 18, mb = 42, pw = W - ml - mr, ph = H - mt - mb;
  const who = ref === "WHO";
  const lastAge = Math.max(devAgeMonths(c), ...c.growth.map(g => devAgeMonths(c, g.date)));
  const xMin = who ? 0 : 5, xMax = who ? Math.min(60, Math.max(12, Math.ceil((lastAge + 3) / 6) * 6)) : 18; // months (WHO) or years (IAP)
  const tbl = { wt: "wfa", ht: "lhfa", bmi: "bfa", hc: "hcfa" }[ind], iapInd = { wt: "weight", ht: "height", bmi: "bmi" }[ind];
  let lines = [];
  if (who) {
    [[-1.8808, "3rd"], [-1.0364, "15th"], [0, "50th"], [1.0364, "85th"], [1.8808, "97th"]].forEach(([z, lab]) => {
      const pts = []; for (let m = 0; m <= xMax + 0.01; m += 0.5) pts.push([m, lmsVal(lmsAt(tbl, sex, m), z)]);
      lines.push({ pts, lab, main: z === 0, red: Math.abs(z) > 1.8 });
    });
  } else {
    const labs = ind === "bmi" ? ["3rd", "5th", "10th", "25th", "50th", "23 adult-eq", "27 adult-eq"] : ["3rd", "10th", "25th", "50th", "75th", "90th", "97th"];
    labs.forEach((lab, k) => { const pts = []; for (let y = 5; y <= 18.001; y += 0.5) pts.push([y, iapRow(iapInd, sex, y)[k]]); lines.push({ pts, lab, main: lab === "50th", red: lab === "3rd" || lab === "97th" || lab.includes("adult") }); });
  }
  const kids = [...c.growth].sort((a, b) => a.date.localeCompare(b.date)).map(g => {
    const am = devAgeMonths(c, g.date), val = ind === "bmi" ? (g.wt && g.ht ? g.wt / Math.pow(g.ht / 100, 2) : null) : g[ind];
    return { x: who ? am : am / 12, y: val, date: g.date };
  }).filter(p => p.y && p.x >= xMin - 0.01 && p.x <= xMax + 0.01);
  const ys = [...lines.flatMap(l => l.pts.map(p => p[1])), ...kids.map(p => p.y)];
  const mp = ind === "ht" && !who ? midParental(c) : null;
  if (mp) ys.push(mp.lo, mp.hi);
  let yMin = Math.min(...ys), yMax = Math.max(...ys); const padY = (yMax - yMin) * 0.04; yMin -= padY; yMax += padY;
  const X = x => ml + (x - xMin) / (xMax - xMin) * pw, Yp = y => mt + ph - (y - yMin) / (yMax - yMin) * ph;
  const step = (yMax - yMin) > 120 ? 20 : (yMax - yMin) > 50 ? 10 : (yMax - yMin) > 20 ? 5 : (yMax - yMin) > 8 ? 2 : 1;
  let grid = "";
  for (let y = Math.ceil(yMin / step) * step; y <= yMax; y += step) grid += `<line x1="${ml}" x2="${ml + pw}" y1="${Yp(y)}" y2="${Yp(y)}" stroke="#E6E9E0"/><text x="${ml - 6}" y="${Yp(y) + 4}" text-anchor="end" font-size="11" fill="#556">${y}</text>`;
  const xStep = who ? (xMax <= 24 ? 2 : 6) : 1;
  const xs = Array.from({ length: Math.floor((xMax - xMin) / xStep) + 1 }, (_, i) => xMin + i * xStep);
  xs.forEach(x => { grid += `<line x1="${X(x)}" x2="${X(x)}" y1="${mt}" y2="${mt + ph}" stroke="#E6E9E0"/><text x="${X(x)}" y="${mt + ph + 16}" text-anchor="middle" font-size="11" fill="#556">${who ? (x % 12 === 0 ? x / 12 + "y" : x + "m") : x + "y"}</text>`; });
  const path = pts => pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Yp(p[1]).toFixed(1)}`).join("");
  const curves = lines.map(l => `<path d="${path(l.pts)}" fill="none" stroke="${l.red ? "#D9653B" : l.main ? "#2E7D32" : "#8BA27A"}" stroke-width="${l.main ? 2.2 : 1.3}" ${l.lab.includes("adult") ? 'stroke-dasharray="5 4"' : ""}/>`).join("");
  const labelsRaw = lines.map(l => ({ y: Yp(l.pts[l.pts.length - 1][1]), t: l.lab }));
  labelsRaw.sort((a, b) => a.y - b.y); for (let i = 1; i < labelsRaw.length; i++) if (labelsRaw[i].y - labelsRaw[i - 1].y < 12) labelsRaw[i].y = labelsRaw[i - 1].y + 12;
  const labels = labelsRaw.map(l => `<text x="${ml + pw + 5}" y="${l.y + 4}" font-size="11" fill="#445">${l.t}</text>`).join("");
  const kidPath = kids.length > 1 ? `<path d="${path(kids.map(k => [k.x, k.y]))}" fill="none" stroke="#1F2617" stroke-width="2.4"/>` : "";
  const dots = kids.map(k => `<circle cx="${X(k.x)}" cy="${Yp(k.y)}" r="4.5" fill="#F4C430" stroke="#1F2617" stroke-width="2"><title>${fmtDate(k.date)}: ${k.y.toFixed(1)}</title></circle>`).join("");
  const mpBar = mp ? `<line x1="${X(17.8)}" x2="${X(17.8)}" y1="${Yp(mp.hi)}" y2="${Yp(mp.lo)}" stroke="#7B4DB5" stroke-width="5" stroke-linecap="round"><title>Mid-parental target ${mp.t.toFixed(1)} cm (±8.5)</title></line>` : "";
  const unit = { wt: "Weight (kg)", ht: who ? "Length / height (cm)" : "Height (cm)", bmi: "BMI (kg/m²)", hc: "Head circumference (cm)" }[ind];
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${unit} chart">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>${grid}${curves}${labels}${mpBar}${kidPath}${dots}
    <text x="${ml}" y="12" font-size="12" font-weight="700" fill="#1F2617">${unit} · ${who ? "WHO Child Growth Standards 0–5 y" : "IAP 2015 charts 5–18 y"} · ${sex === 1 ? "Boys" : "Girls"}</text>
    <text x="${ml + pw / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#556">Age${correctionDays(c) ? " (corrected under 2 y)" : ""}</text></svg>`;
}

function scoreBand(v) { const n = Number(v); if (v === "" || !isFinite(n)) return ""; if (n >= 130) return "Very superior"; if (n >= 120) return "Superior"; if (n >= 110) return "High average"; if (n >= 90) return "Average"; if (n >= 80) return "Low average"; if (n >= 70) return "Borderline"; if (n >= 50) return "Mild ID range"; if (n >= 35) return "Moderate ID range"; return "Severe range"; }

const DEFAULT_SETTINGS = { clinicName: "", doctorName: "", degrees: "", regNo: "", clinicPhone: "", clinicEmail: "", address: "", logo: "", autoLockMin: 5, jeDefault: false };
const logoImg = (h = 40) => { const l = safeImg(state?.settings?.logo); return l ? `<img src="${l}" alt="Clinic logo" style="height:${h}px; width:auto; max-width:${h * 3}px; border-radius:6px; background:#fff; object-fit:contain;" />` : ""; };
function letterhead(dark) {
  const s = state.settings, ink = dark ? "#1F2617" : "var(--gold)";
  return `<div style="display:flex; gap:14px; align-items:center;">${logoImg(56)}<div><div style="font-size:20px; font-weight:800; color:${ink}; line-height:1.15;">${esc(s.clinicName || "Clinic name")}</div>
    <div style="font-weight:700;">${esc(s.doctorName || "Doctor name")}${s.degrees ? ", " + esc(s.degrees) : ""}</div>
    <div class="small">${[s.regNo && "Reg. No. " + esc(s.regNo), s.clinicPhone && "Ph: " + esc(s.clinicPhone), s.clinicEmail && esc(s.clinicEmail)].filter(Boolean).join(" · ")}</div>
    ${s.address ? `<div class="small" style="white-space:pre-line;">${esc(s.address)}</div>` : ""}</div></div>`;
}

function normalizeChild(c) {
  const n = {
    id: uid(), name: "", sex: "", dob: todayISO(), gaWeeks: 40, birthWt: "", parentName: "", relation: "Mother", phone: "", email: "",
    fatherHt: "", motherHt: "", schedule: "IAP", jeEndemic: false, optedOut: false, optOutReason: "",
    consent: {}, doses: {}, otherDoses: [], growth: [], ms: {}, msNo: {}, devChecks: [], legacyMilestones: null, psych: [], visits: [], photos: {}, messages: [], history: [], parentPhones: [],
    createdAt: todayISO(), ...c
  };
  if (!/^[A-Za-z0-9_-]+$/.test(n.id)) n.id = uid();
  if (n.schedule !== "UIP") n.schedule = "IAP";
  if (!Array.isArray(n.parentPhones)) n.parentPhones = [];
  return n;
}

// One close-up photo at birth and one per birthday (1–18 y).
const PHOTO_SLOTS = ["Birth", ...Array.from({ length: 18 }, (_, i) => `${i + 1} y`)];
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
// Parents may send the birthday photo from the birthday until 30 days after it.
function birthdayPhotoWindow(c, on = todayISO()) {
  const n = calMonths(c.dob, on) / 12 | 0; if (n < 1 || n > 18) return null;
  const from = addMonthsISO(c.dob, n * 12), to = addDays(from, 30);
  return on >= from && on <= to ? { n, slot: `${n} y`, from, to } : null;
}
// Indian mobile numbers in the +91XXXXXXXXXX form Firebase phone sign-in uses.
function e164(p) { const d = waNumber(p); return /^91[6-9]\d{9}$/.test(d) ? "+" + d : ""; }
const slotTimes = (start, end, mins) => { const out = []; const toM = t => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; }; for (let t = toM(start); t + mins <= toM(end); t += mins) out.push(pad2(Math.floor(t / 60)) + ":" + pad2(t % 60)); return out; };
const fmtTime = t => { const [h, m] = String(t).split(":").map(Number); return `${((h + 11) % 12) + 1}:${pad2(m)} ${h < 12 ? "AM" : "PM"}`; };
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const nowISO = () => new Date().toISOString();
const fmtStamp = iso => { if (!iso) return ""; const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); };
