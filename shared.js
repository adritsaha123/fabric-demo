/* Shared by the patient app (index.html) and the clinic portal (clinic.html).
   Demo data only — no real patient information. */
(function () {
  "use strict";

  var DATA = {
    fabricId: "FAB-7Q2K-91",
    patient: { name: "Adrit Saha", dob: "04/15/2003", sex: "M", phone: "(401) 555-0142", email: "adrit@example.com",
               address: "123 Example St, Providence, RI 02906" },
    insurance: {
      payer: "Blue Cross Blue Shield", plan: "PPO", memberId: "XYZ 8842 1093", group: "00417",
      subscriber: "Adrit Saha", copay: "$25 primary care",
      onFileMemberId: "XYZ 8842 1001" // what the clinic has on file (out of date) — Fabric catches it
    },
    allergies: [{ name: "Penicillin", reaction: "Hives", severity: "Moderate", src: "brown" }],
    medications: [
      { name: "Cetirizine 10 mg", sig: "1 tablet daily", since: "2024", src: "cvs" },
      { name: "Albuterol HFA 90 mcg", sig: "2 puffs as needed for wheezing", since: "2019", src: "brown" }
    ],
    conditions: [
      { name: "Mild intermittent asthma", since: "2019", src: "brown" },
      { name: "Seasonal allergic rhinitis", since: "2015", src: "brown" }
    ],
    immunizations: [
      { name: "Influenza (seasonal)", date: "Jan 8, 2026", src: "cvs" },
      { name: "Tdap", date: "Aug 2021", src: "cvs" },
      { name: "MenACWY (meningococcal)", date: "Jul 2021", src: "cvs" },
      { name: "COVID-19 (2025–26)", date: "Oct 2025", src: "cvs" }
    ],
    intake: {
      reason: "New patient visit — establish primary care near campus",
      symptoms: "None currently. Occasional wheezing with exercise.",
      pharmacy: "CVS · Thayer St, Providence",
      emergencyContact: "Not provided",
      consentSigned: true
    },
    records: [
      {
        id: "physical-27", date: "Oct 14, 2027", time: "9:30 AM", title: "Annual Physical",
        type: "APPOINTMENT", provider: "Dr. Patel, MD", providerShort: "Dr. Patel",
        clinic: "Brown Health", location: "Brown Health, Providence", src: "brown",
        summary: "Booked at your last physical. Brown Health will send a reminder a week before."
      },
      {
        id: "lipids", date: "Jan 15, 2027", time: "8:00 AM", title: "Cholesterol Recheck",
        type: "LAB ORDER", provider: "Quest Diagnostics", providerShort: "",
        clinic: "Quest Diagnostics", location: "Quest Diagnostics, Providence", src: "quest",
        summary: "Fasting lipid panel ordered by Dr. Patel. Don't eat for 9–12 hours before. Water is fine."
      },
      {
        id: "derm-follow", date: "Dec 9, 2026", time: "3:00 PM", title: "Dermatology Follow-up",
        type: "APPOINTMENT", provider: "Dr. Chen, MD", providerShort: "Dr. Chen",
        clinic: "RI Hospital", location: "RI Hospital, Providence", src: "rih",
        summary: "Six-month mole check. Bring the photo from your May visit if you have it."
      },
      {
        id: "physical", date: "Oct 12, 2026", time: "9:30 AM", title: "Annual Physical",
        type: "APPOINTMENT", provider: "Dr. Patel, MD", providerShort: "Dr. Patel",
        clinic: "Brown Health", location: "Brown Health, Providence", src: "brown",
        summary: "Routine checkup. Vitals normal, labs ordered. Follow up in 12 months."
      },
      {
        id: "blood", date: "Aug 3, 2026", time: "7:45 AM", title: "Blood Panel Results",
        type: "LAB RESULT", provider: "Quest Diagnostics", providerShort: "",
        clinic: "Quest Diagnostics", location: "Quest Diagnostics, Providence", src: "quest",
        summary: "Complete blood count and metabolic panel. All values within normal range. Cholesterol slightly elevated — discuss at next visit."
      },
      {
        id: "derm", date: "May 20, 2026", time: "2:15 PM", title: "Dermatology Visit",
        type: "APPOINTMENT", provider: "Dr. Chen, MD", providerShort: "Dr. Chen",
        clinic: "RI Hospital", location: "RI Hospital, Providence", src: "rih",
        summary: "Skin check. One mole photographed for monitoring. No biopsy needed. Return in 6 months."
      },
      {
        id: "flu", date: "Jan 8, 2026", time: "11:00 AM", title: "Flu Vaccine",
        type: "IMMUNIZATION", provider: "CVS Pharmacist", providerShort: "",
        clinic: "CVS MinuteClinic", location: "CVS MinuteClinic, Thayer St", src: "cvs",
        summary: "Seasonal influenza vaccine (quadrivalent) administered, left arm. No adverse reaction observed."
      }
    ],
    // What a clinic can ask to see. The patient can switch any of these off.
    shareItems: [
      { key: "insurance", label: "Insurance card" },
      { key: "allergies", label: "Allergies" },
      { key: "medications", label: "Medications" },
      { key: "conditions", label: "Health conditions" },
      { key: "immunizations", label: "Immunizations" },
      { key: "records", label: "Visit history & outside records" },
      { key: "intake", label: "Intake form" }
    ]
  };

  var SOURCES = [
    { id: "brown", name: "Brown Health", detail: "Primary care. Visits, conditions, prescriptions" },
    { id: "rih", name: "RI Hospital", detail: "Specialist visits" },
    { id: "quest", name: "Quest Diagnostics", detail: "Lab results and orders" },
    { id: "cvs", name: "CVS MinuteClinic", detail: "Vaccines and pharmacy fills" }
  ];
  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function parseDate(str) {
    var m = /^([A-Za-z]{3})[a-z]*\.?\s+(?:(\d{1,2}),\s*)?(\d{4})/.exec(String(str || "").trim());
    if (!m || MONTHS[m[1].toLowerCase()] == null) return null;
    return new Date(+m[3], MONTHS[m[1].toLowerCase()], m[2] ? +m[2] : 1);
  }
  function fmtDay(d) { return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear(); }
  function startOfToday() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }

  /* Tiny message bus between tabs/windows of the same site.
     BroadcastChannel where available, localStorage "storage" events as a fallback. */
  var listeners = [];
  var seen = {};
  var CHANNEL = "fabric-demo";
  var bc = null;
  try { bc = new BroadcastChannel(CHANNEL); } catch (e) { bc = null; }

  function deliver(msg) {
    if (!msg || !msg.id || seen[msg.id]) return;
    seen[msg.id] = true;
    listeners.forEach(function (fn) { try { fn(msg); } catch (e) { /* ignore */ } });
  }
  if (bc) bc.onmessage = function (e) { deliver(e.data); };
  window.addEventListener("storage", function (e) {
    if (e.key !== CHANNEL || !e.newValue) return;
    try { deliver(JSON.parse(e.newValue)); } catch (err) { /* ignore */ }
  });

  var Bus = {
    send: function (msg) {
      msg.id = msg.id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
      seen[msg.id] = true; // don't echo to ourselves
      if (bc) { try { bc.postMessage(msg); } catch (e) { /* ignore */ } }
      try { localStorage.setItem(CHANNEL, JSON.stringify(msg)); } catch (e) { /* storage blocked */ }
      return msg.id;
    },
    on: function (fn) { listeners.push(fn); }
  };

  var SHARE_ITEMS = DATA.shareItems;
  var DEMO = JSON.parse(JSON.stringify(DATA));
  delete DEMO.shareItems;

  /* FABRIC_DATA is the working copy every page renders from. In cloud mode it is
     replaced with the signed-in patient's data, or with only what a patient shared. */
  window.FABRIC_DATA = DATA;
  window.FabricData = {
    demo: function () { return JSON.parse(JSON.stringify(DEMO)); },
    // Places a new account can pull records from (simulated: every record here is made up).
    sources: SOURCES,
    // "Oct 12, 2026" -> Date (local midnight). Month-only dates count as the 1st.
    parseDate: parseDate,
    isUpcoming: function (r) { var d = parseDate(r.date); return !!d && d > startOfToday(); },
    // Clinician-approved visit summaries become visits on the timeline (the summary is the visit's summary).
    withVisitNotes: function (health, notes) {
      var h = health;
      h.records = (h.records || []).filter(function (r) { return r.src !== "visit-note"; });
      (notes || []).forEach(function (n) {
        var at = new Date(n.createdAt), note = n.note || {};
        h.records.push({
          id: "note-" + n.id, date: fmtDay(at), time: at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
          title: note.visitReason ? note.visitReason.charAt(0).toUpperCase() + note.visitReason.slice(1) : "Visit",
          type: "VISIT", provider: n.clinician, providerShort: n.clinician, clinic: n.clinicName, location: n.clinicName,
          src: "visit-note", summary: note.patientSummary || "",
          visitNote: { nextSteps: note.nextSteps || [], medications: note.medications || [], testsOrdered: note.testsOrdered || [],
                       followUp: note.followUp || "", aiDrafted: !!note.aiDrafted, consentAt: n.consentAt, clinician: n.clinician }
        });
      });
      return h;
    },
    // Adds (or replaces) everything pulled from one connected source, e.g. a SMART on FHIR portal.
    mergeImport: function (health, imp) {
      var h = JSON.parse(JSON.stringify(health || {}));
      ["allergies", "medications", "conditions", "immunizations", "records"].forEach(function (k) {
        h[k] = (h[k] || []).filter(function (x) { return x.src !== imp.src; }).concat(imp[k] || []);
      });
      h.connections = (h.connections || []).filter(function (c) { return c.id !== imp.src; }).concat([imp.source]);
      return h;
    },
    // Builds a new account's health data from what they entered during sign-up.
    applySetup: function (health, setup) {
      var h = JSON.parse(JSON.stringify(health || {})), srcs = (setup && setup.sources) || [];
      h.insurance = setup && setup.insurance ? setup.insurance : null;
      ["allergies", "medications", "conditions", "immunizations", "records"].forEach(function (k) {
        h[k] = (h[k] || []).filter(function (x) { return srcs.indexOf(x.src) !== -1; });
      });
      h.importedFrom = srcs.slice();
      h.importConsentAt = srcs.length ? new Date().toISOString() : null;
      return h;
    },
    load: function (obj) {
      Object.keys(DATA).forEach(function (k) { if (k !== "shareItems") delete DATA[k]; });
      Object.keys(obj || {}).forEach(function (k) { if (k !== "shareItems") DATA[k] = obj[k]; });
      DATA.shareItems = SHARE_ITEMS;
      return DATA;
    }
  };
  window.FabricBus = Bus;
})();
