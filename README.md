# Child Progress Card

A clinic dashboard and a parents' phone app for children 0–18 years. It covers:

- **Vaccines:** IAP ACVIP 2023 schedule, with Government UIP vaccines highlighted in gold.
- **Growth:** WHO 0–5 y and IAP 2015 5–18 y charts.
- **Development:** milestones by domain, with graphs.
- **Psychology:** results of formal assessments.
- **Consent:** recorded with the parent's signature.
- **Birthday photos:** one per birthday.
- **Immunisation-day booking.**
- **Two-way messages** between doctor and parent.

Each doctor runs their own copy of the records in **their own Google Firebase project**, in the Mumbai data centre. The doctor owns the data and pays Google directly. Nobody else, including the people who host this app, can see it.

- **Clinic dashboard:** `https://rohitdandawate-sushruthospital.github.io/child-progress-card/`
- **Parents' app:** the dashboard gives each clinic its own link (Settings → Parents' app).
- **Try it first, no setup:** [doctor's dashboard demo](https://rohitdandawate-sushruthospital.github.io/child-progress-card/#demo) · [parents' app demo](https://rohitdandawate-sushruthospital.github.io/child-progress-card/parent.html#demo). These use sample children; nothing is saved.

---

## Setup for a doctor (about 15 minutes, once)

You need a Google account for the clinic and a payment card.

### 1. Create the Firebase project
1. Go to <https://console.firebase.google.com> and sign in with the clinic's Google account.
2. Click **Create a project** and give it a name, for example `drsharma-clinic`. Google Analytics is not needed.

### 2. Create the database (Mumbai)
1. Go to **Build → Firestore Database → Create database**.
2. Choose location **asia-south1 (Mumbai)**. It can't be changed later.
3. Choose **Start in production mode**.

### 3. Turn on sign-in
1. Go to **Build → Authentication → Get started**.
2. Under **Sign-in method**, enable **Google** (for the doctor) and **Phone** (for parents' OTP).
3. Open the **Settings** tab, then **Authorized domains → Add domain**, and add `rohitdandawate-sushruthospital.github.io`.

### 4. Add billing (where the payment goes)
1. Click **Upgrade** at the bottom left, then choose the **Blaze (pay as you go)** plan.
2. Enter the clinic's card. Google bills the clinic directly. The app never sees card details.
3. Set a **budget alert**, for example ₹500 a month (Google Cloud console → Billing → Budgets & alerts).

**What it costs:**
- Records, messages and bookings usually stay within Firebase's free daily allowance for one clinic.
- Each OTP SMS sent to a parent has a small charge. See <https://firebase.google.com/pricing>.
- Parents pay nothing.

### 5. Connect the app
1. In Firebase, go to **Project settings ⚙ → Your apps → Web `</>`**. Register an app; Hosting is not needed.
2. Copy the `firebaseConfig` block.
3. Open the clinic dashboard link above, paste the block into **Connect your clinic**, and click **Connect**.
4. Click **Sign in with Google**.
5. The app shows **security rules** containing your email. Copy them into **Firestore Database → Rules**, click **Publish**, then click **I've published them**.
6. Set a screen-lock PIN.

### 6. Start using it
1. **Settings:** add the clinic name, address, degrees, registration number and logo.
2. **Immunisation days:** add your vaccination days and time slots. "Repeat weekly" fills the calendar.
3. **Enrol children:** record consent with a signature. Enter the parent's mobile under *Mobile numbers for the parent app*.
4. **Share the parents' link:** Settings → Parents' app → *Copy link* or *Share on WhatsApp*. Parents sign in with that mobile number and an OTP, and see only their own children.

---

## Privacy and security (DPDP Act)

- **Who can see what:**
  - Only the Google account named in the security rules can read or change clinic records.
  - Parents can read only the children whose record lists their verified mobile number.
  - Parents can send measurements, milestones, messages and one birthday photo a year. All of these wait for the doctor's approval.
- **Where records live:** in the clinic's own Firestore, in Mumbai. The app's code on GitHub contains no patient data and no keys.
- **On the clinic computer:** the dashboard locks after a few idle minutes and must be unlocked with the PIN. Every action is written to an access log.
- **Parents' rights:**
  - *Settings → Download all records* produces a full copy, for archiving or for a parent's data request.
  - *Delete record permanently* erases the child's record, photos, messages and bookings.

## Notifications

- **While the app is open:** messages and bookings appear instantly on both sides, and the browser alerts you when the tab is in the background.
- **When the parent's app is closed:** the doctor can tick *Also nudge on WhatsApp* when sending a message.
- **True push notifications** to a closed phone need Firebase Cloud Messaging plus a small Cloud Function. This is an optional add-on and is not included.

## For developers

`python3 build.py` rebuilds `index.html` and `parent.html` from `src/`. The sources are:

- `src/shared.js`: schedules, growth (LMS) and development logic.
- `src/cloud.js`, `src/auth.js` and `src/doctor_extra.js`: the doctor's dashboard.
- `src/parent.html`: the parents' app.
- `src/firestore.rules.tmpl`: the security rules.
- `fb.js`: a local build of the Firebase JS SDK 12.

## Clinical references

- **Vaccines:** IAP ACVIP recommended schedule 2023 (Indian Pediatrics, Feb 2024), and the MoHFW National Immunization Schedule.
- **Growth:** WHO Child Growth Standards; IAP 2015 growth charts (Khadilkar et al., Indian Pediatr 2015;52:47-55).
- **Development:**
  - Ghai *Essential Pediatrics*, Nelson *Textbook of Pediatrics*, Sheridan, Illingworth.
  - CDC *Learn the Signs. Act Early.* (2022).
  - Screening tools: TDSC, LEST, DASII and M-CHAT-R/F.

This tool supports, and does not replace, clinical judgement.
