/* =====================================================================
   2. CLOUD DATA LAYER (each clinic's own Firebase project)
   The clinic's Firebase settings are entered once in the app and kept in
   this browser. Patient data lives in the clinic's Firestore (Mumbai).
   ===================================================================== */
const CFG_KEY = "ppc-firebase-config-v1";
let FBX = null;            // Firebase SDK functions (from fb.js)
let fbApp = null, auth = null, db = null;
let state = null;          // { settings, priv, children: [], audit: [] }
let unsubs = [];
let mediaCache = {};       // childId -> { photos, signature, file }
let pendingRender = false;

function loadConfig() { if (DEMO) return { demo: true, projectId: "demo (sample data)", apiKey: "demo", appId: "demo" }; try { return JSON.parse(localStorage.getItem(CFG_KEY) || "null"); } catch (e) { return null; } }
function parseConfigText(t) {
  // Works with the whole npm snippet (imports included), the "Config" snippet, or plain JSON.
  const src = String(t), m = src.match(/firebaseConfig\s*=\s*(\{[\s\S]*?\})/) || src.match(/(\{[^{}]*apiKey[^{}]*\})/); if (!m) return null;
  const o = {}; m[1].replace(/["']?(\w+)["']?\s*:\s*["']([^"']*)["']/g, (_, k, v) => { o[k] = v.trim(); });
  return o.apiKey && o.projectId && o.appId ? { apiKey: o.apiKey, authDomain: o.authDomain || `${o.projectId}.firebaseapp.com`, projectId: o.projectId, storageBucket: o.storageBucket || "", messagingSenderId: o.messagingSenderId || "", appId: o.appId } : null;
}
function encodeConfig(cfg) { return btoa(unescape(encodeURIComponent(JSON.stringify(cfg)))).replace(/=+$/, ""); }

async function startFirebase(cfg) {
  if (cfg.demo) {
    FBX = makeDemoFirebase({ uid: "demo-admin", email: "demo@clinic.example", emailVerified: true, displayName: "Dr. Demo" });
    await seedDemo(FBX, pinHash);
    demoBanner("parent.html#demo", "Open the parents' app demo");
  } else FBX = await import("./fb.js");
  fbApp = FBX.initializeApp(cfg);
  auth = FBX.getAuth(fbApp);
  db = FBX.getFirestore(fbApp);
  if (cfg.emulator) { FBX.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true }); FBX.connectFirestoreEmulator(db, "127.0.0.1", 8080); }
}
const D = (...p) => FBX.doc(db, ...p);
const C = (...p) => FBX.collection(db, ...p);

// Child documents never hold photos or consent images (1 MB document limit);
// those live in children/{id}/media/{slot}.
function stripMedia(c) {
  const { photos, ...rest } = c;
  const consent = { ...(c.consent || {}) }; delete consent.signature; delete consent.file;
  return JSON.parse(JSON.stringify({ ...rest, consent }));
}
function attachMedia(c) {
  const m = mediaCache[c.id]; if (!m) return c;
  c.photos = { ...(m.photos || {}) };
  c.consent = { ...(c.consent || {}), signature: m.signature || "", file: m.file || "" };
  return c;
}
async function loadMedia(c) {
  if (mediaCache[c.id]?.loaded) return;
  const snap = await FBX.getDocs(C("children", c.id, "media"));
  const m = { photos: {}, signature: "", file: "", loaded: true };
  snap.forEach(d => { const v = d.data(); if (d.id === "consent") m.signature = v.signature || ""; else if (d.id === "consentfile") m.file = v.file || ""; else if (d.id.startsWith("photo_")) m.photos[v.slot] = v.data; });
  mediaCache[c.id] = m; attachMedia(c);
}
const photoDocId = slot => "photo_" + String(slot).replace(/[^A-Za-z0-9]/g, "");
// Each image is its own document so none comes near Firestore's 1 MB document limit.
function writeMedia(cid, id, data) {
  return queue(() => data == null ? FBX.deleteDoc(D("children", cid, "media", id)) : FBX.setDoc(D("children", cid, "media", id), data));
}
async function deleteChildEverywhere(cid) {
  const refs = [];
  for (const sub of ["media", "messages"]) (await FBX.getDocs(C("children", cid, sub))).forEach(d => refs.push(d.ref));
  (await FBX.getDocs(FBX.query(C("inbox"), FBX.where("childId", "==", cid)))).forEach(d => refs.push(d.ref));
  (await FBX.getDocs(FBX.query(C("bookings"), FBX.where("childId", "==", cid)))).forEach(d => { refs.push(d.ref); refs.push(D("claims", d.id)); });
  refs.push(D("children", cid));
  for (let i = 0; i < refs.length; i += 400) { const b = FBX.writeBatch(db); refs.slice(i, i + 400).forEach(r => b.delete(r)); await b.commit(); }
  delete mediaCache[cid];
}

function setSave(s) {
  const el = $("saveState"); if (!el) return;
  if (DEMO) { el.textContent = "Demo: changes aren't saved"; return; }
  el.textContent = { saving: "Saving…", saved: "☁ Saved to clinic cloud", error: "⚠ Not saved — check internet", offline: "⚠ Offline" }[s] || "";
  el.style.color = s === "error" || s === "offline" ? "var(--warn)" : "";
}
let saveChain = Promise.resolve();
function queue(fn) { setSave("saving"); saveChain = saveChain.then(fn).then(() => setSave("saved")).catch(e => { setSave("error"); toast("Could not save: " + (e?.code || e?.message || e), true); }); return saveChain; }
function save(child, action) { if (action) audit(action, child); const data = stripMedia(child); return queue(() => FBX.setDoc(D("children", child.id), data)); }
function persist() { const s = state; return queue(async () => { await FBX.setDoc(D("clinic", "public"), publicSettings(s.settings)); await FBX.setDoc(D("clinic", "private"), { ...s.priv, audit: s.audit.slice(0, 500) }); }); }
function audit(a, child) { if (!state) return; state.audit.unshift({ t: new Date().toISOString(), a, c: child ? child.name : "", by: auth?.currentUser?.email || "" }); if (state.audit.length > 500) state.audit.length = 500; queue(() => FBX.setDoc(D("clinic", "private"), { ...state.priv, audit: state.audit })); }
const getChild = id => state?.children.find(c => c.id === id) || null;
function publicSettings(s) { const { autoLockMin, jeDefault, ...pub } = s; return pub; }

function subscribeAll() {
  unsubs.forEach(u => u()); unsubs = [];
  unsubs.push(FBX.onSnapshot(C("children"), snap => {
    state.children = snap.docs.map(d => attachMedia(normalizeChild({ ...d.data(), id: d.id })));
    scheduleRender();
  }, e => toast("Could not load records: " + e.code, true)));
  unsubs.push(FBX.onSnapshot(C("sessions"), snap => { state.sessions = snap.docs.map(d => ({ id: d.id, ...d.data() })); scheduleRender(); }));
  unsubs.push(FBX.onSnapshot(C("bookings"), snap => { const before = state.bookings ? state.bookings.length : null; state.bookings = snap.docs.map(d => ({ id: d.id, ...d.data() })); if (before != null && state.bookings.length > before) notifyLocal("New immunisation booking", "Open the dashboard to see it."); scheduleRender(); }));
  unsubs.push(FBX.onSnapshot(FBX.query(C("inbox"), FBX.orderBy("at", "desc"), FBX.limit(200)), snap => {
    const before = state.inbox ? state.inbox.filter(x => !x.done).length : null;
    state.inbox = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const now = state.inbox.filter(x => !x.done).length;
    if (before != null && now > before) notifyLocal("New update from a parent", "Open the dashboard to review it.");
    scheduleRender();
  }));
}
// Re-render on live updates, but never wipe a form the doctor is typing in.
function scheduleRender() {
  const a = document.activeElement;
  const typing = a && ["INPUT", "TEXTAREA", "SELECT"].includes(a.tagName) && a.type !== "checkbox" && a.id !== "search";
  if (typing && a.closest && a.closest("#dialog") && !$("dialog").classList.contains("open")) a.blur();
  else if (typing || $("childModal").classList.contains("open") || $("dialog").classList.contains("open")) { pendingRender = true; $("liveBadge")?.classList.remove("hidden"); return; }
  pendingRender = false; $("liveBadge")?.classList.add("hidden"); renderApp();
}
setInterval(() => { if (pendingRender) scheduleRender(); }, 3000);
function onDialogClosed() { if (pendingRender) scheduleRender(); }
function notifyLocal(title, body) {
  try { if ("Notification" in window && Notification.permission === "granted" && document.hidden) new Notification(title, { body }); } catch (e) {}
}
