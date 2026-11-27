/* =====================================================================
   13. IMMUNISATION DAYS & BOOKINGS
   ===================================================================== */
function sessionFor(date) { return state.sessions.find(s => s.id === date) || null; }
function bookingsOn(date) { return state.bookings.filter(b => b.date === date && b.status !== "cancelled").sort((a, b) => (a.slot + a.n).localeCompare(b.slot + b.n)); }
function renderDays() {
  const today = todayISO();
  if (!ui.month) ui.month = today.slice(0, 7);
  if (!ui.day) ui.day = today;
  const [y, m] = ui.month.split("-").map(Number);
  const first = new Date(y, m - 1, 1), daysIn = new Date(y, m, 0).getDate();
  const cells = [];
  for (let i = 0; i < first.getDay(); i++) cells.push(`<div class="cal-c empty"></div>`);
  for (let d = 1; d <= daysIn; d++) {
    const iso = `${y}-${pad2(m)}-${pad2(d)}`, s = sessionFor(iso), bk = bookingsOn(iso).length;
    const cap = s ? (s.slots || []).length * (s.capacity || 1) : 0;
    cells.push(`<button class="cal-c ${s ? (s.open ? "sess" : "sess closed") : ""} ${iso === ui.day ? "sel" : ""} ${iso === today ? "today" : ""} ${iso < today ? "past" : ""}" onclick="ui.day='${iso}'; renderApp()">
      <span class="dn">${d}</span>${s ? `<span class="small">${s.open ? "" : "closed · "}${bk}/${cap}</span>` : ""}</button>`);
  }
  const s = sessionFor(ui.day), list = bookingsOn(ui.day);
  const upcoming = state.sessions.filter(x => x.id >= today).sort((a, b) => a.id.localeCompare(b.id)).slice(0, 8);
  const mv = k => { const d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; };
  $("main").innerHTML = `
    <div class="spread" style="margin-bottom:12px;"><div><h2>Immunisation days</h2><div class="muted">Parents see open days in their app and book a time slot. Bookings appear here instantly.</div></div>
      <button onclick="editSession()">+ Add immunisation day</button></div>
    <div class="grid2">
      <div class="card">
        <div class="spread"><button class="ghost sm" onclick="ui.month='${mv(-1)}'; renderApp()">‹</button><h3 style="margin:0;">${first.toLocaleString("en-IN", { month: "long", year: "numeric" })}</h3><button class="ghost sm" onclick="ui.month='${mv(1)}'; renderApp()">›</button></div>
        <div class="cal">${WEEKDAYS.map(w => `<div class="cal-h">${w}</div>`).join("")}${cells.join("")}</div>
        <p class="small muted" style="margin-top:8px;"><span class="badge b-gold">gold</span> = open immunisation day (booked / places). Click a day to see or set it up.</p>
      </div>
      <div class="card">
        <div class="spread"><h3 style="margin:0;">${fmtDate(ui.day)} · ${WEEKDAYS[parseISO(ui.day).getDay()]}</h3>
          ${s ? `<div class="row"><button class="ghost sm" onclick="editSession('${ui.day}')">Edit</button><button class="sm ${s.open ? "ghost" : "ok"}" onclick="toggleSession('${ui.day}')">${s.open ? "Close bookings" : "Open bookings"}</button></div>` : ui.day >= today ? `<button class="sm" onclick="editSession('${ui.day}')">Make this an immunisation day</button>` : ""}</div>
        ${s ? `<p class="small muted">${fmtTime(s.start)}–${fmtTime(s.end)} · ${s.slotMin}-minute slots · ${s.capacity} child${s.capacity > 1 ? "ren" : ""} per slot${s.note ? " · " + esc(s.note) : ""}</p>
          ${list.length ? `<div class="tbl-wrap"><table class="t"><thead><tr><th>Time</th><th>Child</th><th>Vaccines due</th><th>Status</th><th></th></tr></thead><tbody>${list.map(b => { const c = getChild(b.childId); return `<tr><td class="num">${fmtTime(b.slot)}</td><td>${c ? `<a href="#" onclick="go('child','${c.id}','vaccines'); return false;">${esc(c.name)}</a>` : esc(b.childName || "—")}<div class="small muted">${esc(b.phone || "")}</div></td>
            <td class="small">${esc((b.vaccines || []).join(", ") || "—")}</td><td class="small ${b.status === "attended" ? "st-given" : ""}">${b.status === "attended" ? "Attended" : b.status === "noshow" ? "Did not come" : "Booked"}<div class="muted">${esc(fmtStamp(b.at))}</div></td>
            <td><div class="row">${b.status === "booked" ? `<button class="sm ok" onclick="markBooking('${b.id}','attended')">Attended</button><button class="sm ghost" onclick="markBooking('${b.id}','noshow')">No-show</button>` : ""}<button class="sm ghost" onclick="cancelBooking('${b.id}')">Cancel</button></div></td></tr>`; }).join("")}</tbody></table></div>` : `<div class="muted">No bookings yet.</div>`}
          ${(s.slots || []).length ? `<h4 style="margin-top:12px;">Slots</h4><div class="row">${s.slots.map(t => { const n = list.filter(b => b.slot === t).length; return `<span class="badge ${n >= s.capacity ? "b-warn" : n ? "b-gold" : "b-line"}">${fmtTime(t)} · ${n}/${s.capacity}</span>`; }).join("")}</div>` : ""}`
        : `<div class="muted">${ui.day < today ? "Past date." : "Not an immunisation day."}</div>`}
      </div>
    </div>
    <div class="card"><h3>Coming up</h3>${upcoming.length ? `<div class="alist">${upcoming.map(x => `<div class="a" onclick="ui.day='${x.id}'; ui.month='${x.id.slice(0, 7)}'; renderApp()"><div><div class="who gold">${fmtDate(x.id)} · ${WEEKDAYS[parseISO(x.id).getDay()]}</div><div class="small muted">${fmtTime(x.start)}–${fmtTime(x.end)}${x.open ? "" : " · closed"}</div></div><div class="small">${bookingsOn(x.id).length}/${(x.slots || []).length * x.capacity} booked</div></div>`).join("")}</div>` : `<div class="muted">No immunisation days set. Add one, and choose "repeat weekly" to fill the calendar.</div>`}</div>`;
}
window.editSession = date => {
  const s = date ? sessionFor(date) : null, d = date || (ui.day >= todayISO() ? ui.day : todayISO());
  const v = s || state.priv.sessionDefaults || { start: "10:00", end: "13:00", slotMin: 15, capacity: 3, note: "" };
  openDialog({
    title: s ? `Edit ${fmtDate(d)}` : "Add immunisation day",
    body: `<div class="grid2"><div class="fg"><label class="f" for="sDate">Date</label><input type="date" id="sDate" value="${esc(d)}" min="${todayISO()}" ${s ? "disabled" : ""} /></div>
      <div class="fg"><label class="f" for="sNote">Note for parents (optional)</label><input id="sNote" value="${esc(v.note || "")}" placeholder="e.g., Bring the vaccination card" /></div>
      <div class="fg"><label class="f" for="sStart">From</label><input type="time" id="sStart" value="${esc(v.start)}" /></div>
      <div class="fg"><label class="f" for="sEnd">To</label><input type="time" id="sEnd" value="${esc(v.end)}" /></div>
      <div class="fg"><label class="f" for="sMin">Slot length</label><select id="sMin">${[10, 15, 20, 30].map(x => `<option value="${x}" ${Number(v.slotMin) === x ? "selected" : ""}>${x} minutes</option>`).join("")}</select></div>
      <div class="fg"><label class="f" for="sCap">Children per slot</label><input type="number" id="sCap" min="1" max="20" value="${esc(v.capacity)}" /></div></div>
      ${s ? "" : `<div class="fg"><label class="f" for="sRep">Repeat</label><select id="sRep"><option value="0">Just this day</option>${[4, 8, 12, 26, 52].map(n => `<option value="${n}">Every week for ${n} weeks</option>`).join("")}</select></div>`}
      ${s && bookingsOn(d).length ? `<p class="small st-due">${bookingsOn(d).length} booking(s) exist. Changing times keeps them; slots that no longer exist stay booked.</p>` : ""}`,
    ok: "Save",
    onOk: async () => {
      const date0 = $("sDate").value, start = $("sStart").value, end = $("sEnd").value, slotMin = Number($("sMin").value), capacity = Math.round(Number($("sCap").value));
      if (!isISO(date0) || (!s && date0 < todayISO())) { dlgErr("Pick today or a later date."); return false; }
      if (!(capacity >= 1 && capacity <= 20)) { dlgErr("Children per slot should be 1–20."); return false; }
      const slots = slotTimes(start, end, slotMin);
      if (!slots.length) { dlgErr("The end time must be at least one slot after the start time."); return false; }
      const base = { start, end, slotMin, capacity, slots, note: $("sNote").value.trim() };
      const reps = s ? 0 : Number($("sRep").value);
      const batch = FBX.writeBatch(db);
      let n = 0;
      for (let w = 0; w <= reps; w++) { const iso = addDays(date0, w * 7); const ex = sessionFor(iso); batch.set(D("sessions", iso), { ...base, date: iso, open: ex ? ex.open : true }); n++; }
      state.priv.sessionDefaults = { start, end, slotMin, capacity, note: base.note };
      await queue(() => batch.commit()); audit(s ? `Edited immunisation day ${date0}` : `Added ${n} immunisation day(s) from ${date0}`); persist();
      ui.day = date0; ui.month = date0.slice(0, 7); toast(n > 1 ? `${n} immunisation days added` : "Saved");
    }
  });
};
window.toggleSession = date => { const s = sessionFor(date); queue(() => FBX.updateDoc(D("sessions", date), { open: !s.open })); audit(`${s.open ? "Closed" : "Opened"} bookings for ${date}`); };
window.markBooking = (id, status) => { queue(() => FBX.updateDoc(D("bookings", id), { status })); const b = state.bookings.find(x => x.id === id); audit(`Booking marked ${status}`, getChild(b?.childId)); };
window.cancelBooking = id => {
  const b = state.bookings.find(x => x.id === id);
  openDialog({ title: "Cancel this booking?", body: `<p>${esc(b.childName || "")} · ${fmtDate(b.date)} ${fmtTime(b.slot)}. The slot becomes free for other parents.</p><label class="check"><input type="checkbox" id="cbTell" checked/> <span>Send the parent a message in their app</span></label>`, ok: "Cancel booking", cancel: "Keep", danger: true,
    onOk: async () => {
      const tell = $("cbTell").checked, bt = FBX.writeBatch(db);
      bt.delete(D("bookings", id)); bt.delete(D("claims", id));
      await queue(() => bt.commit());
      if (tell && getChild(b.childId)) sendDoctorMessage(b.childId, `Your immunisation appointment on ${fmtDate(b.date)} at ${fmtTime(b.slot)} has been cancelled by the clinic. Please book another slot in the app.`);
      audit("Cancelled booking", getChild(b.childId));
    } });
};

/* =====================================================================
   14. UPDATES FROM PARENTS (review before they enter the record)
   ===================================================================== */
const pendingInbox = () => (state.inbox || []).filter(x => !x.done);
function renderInbox() {
  const items = pendingInbox(), doneItems = (state.inbox || []).filter(x => x.done).slice(0, 20);
  const card = x => {
    const c = getChild(x.childId); const who = c ? esc(c.name) : "Unknown child";
    let body = "";
    if (x.type === "growth") { const g = x.data || {}; body = `<p>Measured at home on ${fmtDate(g.date)}: ${g.wt != null ? g.wt + " kg" : ""}${g.ht != null ? " · " + g.ht + " cm" : ""}${g.hc != null ? " · HC " + g.hc + " cm" : ""}</p>${c && sexN(c) ? (() => { const a = assess(c, g); return `<p class="small muted">${esc(a.ref)}: weight ${fmtC(a.wz)}th, height ${fmtC(a.hz)}th centile${a.flags.length ? ` · <span class="st-overdue">${a.flags.map(esc).join("; ")}</span>` : ""}</p>`; })() : ""}`; }
    else if (x.type === "milestones") { const ans = x.data?.answers || {}; const yes = Object.keys(ans).filter(k => ans[k] === 1 && MS_BY[k]), no = Object.keys(ans).filter(k => ans[k] === 0 && MS_BY[k]);
      body = `${yes.length ? `<p class="small"><b class="st-given">Can do:</b> ${yes.map(k => esc(MS_BY[k].t)).join(" · ")}</p>` : ""}${no.length ? `<p class="small"><b class="st-due">Not yet:</b> ${no.map(k => esc(MS_BY[k].t)).join(" · ")}</p>` : ""}${x.data?.regression ? `<p class="st-overdue small"><b>Parent reports loss of a skill (regression).</b></p>` : ""}${x.data?.note ? `<p class="small">Note: ${esc(x.data.note)}</p>` : ""}`; }
    else if (x.type === "photo") body = `<p class="small">${ordinal(x.data?.age)} birthday photo</p>${safeImg(x.data?.image) ? `<img src="${safeImg(x.data.image)}" alt="Birthday photo" style="max-height:220px; border-radius:10px;" />` : ""}`;
    else body = `<p style="white-space:pre-wrap;">${esc(x.data?.text || "")}</p>`;
    const label = { growth: "Measurement", milestones: "Milestones", message: "Message", photo: "Birthday photo" }[x.type] || x.type;
    return `<div class="card flat"><div class="spread"><div><b class="gold">${who}</b> <span class="badge b-line">${label}</span><div class="small muted">${esc(x.phone || "")} · ${esc(fmtStamp(x.at))}</div></div>
      <div class="row">${!x.done ? (x.type === "message" ? `<button class="sm" onclick="go('child','${x.childId}','messages')">Reply</button>` : `<button class="sm ok" onclick="acceptInbox('${x.id}')">Add to record</button>`) + (x.type === "photo" ? `<button class="sm ghost" onclick="retakePhoto('${x.id}')">Ask for another</button>` : "") + `<button class="sm ghost" onclick="dismissInbox('${x.id}')">${x.type === "message" ? "Mark read" : "Dismiss"}</button>` : `<span class="small muted">${x.accepted ? "Added to record" : "Dismissed"}</span>`}</div></div>${body}</div>`;
  };
  $("main").innerHTML = `
    <h2>From parents</h2><p class="muted">Measurements and milestones that parents enter in their app wait here. They enter the child's record only when you click "Add to record".</p>
    ${items.length ? items.map(card).join("") : `<div class="card"><div class="muted">Nothing waiting. New updates appear here as soon as a parent sends them.</div></div>`}
    ${doneItems.length ? `<h3 style="margin-top:18px;">Recently handled</h3>${doneItems.map(card).join("")}` : ""}`;
}
window.acceptInbox = id => {
  const x = state.inbox.find(i => i.id === id), c = getChild(x.childId);
  if (!c) return toast("That child's record no longer exists.", true);
  if (x.type === "growth") {
    const g = x.data || {}, num = v => v == null || v === "" || !isFinite(Number(v)) ? null : Number(v);
    const rec = { date: g.date, wt: num(g.wt), ht: num(g.ht), hc: num(g.hc), by: "parent" };
    if (!isISO(rec.date) || rec.date < c.dob || rec.date > todayISO()) return toast("The date on this measurement is not valid.", true);
    c.growth.push(rec); save(c, "Added parent's measurement");
  } else if (x.type === "milestones") {
    const date = isISO(x.data?.date) ? x.data.date : todayISO(), ans = x.data?.answers || {};
    Object.entries(ans).forEach(([mid, v]) => { if (!MS_BY[mid]) return; if (v === 1 && !c.ms[mid]?.date) { c.ms[mid] = { date, by: "parent" }; delete c.msNo[mid]; } if (v === 0 && !c.ms[mid]) c.msNo[mid] = date; });
    c.devChecks.push(makeSnapshot(c, date, { by: "parent", regression: !!x.data?.regression, notes: x.data?.note || "" }));
    save(c, "Added parent's milestone update");
  } else if (x.type === "photo") {
    const img = safeImg(x.data?.image), slot = `${x.data?.age} y`;
    if (!img || !PHOTO_SLOTS.includes(slot)) return toast("This photo can't be used.", true);
    c.photos[slot] = img; (mediaCache[c.id] ||= { photos: {}, loaded: true }).photos[slot] = img;
    writeMedia(c.id, photoDocId(slot), { slot, data: img }); audit(`Added ${slot} birthday photo from parent`, c);
  }
  queue(() => FBX.updateDoc(D("inbox", id), { done: true, accepted: true, doneAt: nowISO() }));
  toast("Added to the record");
};
window.retakePhoto = id => { const x = state.inbox.find(i => i.id === id); queue(() => FBX.deleteDoc(D("inbox", id))); if (getChild(x.childId)) sendDoctorMessage(x.childId, "Please send another birthday photo: a clear close-up of the face, in good light, looking at the camera."); toast("Parent asked for another photo"); };
window.dismissInbox = id => { queue(() => FBX.updateDoc(D("inbox", id), { done: true, accepted: false, doneAt: nowISO() })); };

/* =====================================================================
   15. TWO-WAY MESSAGES (in the parent's app)
   ===================================================================== */
let chat = { cid: null, list: [], unsub: null };
function watchChat(cid) {
  if (chat.cid === cid) return;
  chat.unsub?.(); chat = { cid, list: [], unsub: null, loaded: false };
  chat.unsub = FBX.onSnapshot(FBX.query(C("children", cid, "messages"), FBX.orderBy("at", "asc"), FBX.limitToLast ? FBX.limitToLast(300) : FBX.limit(300)), snap => {
    chat.list = snap.docs.map(d => ({ id: d.id, ...d.data() })); chat.loaded = true;
    if (ui.view === "child" && ui.childId === cid && ui.tab === "messages") scheduleRender();
  }, e => toast("Could not load messages: " + e.code, true));
}
function stopChat() { chat.unsub?.(); chat = { cid: null, list: [], unsub: null }; }
function sendDoctorMessage(cid, text) {
  const s = state.settings;
  return queue(() => FBX.addDoc(C("children", cid, "messages"), { from: "doctor", text, at: nowISO(), by: s.doctorName || "Doctor", readByParent: false }));
}
function tabMessages(c) {
  watchChat(c.id);
  // Opening the conversation marks the parent's messages as read.
  pendingInbox().filter(x => x.childId === c.id && x.type === "message").forEach(x => queue(() => FBX.updateDoc(D("inbox", x.id), { done: true, doneAt: nowISO() })));
  const linked = (c.parentPhones || []).length;
  $("tabPanel").innerHTML = `
    ${!linked ? `<div class="banner">No parent mobile number is linked to the parent app for this child. Add one with <b>Edit → Mobile numbers for the parent app</b>.</div>` : ""}
    <div class="card">
      <div class="spread"><h3>Messages with ${esc(c.parentName || "parent")}</h3><span class="small muted">${linked ? "Parent app: " + c.parentPhones.map(esc).join(", ") : ""}</span></div>
      <div class="chat" id="chatBox">${!chat.loaded ? `<div class="muted">Loading…</div>` : chat.list.length ? chat.list.map(m => `<div class="bubble ${m.from === "doctor" ? "me" : "them"}"><div style="white-space:pre-wrap;">${esc(m.text)}</div><div class="small muted">${esc(fmtStamp(m.at))}${m.from === "doctor" ? (m.readByParent ? " · seen" : " · sent") : ""}</div></div>`).join("") : `<div class="muted">No messages yet. A message you send appears in the parent's app straight away.</div>`}</div>
      <div class="fg" style="margin-top:10px;"><textarea id="chatText" placeholder="Write a notice or reply to the parent…" style="min-height:70px;"></textarea></div>
      <div class="row-end" style="justify-content:space-between;"><label class="check small"><input type="checkbox" id="chatWa" ${c.phone ? "" : "disabled"}/> <span>Also nudge on WhatsApp ("You have a new message from the clinic")</span></label><button onclick="sendChat('${c.id}')" ${linked ? "" : "disabled"}>Send</button></div>
      <p class="small muted">Messages are stored in the clinic's Firebase and shown only to the parent's linked mobile number. The parent sees them the moment they open the app; the WhatsApp nudge tells them to open it.</p>
    </div>`;
  const box = $("chatBox"); box.scrollTop = box.scrollHeight;
}
window.sendChat = async cid => {
  const c = getChild(cid), t = $("chatText").value.trim(); if (!t) return;
  if (t.length > 2000) return toast("Please keep a message under 2000 characters.", true);
  const nudge = $("chatWa").checked;
  $("chatText").value = ""; $("chatText").blur();
  await sendDoctorMessage(cid, t); audit("Sent message to parent", c);
  if (nudge) { const s = state.settings, wa = waNumber(c.phone); const msg = `Hello ${c.parentName || ""}, you have a new message from ${s.doctorName || "the doctor"}${s.clinicName ? " (" + s.clinicName + ")" : ""} about ${c.name.split(" ")[0]}. Please open the clinic app: ${PARENT_URL(loadConfig())}`; window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`, "_blank", "noopener"); }
};
window.noticeAll = () => openDialog({
  title: "Notice to all parents",
  body: `<p class="small muted">Shown at the top of every parent's app until you remove it, e.g. "Clinic closed on 26 January" or "Polio drive this Sunday". Don't include anything about a specific child.</p><textarea id="ntText" maxlength="500">${esc(state.settings.notice?.text || "")}</textarea>`,
  ok: "Publish", onOk: () => { const t = $("ntText").value.trim(); state.settings.notice = t ? { text: t, at: nowISO() } : null; audit(t ? "Published notice to parents" : "Removed notice"); persist(); toast(t ? "Notice published" : "Notice removed"); renderApp(); }
});

/* =====================================================================
   16. SETTINGS (cloud)
   ===================================================================== */
function renderSettings() {
  const s = state.settings, cfg = loadConfig(), link = PARENT_URL(cfg);
  $("main").innerHTML = `
    <h2>Settings</h2>
    <div class="card"><h3>Clinic &amp; doctor details</h3>
      <p class="muted small">These appear on the dashboard, printed reports, immunisation cards and in the parents' app.</p>
      <div class="grid2">
        <div class="fg"><label class="f" for="stClinic">Clinic / hospital name</label><input id="stClinic" value="${esc(s.clinicName)}" /></div>
        <div class="fg"><label class="f" for="stDoc">Doctor's name</label><input id="stDoc" value="${esc(s.doctorName)}" placeholder="Dr. …" /></div>
        <div class="fg"><label class="f" for="stDeg">Degrees / qualifications</label><input id="stDeg" value="${esc(s.degrees)}" placeholder="MBBS, MD (Paediatrics), DCH" /></div>
        <div class="fg"><label class="f" for="stReg">Medical council registration no.</label><input id="stReg" value="${esc(s.regNo)}" /></div>
        <div class="fg"><label class="f" for="stPhone">Clinic phone</label><input id="stPhone" type="tel" value="${esc(s.clinicPhone)}" /></div>
        <div class="fg"><label class="f" for="stEmail">Clinic email</label><input id="stEmail" type="email" value="${esc(s.clinicEmail)}" /></div>
      </div>
      <div class="fg"><label class="f" for="stAddr">Address</label><textarea id="stAddr" style="min-height:64px;">${esc(s.address)}</textarea></div>
      <div class="fg"><label class="f">Logo</label><div class="row">${logoImg(56) || `<span class="muted small">No logo</span>`}
        <label class="btn ghost sm" style="cursor:pointer;">${s.logo ? "Replace logo" : "Upload logo"}<input type="file" accept="image/*" class="hidden" onchange="uploadLogo(this)" /></label>${s.logo ? `<button class="ghost sm" onclick="removeLogo()">Remove</button>` : ""}</div></div>
      <div class="grid2"><div class="fg"><label class="f" for="stLock">Screen lock after (minutes idle)</label><select id="stLock">${[1, 2, 5, 10, 15].map(m => `<option ${Number(state.priv.autoLockMin) === m ? "selected" : ""}>${m}</option>`).join("")}</select></div></div>
      <label class="check fg"><input type="checkbox" id="stJe" ${state.priv.jeDefault ? "checked" : ""}/> <span>Clinic is in a JE-endemic district (default for new children)</span></label>
      <div class="row-end"><button onclick="saveSettings()">Save details</button></div>
      <h4 style="margin-top:14px;">Letterhead preview</h4>
      <div style="background:#fff; color:#111; border-radius:12px; padding:14px;">${letterhead(true)}</div></div>
    <div class="card"><h3>Parents' app</h3>
      <p class="muted small">Share this link with parents (WhatsApp, SMS or a QR poster in the waiting room). On the phone it opens the clinic app; parents sign in with their mobile number and an OTP and see only the children linked to that number. On Android or iPhone they can choose "Add to Home screen" to install it.</p>
      <textarea id="plink" readonly style="min-height:70px; font-family:monospace; font-size:12px;">${esc(link)}</textarea>
      <div class="row" style="margin-top:8px;"><button class="sm" onclick="copyText(document.getElementById('plink').value, 'Link copied')">Copy link</button><a class="btn sm ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${s.clinicName || "Our clinic"} now has an app for your child's vaccines, growth and appointments: ${link}`)}">Share on WhatsApp</a><a class="btn sm ghost" target="_blank" rel="noopener" href="${esc(link)}">Open parent app</a></div>
      <p class="small muted" style="margin-top:8px;">For a child to appear in a parent's app, add the parent's mobile under <b>Edit child → Mobile numbers for the parent app</b>.</p></div>
    <div class="card"><h3>Notifications on this computer</h3><p class="muted small">Get a desktop alert when a parent books, sends a message or an update while the dashboard is open in the background.</p>
      <button class="ghost sm" onclick="askNotify()">${"Notification" in window && Notification.permission === "granted" ? "Alerts are on ✓" : "Turn on desktop alerts"}</button></div>
    <div class="card"><h3>Security</h3>
      <p class="muted small">Signed in as <b>${esc(auth.currentUser?.email || "")}</b>, the only administrator allowed by your security rules. Records are stored in your Firebase project <b>${esc(cfg.projectId)}</b>.</p>
      <div class="row"><button class="ghost sm" onclick="changePin()">Change screen-lock PIN</button><button class="ghost sm" onclick="showRules()">Show security rules</button><button class="ghost sm" onclick="signOutNow()">Sign out</button></div></div>
    <div class="card"><h3>Your data (DPDP Act)</h3>
      <p class="muted small">Download every record as a file, for your own archive, to hand to a parent who asks for their data, or to move to another system. Firebase also keeps its own backups if you turn on "Point-in-time recovery" in the Firestore console.</p>
      <div class="row"><button class="ghost sm" onclick="exportAll()">Download all records (JSON)</button></div></div>
    <div class="card"><h3>Access log</h3><p class="small muted">Who-did-what record (last 500 actions).</p>
      <div class="tbl-wrap" style="max-height:320px; overflow-y:auto;"><table class="t"><thead><tr><th>Time</th><th>Action</th><th>Child</th></tr></thead><tbody>${state.audit.slice(0, 200).map(x => `<tr><td class="num">${esc(new Date(x.t).toLocaleString("en-IN"))}</td><td>${esc(x.a)}</td><td>${esc(x.c)}</td></tr>`).join("")}</tbody></table></div></div>
    <div class="card flat"><h3>About the data</h3><p class="small muted">Vaccines: IAP ACVIP 2023 and the MoHFW National Immunization Schedule. Growth: WHO Child Growth Standards (0–5 y) and IAP 2015 growth charts (5–18 y, Khadilkar et al., Indian Pediatr 2015;52:47-55). Development: Ghai, Nelson, Sheridan, Illingworth, CDC LTSAE 2022. This tool supports, and does not replace, clinical judgement.</p></div>`;
}
window.saveSettings = () => {
  Object.assign(state.settings, { clinicName: $("stClinic").value.trim(), clinicPhone: $("stPhone").value.trim(), clinicEmail: $("stEmail").value.trim(), doctorName: $("stDoc").value.trim(), degrees: $("stDeg").value.trim(), regNo: $("stReg").value.trim(), address: $("stAddr").value.trim() });
  state.priv.autoLockMin = Number($("stLock").value); state.priv.jeDefault = $("stJe").checked;
  state.settings.autoLockMin = state.priv.autoLockMin; state.settings.jeDefault = state.priv.jeDefault;
  audit("Changed settings"); persist(); renderApp(); toast("Settings saved");
};
window.uploadLogo = async input => {
  const f = input.files?.[0]; if (!f) return;
  try {
    const url = URL.createObjectURL(f), img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const sc = Math.min(1, 300 / Math.max(img.width, img.height)), cv = document.createElement("canvas");
    cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
    state.settings.logo = cv.toDataURL("image/png"); audit("Updated logo"); persist(); renderApp(); toast("Logo saved");
  } catch (e) { toast("Could not read that image. Try a PNG or JPG.", true); }
};
window.removeLogo = () => { state.settings.logo = ""; audit("Removed logo"); persist(); renderApp(); };
window.copyText = (t, msg) => (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => toast(msg || "Copied"), () => toast("Select the text and press Ctrl+C", true));
window.askNotify = async () => { if (!("Notification" in window)) return toast("This browser doesn't support desktop alerts.", true); const p = await Notification.requestPermission(); toast(p === "granted" ? "Desktop alerts are on" : "Alerts were not allowed in the browser", p !== "granted"); renderApp(); };
window.changePin = () => openDialog({ title: "Change screen-lock PIN", body: `<label class="f" for="cpOld">Current PIN</label><input type="password" id="cpOld" inputmode="numeric" maxlength="8" />`, ok: "Next",
  onOk: async () => { if (!(await verifyPin($("cpOld").value))) { dlgErr("Incorrect PIN."); return false; } stopChat(); renderSetPin(false); } });
window.showRules = () => openDialog({ title: "Security rules", body: `<p class="small muted">Paste into Firebase console → Firestore Database → Rules, if you ever need to publish them again.</p><textarea readonly style="min-height:240px; font-family:monospace; font-size:12px;">${esc(rulesText(auth.currentUser.email))}</textarea>`, ok: "Copy", onOk: () => { copyText(rulesText(auth.currentUser.email), "Rules copied"); } });
async function saveFile(name, text, mime) {
  try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); return true; } catch (e) { return false; }
}
window.exportAll = async () => {
  toast("Preparing…");
  for (const c of state.children) await loadMedia(c);
  const data = { format: "pediatric-progress-card-export", v: 3, exportedAt: nowISO(), settings: state.settings, children: state.children, sessions: state.sessions, bookings: state.bookings };
  audit("Downloaded all records");
  await saveFile(`progress-card-records-${todayISO()}.json`, JSON.stringify(data, null, 1), "application/json");
};
window.signOutNow = () => { audit("Signed out"); saveChain.then(() => FBX.signOut(auth)); };
