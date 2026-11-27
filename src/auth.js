/* =====================================================================
   7. CONNECT CLINIC, SIGN IN, PIN LOCK
   ===================================================================== */
let ui = { view: "home", childId: null, tab: "summary", filter: "all", search: "", chart: "wt", ref: "", parentChildId: null };
let failCount = 0;
const APP_URL = () => location.href.split(/[?#]/)[0].replace(/index\.html$/, "");
const PARENT_URL = cfg => cfg?.demo ? `${APP_URL()}parent.html#demo` : `${APP_URL()}parent.html#c=${encodeConfig(cfg)}`;

async function boot() {
  const cfg = loadConfig();
  if (!cfg) return renderConnect();
  try { await startFirebase(cfg); } catch (e) { return renderConnect("Could not start Firebase with the saved settings: " + (e?.message || e)); }
  FBX.getRedirectResult(auth).catch(e => renderSignIn("Sign-in failed: " + (e.code || e.message)));
  // Local testing against the Firebase emulator only (cfg.emulator is never set by the Connect screen).
  if (cfg.emulator) window.__testSignIn = (email, pw) => FBX.signInWithEmailAndPassword(auth, email, pw);
  FBX.onAuthStateChanged(auth, user => { if (!user) { teardown(); renderSignIn(); } else onSignedIn(user); });
}

function stepsHTML() {
  const host = location.hostname || "the app's web address";
  return `<ol class="small" style="padding-left:18px; line-height:1.6;">
    <li>Open <a href="https://console.firebase.google.com" target="_blank" rel="noopener">console.firebase.google.com</a>, sign in with the clinic's Google account and click <b>Create a project</b>.</li>
    <li><b>Build → Firestore Database → Create database</b>: location <b>asia-south1 (Mumbai)</b>, <b>production mode</b>.</li>
    <li><b>Build → Authentication → Get started</b>: turn on <b>Google</b> and <b>Phone</b>. Then <b>Settings → Authorized domains → Add domain</b>: <code>${esc(host)}</code></li>
    <li><b>Upgrade → Blaze plan</b> and enter the clinic's card there (needed for parents' OTP SMS). Set a budget alert, e.g. ₹500/month.</li>
    <li><b>Project settings ⚙ → Your apps → Web (&lt;/&gt;)</b>: register the app and copy the <code>firebaseConfig</code> block. Paste it below.</li>
  </ol>`;
}
function renderConnect(err) {
  showAuth();
  $("authBox").innerHTML = `
    <div class="lockmark" aria-hidden="true">${lockSVG()}</div>
    <h2>Connect your clinic</h2>
    <div class="note" style="margin-bottom:12px;"><b>Just looking?</b> Explore the full app with sample children first; no setup needed. <button class="sm" style="margin-left:6px;" onclick="location.hash='demo'; location.reload();">Try the demo</button></div>
    <p class="muted">Your clinic's records are stored in your own Firebase account (Google), in the Mumbai data centre. You stay the owner of the data and pay Google directly. One-time setup, about 15 minutes.</p>
    ${stepsHTML()}
    <div class="fg"><label class="f" for="cfgText">Paste your firebaseConfig here</label><textarea id="cfgText" style="min-height:150px; font-family:monospace; font-size:13px;" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;…&quot;,&#10;  authDomain: &quot;…&quot;,&#10;  projectId: &quot;…&quot;,&#10;  …&#10;};"></textarea></div>
    <div class="err" id="cfgErr">${esc(err || "")}</div>
    <div class="row-end"><button id="cfgGo">Connect</button></div>
    <p class="small muted" style="margin-top:10px;">These settings identify your Firebase project; they are not a password. Access is controlled by the security rules you'll publish in the next step.</p>`;
  $("cfgGo").onclick = async () => {
    const cfg = parseConfigText($("cfgText").value);
    if (!cfg) { $("cfgErr").textContent = "That doesn't look like a firebaseConfig block. Copy the whole block including apiKey, projectId and appId."; return; }
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
    location.reload();
  };
}
function showAuth() { $("appView").classList.add("hidden"); $("parentView").classList.add("hidden"); $("authView").classList.remove("hidden"); }

function renderSignIn(msg) {
  showAuth();
  const cfg = loadConfig();
  $("authBox").innerHTML = `
    <div class="lockmark" aria-hidden="true">${lockSVG()}</div>
    <h2>Clinic sign-in</h2>
    <p class="muted">Sign in with the clinic administrator's Google account.</p>
    <div class="err" id="siErr">${esc(msg || "")}</div>
    <div class="row-end" style="justify-content:space-between;"><button class="ghost sm" id="siReset">Use a different Firebase project</button><button id="siGo">Sign in with Google</button></div>
    <p class="small muted" style="margin-top:10px;">Project: ${esc(cfg?.projectId || "")}</p>`;
  $("siGo").onclick = async () => {
    try { await FBX.signInWithPopup(auth, new FBX.GoogleAuthProvider()); }
    catch (e) {
      if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") return FBX.signInWithRedirect(auth, new FBX.GoogleAuthProvider());
      if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return; $("siErr").textContent = e.code === "auth/unauthorized-domain" ? `Add ${location.hostname} under Authentication → Settings → Authorized domains, then try again.` : e.code === "auth/operation-not-allowed" ? "Turn on the Google sign-in provider in Authentication → Sign-in method." : "Sign-in failed: " + (e.code || e.message); }
  };
  $("siReset").onclick = () => openDialog({ title: "Disconnect this Firebase project?", body: `<p>This only removes the connection from this browser. No records are deleted.</p>`, ok: "Disconnect", danger: true, onOk: () => { localStorage.removeItem(CFG_KEY); location.reload(); } });
}

function rulesText(email) { return RULES_TEMPLATE.replace("__ADMIN_EMAIL__", String(email).replace(/'/g, "")); }
function renderRules(user, detail) {
  showAuth();
  const txt = rulesText(user.email);
  $("authBox").innerHTML = `
    <h2>Publish the security rules</h2>
    <p class="muted">Signed in as <b>${esc(user.email)}</b>. These rules make this account the only administrator and let each parent see only their own child.</p>
    <ol class="small" style="padding-left:18px; line-height:1.6;"><li>Firebase console → <b>Firestore Database → Rules</b>.</li><li>Delete everything there, paste the rules below, click <b>Publish</b>.</li><li>Come back and click <b>I've published them</b>.</li></ol>
    <textarea id="rulesTxt" readonly style="min-height:200px; font-family:monospace; font-size:12px;">${esc(txt)}</textarea>
    <div class="row" style="margin-top:8px;"><button class="ghost sm" id="rulesCopy">Copy rules</button></div>
    <div class="err">${esc(detail || "")}</div>
    <div class="row-end" style="justify-content:space-between;"><button class="ghost sm" id="rulesOut">Sign out</button><button id="rulesDone">I've published them</button></div>`;
  $("rulesCopy").onclick = () => { $("rulesTxt").select(); (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast("Rules copied"), () => { document.execCommand?.("copy"); toast("Rules selected — press Ctrl+C"); }); };
  $("rulesDone").onclick = () => onSignedIn(user);
  $("rulesOut").onclick = () => FBX.signOut(auth);
}

async function onSignedIn(user) {
  showAuth();
  $("authBox").innerHTML = `<p class="muted">Opening clinic records…</p>`;
  let priv, pub;
  try {
    [priv, pub] = await Promise.all([FBX.getDoc(D("clinic", "private")), FBX.getDoc(D("clinic", "public"))]);
  } catch (e) {
    if (e.code === "permission-denied") return renderRules(user, "Access was refused. Either the rules aren't published yet, or this Google account isn't the one named in them.");
    if (e.code === "failed-precondition" || /database/i.test(e.message || "")) return renderSignIn("Firestore isn't set up yet: create the database (Mumbai, production mode) in the Firebase console.");
    return renderSignIn("Could not reach Firebase: " + (e.code || e.message));
  }
  state = { settings: { ...DEFAULT_SETTINGS, ...(pub.exists() ? pub.data() : {}) }, priv: { autoLockMin: 5, jeDefault: false, pinHash: "", pinSalt: "", ...(priv.exists() ? priv.data() : {}) }, children: [], audit: [], sessions: [], bookings: [], inbox: [] };
  state.audit = state.priv.audit || []; delete state.priv.audit;
  state.settings.autoLockMin = state.priv.autoLockMin; state.settings.jeDefault = state.priv.jeDefault;
  if (!priv.exists()) {
    state.settings.clinicName ||= ""; state.settings.doctorName ||= user.displayName || "";
    await FBX.setDoc(D("clinic", "private"), { autoLockMin: 5, jeDefault: false, createdAt: new Date().toISOString(), audit: [] });
    await FBX.setDoc(D("clinic", "public"), publicSettings(state.settings));
  }
  if (!state.priv.pinHash) return renderSetPin(true);
  audit("Signed in");
  openApp();
}

async function pinHash(pin, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 150000, hash: "SHA-256" }, k, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
function renderSetPin(first) {
  showAuth();
  $("authBox").innerHTML = `
    <h2>${first ? "Set a screen-lock PIN" : "Change screen-lock PIN"}</h2>
    <p class="muted">The dashboard locks itself after a few idle minutes, and when you hand the screen to a parent. This PIN unlocks it, so staff and parents can't browse other records.</p>
    <div class="grid2"><div class="fg"><label class="f" for="pin1">New PIN (4–8 digits)</label><input id="pin1" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password" /></div>
    <div class="fg"><label class="f" for="pin2">Repeat PIN</label><input id="pin2" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password" /></div></div>
    <div class="err" id="pinErr"></div><div class="row-end"><button id="pinGo">Save PIN</button></div>`;
  $("pinGo").onclick = async () => {
    const p1 = $("pin1").value, p2 = $("pin2").value;
    if (!/^\d{4,8}$/.test(p1)) return $("pinErr").textContent = "Use 4 to 8 digits.";
    if (p1 === "1234" || p1 === "0000" || /^(\d)\1+$/.test(p1)) return $("pinErr").textContent = "Choose a less obvious PIN.";
    if (p1 !== p2) return $("pinErr").textContent = "The PINs don't match.";
    const salt = crypto.getRandomValues(new Uint32Array(4)).join("-");
    state.priv.pinSalt = salt; state.priv.pinHash = await pinHash(p1, salt);
    audit("Set screen-lock PIN"); await persist();
    openApp();
  };
  $("pin1").focus();
}
async function verifyPin(pin) { return !!state && (await pinHash(pin, state.priv.pinSalt)) === state.priv.pinHash; }

function openApp() {
  $("authView").classList.add("hidden"); $("parentView").classList.add("hidden"); $("appView").classList.remove("hidden");
  lastActive = Date.now(); locked = false;
  subscribeAll();
  setSave("saved");
  renderApp();
}
function teardown() { unsubs.forEach(u => u()); unsubs = []; if (typeof stopChat === "function") stopChat(); state = null; mediaCache = {}; ["main", "plist", "parentView", "childBox", "printArea"].forEach(id => { if ($(id)) $(id).innerHTML = ""; }); }

let locked = false;
function lockApp(reason) {
  if (!state || locked) return;
  locked = true;
  audit(reason === "idle" ? "Auto-locked" : "Locked");
  ["main", "plist", "parentView", "childBox", "printArea"].forEach(id => { $(id).innerHTML = ""; });
  $("childModal").classList.remove("open"); closeDialog();
  showAuth();
  $("authBox").innerHTML = `
    <div class="lockmark" aria-hidden="true">${lockSVG()}</div>
    <h2>Dashboard locked</h2>
    <p class="muted">${reason === "idle" ? "Locked after inactivity. " : ""}Enter the screen-lock PIN.${DEMO ? " (Demo PIN: 1234)" : ""}</p>
    <div class="fg"><input id="lkPin" type="password" inputmode="numeric" maxlength="8" autocomplete="off" /></div>
    <div class="err" id="lkErr"></div>
    <div class="row-end" style="justify-content:space-between;"><button class="ghost sm" id="lkOut">Sign out</button><button id="lkGo">Unlock</button></div>`;
  const go = async () => {
    if (await verifyPin($("lkPin").value)) { failCount = 0; locked = false; audit("Unlocked"); $("authView").classList.add("hidden"); $("appView").classList.remove("hidden"); lastActive = Date.now(); renderApp(); }
    else { failCount++; $("lkPin").value = ""; $("lkErr").textContent = "Incorrect PIN."; if (failCount >= 5) { audit("Signed out after 5 wrong PINs"); FBX.signOut(auth); } }
  };
  $("lkGo").onclick = go; $("lkPin").onkeydown = e => { if (e.key === "Enter") go(); };
  $("lkOut").onclick = () => FBX.signOut(auth);
  $("lkPin").focus();
}
let lastActive = Date.now();
["pointerdown", "keydown", "touchstart", "wheel", "mousemove"].forEach(ev => document.addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
setInterval(() => { if (state && !locked && Date.now() - lastActive > (Number(state.priv.autoLockMin) || 5) * 60000) lockApp("idle"); }, 10000);

const lockSVG = () => `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1A2012" stroke-width="2.2" stroke-linecap="round"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>`;
