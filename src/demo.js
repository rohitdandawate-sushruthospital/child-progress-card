/* =====================================================================
   DEMO MODE (#demo): the whole app runs on sample children kept in this
   browser tab's memory, through a stand-in for the Firebase functions the
   app uses. Nothing is sent anywhere and everything resets on reload.
   ===================================================================== */
const DEMO = /^#demo\b/.test(location.hash);
function makeDemoFirebase(user) {
  const store = new Map(), listeners = new Set();
  let autoN = 0;
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const segs = (base, p) => [...(base && base.path ? base.path.split("/") : []), ...p.flatMap(x => String(x).split("/"))];
  const docRef = path => ({ type: "doc", path, id: path.split("/").pop() });
  const collRef = path => ({ type: "coll", path, id: path.split("/").pop(), cons: [] });
  const snapDoc = path => ({ id: path.split("/").pop(), ref: docRef(path), exists: () => store.has(path), data: () => clone(store.get(path)) });
  const get = (o, f) => f.split(".").reduce((a, k) => a == null ? a : a[k], o);
  function runQuery(q) {
    const depth = q.path.split("/").length + 1;
    let rows = [...store.keys()].filter(k => k.startsWith(q.path + "/") && k.split("/").length === depth).map(k => ({ k, d: store.get(k) }));
    for (const c of q.cons) {
      if (c.t === "where") rows = rows.filter(({ d }) => { const v = get(d, c.f); return c.op === "==" ? v === c.v : c.op === ">=" ? v >= c.v : c.op === "array-contains" ? Array.isArray(v) && v.includes(c.v) : true; });
      if (c.t === "orderBy") rows.sort((a, b) => { const x = get(a.d, c.f), y = get(b.d, c.f); return (x > y ? 1 : x < y ? -1 : 0) * (c.dir === "desc" ? -1 : 1); });
      if (c.t === "limit") rows = rows.slice(0, c.n);
    }
    const docs = rows.map(r => snapDoc(r.k));
    return { docs, size: docs.length, empty: !docs.length, forEach: fn => docs.forEach(fn) };
  }
  const read = ref => ref.type === "doc" ? snapDoc(ref.path) : runQuery(ref);
  const changed = () => setTimeout(() => listeners.forEach(l => { try { l.cb(read(l.ref)); } catch (e) { console.error(e); } }), 0);
  const write = (path, data, merge) => { store.set(path, merge ? { ...(store.get(path) || {}), ...clone(data) } : clone(data)); };
  const fx = {
    initializeApp: () => ({}), getAuth: () => ({ currentUser: user, settings: {} }), getFirestore: () => ({}),
    connectAuthEmulator() {}, connectFirestoreEmulator() {},
    onAuthStateChanged: (a, cb) => { setTimeout(() => cb(a.currentUser), 0); return () => {}; },
    getRedirectResult: () => Promise.resolve(null), signInWithPopup: () => Promise.resolve(), signInWithRedirect() {},
    signOut: () => { location.hash = ""; location.reload(); return Promise.resolve(); },
    GoogleAuthProvider: function () {}, RecaptchaVerifier: function () { this.clear = () => {}; },
    signInWithPhoneNumber: () => Promise.reject({ code: "demo" }),
    doc: (base, ...p) => base && base.type === "coll" && !p.length ? docRef(base.path + "/d" + Date.now().toString(36) + (autoN++)) : docRef(segs(base, p).join("/")),
    collection: (base, ...p) => collRef(segs(base, p).join("/")),
    query: (c, ...cons) => ({ ...c, cons: [...c.cons, ...cons] }),
    where: (f, op, v) => ({ t: "where", f, op, v }), orderBy: (f, dir) => ({ t: "orderBy", f, dir }), limit: n => ({ t: "limit", n }), limitToLast: n => ({ t: "limit", n }),
    getDoc: async ref => read(ref), getDocs: async ref => read(ref),
    setDoc: async (ref, data, o) => { write(ref.path, data, o?.merge); changed(); },
    updateDoc: async (ref, data) => { if (!store.has(ref.path)) throw { code: "not-found" }; write(ref.path, data, true); changed(); },
    deleteDoc: async ref => { store.delete(ref.path); changed(); },
    addDoc: async (c, data) => { const r = fx.doc(c); write(r.path, data); changed(); return r; },
    onSnapshot: (ref, cb) => { const l = { ref, cb }; listeners.add(l); setTimeout(() => cb(read(ref)), 0); return () => listeners.delete(l); },
    writeBatch: () => { const ops = []; return { set: (r, d, o) => ops.push(() => write(r.path, d, o?.merge)), update: (r, d) => ops.push(() => write(r.path, d, true)), delete: r => ops.push(() => store.delete(r.path)), commit: async () => { ops.forEach(f => f()); changed(); } }; },
    serverTimestamp: () => new Date().toISOString(),
    _seed: (path, data) => write(path, data)
  };
  return fx;
}

// Sample clinic: 4 children, immunisation days, a booking, parent updates and messages.
async function seedDemo(fx, pinHashFn) {
  const s = (p, d) => fx._seed(p, d);
  s("clinic/public", { ...DEFAULT_SETTINGS, clinicName: "Demo Child Clinic", doctorName: "Dr. Demo", degrees: "MBBS, MD (Paediatrics)", clinicPhone: "020 1234 5678", address: "Sample address, Pune", notice: { text: "Clinic closed on Sunday. Pulse polio booth open at the clinic on Sunday 8 am–1 pm.", at: nowISO() } });
  const priv = { autoLockMin: 15, jeDefault: false, audit: [] };
  if (pinHashFn) { priv.pinSalt = "demo"; priv.pinHash = await pinHashFn("1234", "demo"); }
  s("clinic/private", priv);
  const kids = sampleChildren();
  kids[0].parentPhones = ["+919820111111"]; kids[1].parentPhones = ["+919820111111"];
  kids.forEach(c => { const { photos, ...rest } = c; s("children/" + c.id, JSON.parse(JSON.stringify(rest))); });
  // Immunisation days: the next 6 Saturdays, 10 am–1 pm, 15-min slots, 3 per slot.
  const t = today0(); t.setDate(t.getDate() + ((6 - t.getDay() + 7) % 7 || 7));
  for (let w = 0; w < 6; w++) { const iso = addDays(toISO(t), w * 7); s("sessions/" + iso, { date: iso, open: true, start: "10:00", end: "13:00", slotMin: 15, capacity: 3, slots: slotTimes("10:00", "13:00", 15), note: "Bring the vaccination card" }); }
  const d1 = toISO(t), bid = `${d1}_1030_1`;
  s("claims/" + bid, { date: d1, slot: "10:30", n: 1 });
  s("bookings/" + bid, { date: d1, slot: "10:30", n: 1, childId: "s_diya", childName: "Diya Patel", uid: "demo-parent", phone: "+919820111111", status: "booked", at: nowISO(), vaccines: ["Influenza (annual)"] });
  const at = m => new Date(Date.now() - m * 60000).toISOString();
  s("children/s_aarav/messages/m1", { from: "doctor", text: "Hello Sneha, Aarav is due for his MR-1 vaccine at 9 months. Please book a slot in the app.", at: at(600), by: "Dr. Demo", readByParent: true });
  s("children/s_aarav/messages/m2", { from: "parent", uid: "demo-parent", text: "Thank you doctor. Booked for Saturday. He has a mild cold, is that OK?", at: at(45) });
  s("inbox/i1", { type: "message", childId: "s_aarav", uid: "demo-parent", phone: "+919820111111", at: at(45), done: false, data: { text: "Thank you doctor. Booked for Saturday. He has a mild cold, is that OK?" } });
  s("inbox/i2", { type: "growth", childId: "s_aarav", uid: "demo-parent", phone: "+919820111111", at: at(30), done: false, data: { date: todayISO(), wt: 8.9, ht: 72, hc: null } });
  s("inbox/i3", { type: "milestones", childId: "s_aarav", uid: "demo-parent", phone: "+919820111111", at: at(20), done: false, data: { date: todayISO(), answers: Object.fromEntries(MS.filter(m => m.med >= 7 && m.med <= 10).slice(0, 5).map((m, i) => [m.id, i === 4 ? 0 : 1])), regression: false, note: "He waves bye-bye now!" } });
}
function demoBanner(otherLink, otherLabel) {
  const b = document.createElement("div");
  b.style.cssText = "position:sticky; top:0; z-index:50; background:#F4C430; color:#1A2012; padding:8px 14px; font-weight:700; font-size:14px; display:flex; gap:12px; flex-wrap:wrap; align-items:center; justify-content:center;";
  b.innerHTML = `<span>Demo with sample children. Nothing is saved; reloading resets it.</span><a href="${otherLink}" style="color:#1A2012;">${otherLabel}</a><a href="./" onclick="location.hash=''; setTimeout(() => location.reload(), 0);" style="color:#1A2012;">Set up my clinic →</a>`;
  document.body.prepend(b);
}
function sampleDev(c, checkMonths, notYet = []) {
  const corr = correctionDays(c);
  checkMonths.forEach(cm => {
    const date = addDays(c.dob, Math.round(cm * MO) + (cm < 24 ? corr : 0));
    if (date > todayISO()) return;
    MS.forEach(m => { if (m.med <= cm && !c.ms[m.id] && !notYet.includes(m.id)) c.ms[m.id] = { date, by: "clinic" }; });
    c.devChecks.push(makeSnapshot(c, date, { by: "clinic", notes: "" }));
  });
  const last = c.devChecks[c.devChecks.length - 1];
  notYet.forEach(id => { c.msNo[id] = last?.date || todayISO(); });
  return c;
}
function sampleChildren() {
  const ago = daysAgoISO, D = (list, date) => Object.fromEntries(list.map(id => [id, { date }]));
  const aDob = ago(275), dDob = ago(1840), kDob = ago(4760), iDob = ago(130);
  return [
    sampleDev(normalizeChild({ id: "s_aarav", sample: true, name: "Aarav Sharma", sex: "M", dob: aDob, gaWeeks: 39, birthWt: 3.1, parentName: "Sneha Sharma", relation: "Mother", phone: "919820111111", email: "sneha@example.com", fatherHt: 175, motherHt: 160, schedule: "IAP",
      consent: { date: aDob, schedule: "IAP", dataConsent: true },
      doses: { ...D(["bcg", "opv0", "hepb1"], aDob), ...D(["dtp1", "rota1", "pcv1"], ago(233)), ...D(["dtp2", "rota2", "pcv2"], ago(205)), ...D(["dtp3", "pcv3"], ago(177)), ...D(["flu1", "tcv"], ago(95)), ...D(["flu2"], ago(66)) },
      growth: [{ date: aDob, wt: 3.1, ht: 50, hc: 34.5 }, { date: ago(183), wt: 5.9, ht: 60, hc: 40.2 }, { date: ago(92), wt: 7.6, ht: 67, hc: 43.1 }, { date: ago(2), wt: 8.7, ht: 71.5, hc: 44.8 }],
      visits: [{ id: uid(), date: ago(2), reason: "9-month well-baby visit", notes: "Thriving. Not babbling double syllables yet per parent.", advice: "Talk, read and sing daily. Review speech at next visit.", next: addDays(todayISO(), 5) }],
      messages: [{ date: ago(2), text: "Please keep talking and reading to Aarav every day. See you next week.", ch: "note" }] }), [2, 4, 6, 9], ["el3"]),
    sampleDev(normalizeChild({ id: "s_diya", sample: true, name: "Diya Patel", sex: "F", dob: dDob, gaWeeks: 38, birthWt: 3.0, parentName: "Rohan Patel", relation: "Father", phone: "919820222222", fatherHt: 170, motherHt: 155, schedule: "UIP",
      consent: { date: dDob, schedule: "UIP", dataConsent: true },
      doses: { ...D(["bcg", "opv0", "hepb1"], dDob), ...D(["u_opv1", "dtp1", "u_fipv1", "rota1", "pcv1"], addDays(dDob, 43)), ...D(["u_opv2", "dtp2", "rota2"], addDays(dDob, 72)), ...D(["u_opv3", "dtp3", "u_fipv2", "rota3", "pcv3"], addDays(dDob, 100)),
        ...D(["mmr1", "pcvb", "u_fipv3", "u_vita1"], addDays(dDob, 280)), ...D(["mmr2", "dtpb1", "u_opvb", "u_vita2"], addDays(dDob, 520)), ...Object.fromEntries([3, 4, 5, 6, 7, 8, 9].map(i => [`u_vita${i}`, { date: addDays(dDob, M_(24 + (i - 3) * 6) + 5) }])), dtpb2: { date: ago(12) } },
      growth: [{ date: dDob, wt: 3.0, ht: 49.5, hc: 34 }, { date: addDays(dDob, 366), wt: 9.2, ht: 75, hc: 45.5 }, { date: addDays(dDob, 1096), wt: 14.1, ht: 95, hc: 49 }, { date: ago(12), wt: 18.0, ht: 109.5, hc: 50.5 }],
      psych: [{ id: uid(), date: ago(400), test: "BKT", score: 106, assessor: "", note: "Age-appropriate verbal reasoning" }],
      messages: [{ date: ago(12), text: "Diya's 5-year check-up went well. School readiness looks great!", ch: "note" }] }), [6, 12, 18, 24, 36, 48, 60]),
    normalizeChild({ id: "s_kabir", sample: true, name: "Kabir Nair", sex: "M", dob: kDob, gaWeeks: 40, birthWt: 3.3, parentName: "Meera Nair", relation: "Mother", phone: "919820333333", fatherHt: 172, motherHt: 158, schedule: "IAP",
      consent: { date: ago(1200), schedule: "IAP", dataConsent: true },
      doses: { ...D(["bcg", "opv0", "hepb1"], kDob), ...D(["dtp1"], addDays(kDob, 43)), ...D(["dtp2"], addDays(kDob, 71)), ...D(["dtp3"], addDays(kDob, 99)), ...D(["mmr1"], addDays(kDob, 275)), ...D(["mmr2", "var1"], addDays(kDob, 460)), ...D(["dtpb1"], addDays(kDob, 500)), ...D(["dtpb2", "mmr3"], addDays(kDob, 1700)), ...D(["tdap10"], addDays(kDob, Y_(10) + 20)) },
      otherDoses: [{ id: uid(), name: "Typhoid polysaccharide (old schedule)", date: addDays(kDob, 800), brand: "", batch: "" }],
      growth: [{ date: addDays(kDob, Y_(5)), wt: 18.5, ht: 109, hc: 50.8 }, { date: addDays(kDob, Y_(10)), wt: 32, ht: 138 }, { date: ago(20), wt: 45.5, ht: 157 }],
      psych: [{ id: uid(), date: addDays(kDob, Y_(9)), test: "MISIC", score: 114, assessor: "", note: "Consistent academic focus" }, { id: uid(), date: addDays(kDob, Y_(12)), test: "Raven's SPM", score: 116, assessor: "", note: "" }] }),
    sampleDev(normalizeChild({ id: "s_ira", sample: true, name: "Ira Deshpande", sex: "F", dob: iDob, gaWeeks: 32, birthWt: 1.6, parentName: "Kavya Deshpande", relation: "Mother", phone: "919820444444", fatherHt: 168, motherHt: 157, schedule: "IAP",
      consent: { date: iDob, schedule: "IAP", dataConsent: true },
      doses: { ...D(["bcg", "opv0", "hepb1"], addDays(iDob, 1)), ...D(["dtp1", "rota1", "pcv1"], addDays(iDob, 43)), ...D(["dtp2", "rota2", "pcv2"], addDays(iDob, 72)), ...D(["dtp3", "pcv3"], addDays(iDob, 100)), rota3: { skip: true, reason: "RV1 used" } },
      growth: [{ date: iDob, wt: 1.6, ht: 41, hc: 29.5 }, { date: addDays(iDob, 60), wt: 3.0, ht: 48.5, hc: 34 }, { date: ago(5), wt: 4.8, ht: 56.5, hc: 38.2 }] }), [2])
  ];
}
