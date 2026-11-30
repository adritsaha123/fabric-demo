# Fabric — mobile web demo

Patients carry their health records on their phone and choose what each clinic sees.
Plain HTML/CSS/JS with no build step.

- **Patient app:** https://adritsaha123.github.io/fabric-demo/patient/
- **Clinic (doctor) portal:** https://adritsaha123.github.io/fabric-demo/clinic/

| Page | Who | What |
| --- | --- | --- |
| `index.html` | Patients | Sign up, timeline, Fabric ID (QR), share links, approve clinic requests, see who has access |
| `clinic.html` | Clinics on the paid plan | Front desk check-in, scan, insurance check, import to chart (FHIR / C-CDA) |
| `view.html` | Any clinic, free | The summary from a patient's 24-hour link, with PDF and C-CDA download |

## Two modes

- **Offline demo** (default, `config.js` empty): fake sign-in, data stays in the browser, tabs talk to each other directly.
- **Cloud** (Supabase): real accounts, a Postgres database, and access rules enforced on the server.

### Turn on the cloud backend

1. Create a free project at [supabase.com](https://supabase.com).
2. **SQL Editor** → paste all of [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
3. **Authentication → Sign In / Providers → Email:** for a quick demo, turn off **Confirm email**. (Leave it on and new users confirm by email first.)
4. **Authentication → URL Configuration:** set **Site URL** to `https://adritsaha123.github.io/fabric-demo/` (or `http://localhost:5173` while testing).
5. **Project Settings → API:** copy the **Project URL** and the **anon public** key into `config.js`.

The anon key is meant to be public. It can only do what the database rules allow.

## How the data is protected

- **Row-level security on every table.** A patient can read and edit only their own record.
- **Clinics never query the patients table.** A clinic gets data only through `get_consented_packet()`, only after the patient taps **Share**, only the sections they ticked, and only for 24 hours.
- **Shared links** use a 244-bit random token, expire after 24 hours, and the patient can end them early.
- **Every view is logged.** The patient's Profile shows who can see their records (with **End now**) and recent activity.
- Fabric IDs can't be chosen or changed by users, and clinic requests are rate-limited.

**Not HIPAA-ready.** Use made-up data only. Real patient data needs a paid plan with a signed BAA, audit retention, and a security review.

## Try the handshake

1. Open `index.html` and create an account. You start with fictional demo records.
2. In another tab of the same browser, open `clinic.html` (cloud mode: sign in or create a staff account; it joins the demo clinic).
3. **Scan Fabric ID → Simulate scan.** The request appears on the patient tab. Tick what to share.
4. The clinic sees exactly that. **Import to chart** makes FHIR R4 and C-CDA files.

Use `http://localhost:5173` (run `python -m http.server 5173`) rather than double-clicking files.

## Recorded visits with AI summaries

On the clinic's patient packet, **Record visit** walks through:

1. **Consent.** The clinician shows the patient what recording means and ticks that the patient (and anyone else in the room) agreed. Recording can't start until then, and the time of consent is saved with the note.
2. **Recording.** The browser turns speech into text as people talk (Chrome and Safari; the clinician can also type or fix the text). **Use a sample conversation** fills in a made-up visit for demos.
3. **AI draft.** The transcript goes to the `visit-summary` Edge Function, which checks that the clinic still has the patient's consent and asks Claude (`claude-opus-5-5`) for a draft: a plain-language summary for the patient, next steps, medicines, tests, follow-up, a SOAP note for the chart, and a list of anything unclear to confirm.
4. **Review.** The clinician edits the draft and ticks that it matches the visit. Nothing reaches the patient before this.
5. **Send.** The summary is saved with `save_visit_note()` and shows up as a visit on the patient's timeline, with a line saying it came from a recording they agreed to and who checked it.

Audio is never stored and the transcript isn't saved. In the offline demo there's no server for the API key, so the sample conversation gets a hand-written summary that's labelled as such.

**Set it up (cloud mode):**

1. **SQL Editor** → run [`supabase/visit_notes.sql`](supabase/visit_notes.sql).
2. Install the [Supabase CLI](https://supabase.com/docs/guides/cli), then from this folder:
   ```
   supabase login
   supabase link --project-ref <your project ref>
   supabase functions deploy visit-summary
   supabase secrets set ANTHROPIC_API_KEY=<your key>
   ```

**Before real patients:** the browser's speech-to-text sends audio to the browser maker's speech service, which isn't covered by a BAA. Real use needs speech-to-text and the model both running under a BAA (for example Anthropic's API under its HIPAA terms, or a self-hosted open model such as Whisper for speech plus an open-weight LLM on HIPAA-eligible cloud infrastructure). All model-specific code is in `draftSummary()` in the Edge Function, so the model can be swapped without touching the app.

## iPhone 16 format

Sized for iPhone 16 (393 × 852). On desktop it shows inside a phone frame. On an iPhone it fills the screen, respects the safe areas, and can be added to the Home Screen.

## Demo limits

- Export entries are plain text, not coded (RxNorm, SNOMED, CVX), and haven't been through official validators.
- "Send to chart inbox", records transfers and the clinic's schedule and stats are simulated.
- There's no camera scanning. "Simulate scan" reads the Fabric ID of the patient signed in on that browser.
