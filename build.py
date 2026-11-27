#!/usr/bin/env python3
"""Builds public/index.html (clinic dashboard) and public/parent.html (parents' app).
Usage: python3 build.py   (reads src/, writes the site files to the repository root)"""
import json, sys, os, re
ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
app = open(os.path.join(ROOT, "src", "base.html")).read()
growth = open(os.path.join(ROOT, "src", "growthdata.json")).read().strip()
OUT = sys.argv[1] if len(sys.argv) > 1 else ROOT
rd = lambda n: open(os.path.join(SRC, n)).read()

def must(s, old, new, count=1):
    n = s.count(old)
    if n != count:
        raise SystemExit(f"patch target found {n}x (want {count}): {old[:90]!r}")
    return s.replace(old, new)

shared = rd("shared.js").replace("/*GROWTH_DATA*/null", growth)
rules = rd("firestore.rules.tmpl")

# ---------- doctor dashboard ----------
lines = app.split("\n")
head_html = "\n".join(lines[:lines.index("<script>")])
start = next(i for i, l in enumerate(lines) if "8. APP SHELL" in l) - 1
end = next(i for i, l in enumerate(lines) if l.startswith("   12. SETTINGS, BACKUP")) - 1
body = "\n".join(lines[start:end])

# remove pieces now living in shared.js
body = re.sub(r"\nfunction growthSVG\(c, ind, ref\) \{.*?\n\}\n", "\n", body, count=1, flags=re.S)
body = must(body, body[body.index("function scoreBand(v)"):body.index("\n", body.index("function scoreBand(v)")) + 1], "")
body = must(body, 'const PHOTO_SLOTS = ["Birth", "6 m", "1 y", "2 y", "5 y", "10 y", "15 y", "18 y"];\n', "")

# views
body = must(body, 'if (ui.view === "child" && getChild(ui.childId)) renderChild(); else if (ui.view === "settings") renderSettings(); else { ui.view = "home"; renderHome(); }',
  '''const nIn = pendingInbox().length; $("inboxCount").textContent = nIn ? nIn : ""; $("inboxCount").classList.toggle("hidden", !nIn);
  document.querySelectorAll("[data-nav]").forEach(b => b.classList.toggle("navon", b.dataset.nav === ui.view));
  if (ui.view !== "child" || ui.tab !== "messages") { if (chat.cid && ui.childId !== chat.cid) stopChat(); }
  if (ui.view === "child" && getChild(ui.childId)) renderChild(); else if (ui.view === "settings") renderSettings(); else if (ui.view === "days") renderDays(); else if (ui.view === "inbox") renderInbox(); else { ui.view = "home"; renderHome(); }''')

# home: drop local-backup notices, add bookings / parents / notice
body = must(body, '  const backupAge = state.lastBackup ? daysBetween(state.lastBackup.slice(0, 10), today) : null;\n', '''  const todays = bookingsOn(today), todaySess = sessionFor(today), nIn = pendingInbox().length;
  const nextSess = state.sessions.filter(x => x.id > today && x.open).sort((a, b) => a.id.localeCompare(b.id))[0];\n''')
i = body.index("    ${memoryOnly ?"); j = body.index("\n", body.index("${!memoryOnly &&")) + 1
body = body[:i] + '''    ${state.settings.notice?.text ? `<div class="note"><b>Notice shown to all parents:</b> ${esc(state.settings.notice.text)} <a href="#" onclick="noticeAll(); return false;">Edit</a></div>` : ""}
    ${nIn ? `<div class="note"><b>${nIn} update${nIn > 1 ? "s" : ""} from parents</b> waiting for review. <a href="#" onclick="go('inbox'); return false;">Open</a></div>` : ""}
''' + body[j:]
body = must(body, '<div class="stat"><div class="n">${follow.length}</div><div class="l">follow-ups this week</div></div>',
  '<div class="stat"><div class="n">${todays.length}</div><div class="l">immunisation bookings today</div></div>')
body = must(body, '''    <div class="grid2">
      <div class="card"><h3>Due in the next 7 days</h3>''', '''    <div class="grid2">
      <div class="card"><div class="spread"><h3>Today's immunisation bookings</h3><button class="ghost sm" onclick="ui.day='${today}'; go('days')">Calendar</button></div><div class="alist">${todays.length ? todays.map(b => { const c = getChild(b.childId); return `<div class="a" onclick="${c ? `go('child','${c.id}','vaccines')` : ""}"><div><div class="who gold">${esc(c?.name || b.childName || "—")}</div><div class="small muted">${esc((b.vaccines || []).join(", "))}</div></div><div class="small ${b.status === "attended" ? "st-given" : ""}">${fmtTime(b.slot)}${b.status === "attended" ? " ✓" : ""}</div></div>`; }).join("") : `<div class="muted">${todaySess ? "No bookings yet today." : `Today is not an immunisation day.${nextSess ? " Next: " + fmtDate(nextSess.id) + "." : ""}`}</div>`}</div></div>
      <div class="card"><div class="spread"><h3>Notice to all parents</h3><button class="ghost sm" onclick="noticeAll()">${state.settings.notice?.text ? "Edit" : "Write notice"}</button></div><p class="small muted">${state.settings.notice?.text ? esc(state.settings.notice.text) : "Nothing published. A notice appears at the top of every parent's app (e.g. holiday closure, pulse polio Sunday)."}</p>
        <h4 style="margin-top:10px;">Follow-ups this week: ${follow.length}</h4></div>
      <div class="card"><h3>Due in the next 7 days</h3>''')

# child view: messages tab, media loading
body = must(body, '["consent", "Consent & photos"], ["report", "Report & card"]];', '["messages", "Messages"], ["consent", "Consent & photos"], ["report", "Report & card"]];')
body = must(body, '  const c = getChild(ui.childId), s = childSummary(c);\n  const mp = midParental(c);',
  '''  const c = getChild(ui.childId), s = childSummary(c);
  if (!mediaCache[c.id]?.loaded) loadMedia(c).then(() => { if (ui.view === "child" && ui.childId === c.id && ["consent", "report"].includes(ui.tab)) renderApp(); }).catch(() => {});
  const unread = pendingInbox().filter(x => x.childId === c.id && x.type === "message").length;
  const mp = midParental(c);''')
body = must(body, '''<button class="tab ${ui.tab === k ? "on" : ""}" onclick="go('child', undefined, '${k}')">${l}</button>''',
  '''<button class="tab ${ui.tab === k ? "on" : ""}" onclick="go('child', undefined, '${k}')">${l}${k === "messages" && unread ? ` <span class="badge b-warn">${unread}</span>` : ""}</button>''')
body = must(body, 'report: tabReport }[ui.tab]', 'report: tabReport, messages: tabMessages }[ui.tab]')
body = must(body, '<button onclick="openMessage(\'${c.id}\')">Message parent</button>', '<button onclick="go(\'child\', undefined, \'messages\')">Message in app</button><button class="ghost" onclick="openMessage(\'${c.id}\')">WhatsApp / SMS</button>')
body = must(body, '${lastG ? `<p>${fmtDate(lastG.date)}', '${lastG ? `<p>${fmtDate(lastG.date)}${lastG.by === "parent" ? " (home)" : ""}')

# consent wording and media writes
body = must(body, 'Given (stored only on the clinic device, used for the child\'s care)', 'Given (stored in the clinic\'s secure records, used for the child\'s care)')
body = must(body, '<p class="small muted">Photos are resized and stored encrypted with the record.</p>', '<p class="small muted">One close-up face photo at birth and one per birthday. Parents can send the birthday photo from their app during the month after the birthday; it waits in "From parents" for your approval. Parents see these photos in their app.</p>')
body = must(body, '<div class="photo-grid">${PHOTO_SLOTS.map(sl =>', '<div class="photo-grid">${PHOTO_SLOTS.slice(0, 1 + Math.min(18, calMonths(c.dob) / 12 | 0)).map(sl =>')
body = must(body, '<div class="gold small" style="font-weight:800; margin-bottom:4px;">${sl}</div>', '<div class="gold small" style="font-weight:800; margin-bottom:4px;">${sl === "Birth" ? "Birth" : ordinal(parseInt(sl)) + " birthday"}</div>')
body = must(body, "c.photos[slot] = await compressImage(f, 900, 0.75); save(c, `Added ${slot} photo`);",
  "const data = await compressImage(f, 900, 0.75); c.photos[slot] = data; (mediaCache[cid] ||= { photos: {}, loaded: true }).photos[slot] = data; writeMedia(cid, photoDocId(slot), { slot, data }); audit(`Added ${slot} photo`, c);")
body = must(body, "window.delPhoto = (cid, slot) => { const c = getChild(cid); delete c.photos[slot]; save(c, `Removed ${slot} photo`); renderApp(); };",
  "window.delPhoto = (cid, slot) => { const c = getChild(cid); delete c.photos[slot]; if (mediaCache[cid]) delete mediaCache[cid].photos[slot]; writeMedia(cid, photoDocId(slot), null); audit(`Removed ${slot} photo`, c); renderApp(); };")
body = must(body, 'Deleting removes it from this device; older backups still contain it until they are replaced.', 'Deleting erases the record, photos, messages and bookings from the clinic\'s Firebase.')
body = must(body, 'All of ${esc(c.name)}\'s data will be erased from this device. This cannot be undone.', 'All of ${esc(c.name)}\'s data (record, photos, consent, messages, bookings) will be erased. This cannot be undone.')
body = must(body, 'state.children = state.children.filter(x => x.id !== cid); audit("Deleted record", c); persist(); go("home", null); toast("Record deleted");',
  'audit("Deleted record", c); deleteChildEverywhere(cid).then(() => toast("Record deleted"), e => toast("Could not delete: " + (e.code || e.message), true)); go("home", null);')
body = must(body, 'audit(kind === "card" ? "Printed immunisation card" : "Printed report", c); persist();', 'audit(kind === "card" ? "Printed immunisation card" : "Printed report", c);')
body = must(body, 'health information (vaccines, growth, development, visits, photos) on the clinic\'s device for my child\'s care.',
  'health information (vaccines, growth, development, visits, photos) in the clinic\'s secure online records (Google Firebase, Mumbai) for my child\'s care, and to my using the clinic\'s parent app with my mobile number.')
body = must(body, 'PDF up to 1.5 MB', 'PDF up to 700 KB')
body = must(body, 'if (f.size > 1.5e6) { $("fFile").value = ""; $("fFileSt").textContent = "PDF is over 1.5 MB; upload a photo instead."; return; }',
  'if (f.size > 7e5) { $("fFile").value = ""; $("fFileSt").textContent = "PDF is over 700 KB; upload a photo of the form instead."; return; }')

# parent phones in the enrol form
body = must(body, '''        <div class="fg"><label class="f" for="fEmail">Email (optional)</label>''',
  '''        <div class="fg"><label class="f" for="fPP">Mobile numbers for the parent app</label><input id="fPP" value="${esc((v.parentPhones || []).map(p => p.replace(/^\\+91/, "")).join(", "))}" placeholder="Same as above if blank; add father's/mother's, comma-separated" /></div>
        <div class="fg"><label class="f" for="fEmail">Email (optional)</label>''')
body = must(body, '''    if (email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return err("Email address doesn't look right.");''',
  '''    if (email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return err("Email address doesn't look right.");
    const ppRaw = $("fPP").value.split(/[,;\\/]/).map(x => x.trim()).filter(Boolean);
    const parentPhones = [...new Set((ppRaw.length ? ppRaw : phone ? [phone] : []).map(e164))];
    if (parentPhones.includes("")) return err("A parent-app mobile number isn't a valid 10-digit Indian mobile number.");''')
body = must(body, 'phone, email, fatherHt: fh === "" ? "" : Number(fh)', 'phone, email, parentPhones, fatherHt: fh === "" ? "" : Number(fh)')
body = must(body, '''    state.children.push(child);
    save(child, "Enrolled");''', '''    state.children.push(child);
    save(child, "Enrolled"); saveConsentMedia(child, consent);''')
body = must(body, 'c.consent = consent; if (consent.schedule', 'c.consent = consent; saveConsentMedia(c, consent); if (consent.schedule')
body += '''
function saveConsentMedia(c, k) {
  mediaCache[c.id] ||= { photos: {}, loaded: true };
  mediaCache[c.id].signature = k.signature || ""; mediaCache[c.id].file = k.file || "";
  writeMedia(c.id, "consent", k.signature ? { signature: k.signature } : null);
  writeMedia(c.id, "consentfile", k.file ? { file: k.file } : null);
}
'''

# in-clinic handover: exit with the PIN
body = must(body, 'audit("Shown to parent", getChild(cid)); persist();', 'audit("Shown to parent", getChild(cid));')
body = must(body, '<label class="f" for="xPw">Administrator password</label><input type="password" id="xPw" autocomplete="current-password" />',
  '<label class="f" for="xPw">Screen-lock PIN</label><input type="password" id="xPw" inputmode="numeric" maxlength="8" autocomplete="off" />')
body = must(body, 'if (!(await verifyPassword($("xPw").value))) { dlgErr("Incorrect password.");', 'if (!(await verifyPin($("xPw").value))) { dlgErr("Incorrect PIN.");')
body = must(body, 'save(c, "Parent recorded milestones"); toast("Thank you! Sent to the doctor.");', 'save(c, "Parent recorded milestones (in clinic)"); toast("Thank you! Sent to the doctor.");')

for bad in ["memoryOnly", "verifyPassword", "lastBackup", "vaultKey"]:
    if bad in body: raise SystemExit("leftover: " + bad)

# HTML shell
html = head_html
html = must(html, '''      <button class="ghost" onclick="go('home')">Clinic home</button>
      <button onclick="openChildForm()">+ Enroll child</button>
      <button class="ghost" onclick="go('settings')">Settings</button>''', '''      <span class="badge b-gold hidden" id="liveBadge" title="New data arrived; the screen refreshes when you finish typing">● live update waiting</span>
      <button class="ghost" data-nav="home" onclick="go('home')">Clinic home</button>
      <button class="ghost" data-nav="days" onclick="go('days')">Immunisation days</button>
      <button class="ghost" data-nav="inbox" onclick="go('inbox')">From parents <span class="badge b-warn hidden" id="inboxCount"></span></button>
      <button onclick="openChildForm()">+ Enroll child</button>
      <button class="ghost" data-nav="settings" onclick="go('settings')">Settings</button>''')
html = must(html, "</style>", '''  .navon { border-color: var(--gold) !important; color: var(--gold) !important; }
  .cal { display:grid; grid-template-columns: repeat(7, 1fr); gap:4px; margin-top:10px; }
  .cal-h { text-align:center; font-size:12px; color:var(--muted); font-weight:700; }
  .cal-c { min-height:52px; border-radius:10px; border:1px solid var(--line); background:transparent; color:inherit; padding:4px; display:flex; flex-direction:column; align-items:flex-start; justify-content:space-between; font-weight:600; box-shadow:none; }
  .cal-c.empty { border:none; }
  .cal-c.past { opacity:.5; }
  .cal-c.sess { background: rgba(240,196,25,.18); border-color: var(--gold); }
  .cal-c.sess.closed { background: rgba(150,150,150,.15); border-color: var(--line); }
  .cal-c.sel { outline: 2px solid var(--gold); }
  .cal-c.today .dn { text-decoration: underline; }
  .chat { max-height: 420px; overflow-y: auto; display:flex; flex-direction:column; gap:8px; padding:6px 2px; }
  .bubble { max-width: 78%; padding: 8px 12px; border-radius: 14px; background: rgba(255,255,255,.07); align-self:flex-start; }
  .bubble.me { align-self:flex-end; background: rgba(240,196,25,.18); }
</style>''')
html = must(html, "<title>", "<title>", 1)
html = re.sub(r"<title>.*?</title>", '<title>Child Progress Card · Clinic</title>\n<link rel="icon" href="icon-192.png" />', html, count=1)

script = "\n".join([
    "<script>", "{", shared, rd("demo.js"), rd("cloud.js"),
    "const RULES_TEMPLATE = " + json.dumps(rules) + ";",
    rd("auth.js"), body, rd("doctor_extra.js"),
    "window.lockApp = lockApp;", "Object.defineProperty(window, 'ui', { get: () => ui });",
    "window.renderChild = renderChild; window.renderSide = renderSide; window.renderApp = renderApp; window.FBX_ = () => FBX; window.auth_ = () => auth;",
    "boot();", "}", "</script>", "</body>", "</html>"])
out = html + "\n" + script
open(os.path.join(OUT, "index.html"), "w").write(out)
print("index.html", len(out))

# ---------- parent app ----------
p = rd("parent.html")
css = app[app.index("<style>"):app.index("</style>") + 8]
p = must(p, "/*APPCSS*/", css)
p = must(p, "/*SHARED*/", shared + "\n" + rd("demo.js"))
open(os.path.join(OUT, "parent.html"), "w").write(p)
print("parent.html", len(p))
