/* Fabric for Clinics — paid front-desk portal (demo). */
(function () {
  "use strict";
  var D = window.FABRIC_DATA, Api = window.FabricApi, esc = window.FabricPacket.esc;
  var CLINIC = "Riverside Family Practice", clinicId = null;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // ---------- State ----------
  var stats = { fabricCheckins: 1, issuesCaught: 0, outsideRecords: 3 };
  var schedule = [
    { time: "9:00 AM", name: "Linda Thompson", reason: "Follow-up, blood pressure", status: "done", via: "paper" },
    { time: "9:30 AM", name: "Jordan Lee", reason: "Sports physical", status: "done", via: "fabric" },
    { time: "10:30 AM", name: D.patient.name, reason: "New patient visit", status: "arriving", via: "", fabric: true },
    { time: "11:00 AM", name: "Priya Nair", reason: "Sore throat", status: "scheduled", via: "" },
    { time: "11:30 AM", name: "Sam Rivera", reason: "Annual physical", status: "scheduled", via: "" }
  ];
  var requests = [
    { patient: "Jordan Lee", to: "Campus Health Services", what: "All visits and immunizations, 2024–2026", signed: "Nov 10", sent: false },
    { patient: "Linda Thompson", to: "Dr. Okafor, Cardiology", what: "Labs and EKG from the last 12 months", signed: "Nov 11", sent: false },
    { patient: "Sam Rivera", to: "Patient (own copy)", what: "Complete record", signed: "Nov 12", sent: false }
  ];
  var current = null; // { keys, sharedAt, insuranceFixed }
  var sentSummaries = []; // visit summaries sent this session: { patient, clinician, reason, at }
  var upcoming = [ // made-up demo appointments after today
    { day: 1, time: "9:00 AM", name: "Maya Chen", reason: "Annual physical" },
    { day: 1, time: "10:30 AM", name: "Linda Thompson", reason: "Blood pressure check" },
    { day: 2, time: "2:00 PM", name: "Jordan Lee", reason: "Follow-up, ankle" }
  ];

  // ---------- Helpers ----------
  var toastTimer;
  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg; t.hidden = false;
    t.style.animation = "none"; void t.offsetWidth; t.style.animation = "";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2800);
  }
  function bump(key, by) {
    stats[key] += by;
    renderStats();
    var el = $('[data-stat="' + key + '"]').closest(".tally__cell");
    el.classList.remove("is-bumped"); void el.offsetWidth; el.classList.add("is-bumped");
  }
  function show(view) {
    $$(".view").forEach(function (v) { v.classList.toggle("is-active", v.getAttribute("data-view") === view); });
    $$(".nav__item").forEach(function (n) {
      n.classList.toggle("is-active", n.getAttribute("data-view") === (view === "packet" ? "checkin" : view));
    });
    var render = { patients: renderPatients, appointments: renderAppointments, intake: renderIntake,
                   summaries: renderSummaries, settings: renderSettings }[view];
    if (render) render();
    var bar = $("#actions");
    if (bar) bar.hidden = view !== "packet";
    window.scrollTo(0, 0);
  }

  // ---------- Render ----------
  function renderStats() {
    Object.keys(stats).forEach(function (k) { $('[data-stat="' + k + '"]').textContent = stats[k]; });
  }
  function statusPill(r) {
    if (r.status === "done") return r.via === "fabric"
      ? '<span class="status status--fabric">In, via Fabric</span>'
      : '<span class="status status--paper">In, paper forms</span>';
    if (r.status === "arriving") return '<span class="status status--wait">Here now, has a Fabric ID</span>';
    return '<span class="status status--later">Not here yet</span>';
  }
  function renderSchedule() {
    $("#schedule").innerHTML = schedule.map(function (r, i) {
      var action = r.status === "arriving"
        ? '<button class="btn btn--primary btn--sm" type="button" data-scan>Scan</button>'
        : "";
      return '<tr class="' + (r.fabric && r.status !== "done" ? "is-highlight" : "") + '">' +
        "<td>" + esc(r.time) + "</td><td><strong>" + esc(r.name) + "</strong></td><td>" + esc(r.reason) + "</td>" +
        "<td>" + statusPill(r) + "</td><td>" + action + "</td></tr>";
    }).join("");
  }
  function renderRequests() {
    $("#requests").innerHTML = requests.map(function (q, i) {
      return '<div class="req' + (q.sent ? " is-sent" : "") + '">' +
        '<div class="req__col"><p class="label">Patient</p><p class="title">' + esc(q.patient) + "</p></div>" +
        '<div class="req__col"><p class="label">Send to</p><p class="body">' + esc(q.to) + '</p><p class="small muted">' + esc(q.what) + "</p></div>" +
        '<div class="req__col"><p class="label">Release</p><p class="small">Signed in Fabric, ' + esc(q.signed) + "</p></div>" +
        (q.sent
          ? '<span class="req__sent">Sent</span>'
          : '<button class="btn btn--secondary btn--sm" type="button" data-send="' + i + '">Send</button>') +
        "</div>";
    }).join("");
    var open = requests.filter(function (q) { return !q.sent; }).length;
    var badge = $("#req-badge");
    badge.textContent = open; badge.hidden = !open;
  }
  function dayLabel(offset) {
    var d = new Date(); d.setDate(d.getDate() + offset);
    return d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
  }
  function hasFabric(r) { return !!r.fabric || r.via === "fabric"; }
  function renderPatients() {
    var seen = {}, rows = [];
    schedule.forEach(function (r) { seen[r.name] = true; rows.push({ name: r.name, fabric: hasFabric(r), next: "Today, " + r.time }); });
    upcoming.forEach(function (u) {
      if (seen[u.name]) return; seen[u.name] = true;
      rows.push({ name: u.name, fabric: false, next: dayLabel(u.day) + ", " + u.time });
    });
    $("#patients").innerHTML = rows.map(function (r) {
      return "<tr><td><strong>" + esc(r.name) + "</strong></td><td>" +
        (r.fabric ? '<span class="status status--fabric">Has a Fabric ID</span>' : '<span class="status status--later">Not yet</span>') +
        "</td><td>" + esc(r.next) + "</td><td></td></tr>";
    }).join("");
  }
  function apptTable(title, rows) {
    return '<div class="panel appt"><h2 class="h-m">' + esc(title) + '</h2><table class="schedule">' +
      '<thead><tr><th class="label">Time</th><th class="label">Patient</th><th class="label">Reason</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        return "<tr><td>" + esc(r.time) + "</td><td><strong>" + esc(r.name) + "</strong></td><td>" + esc(r.reason) + "</td><td></td></tr>";
      }).join("") + "</tbody></table></div>";
  }
  function renderAppointments() {
    var html = apptTable("Today, " + dayLabel(0), schedule);
    [1, 2].forEach(function (d) {
      var rows = upcoming.filter(function (u) { return u.day === d; });
      if (rows.length) html += apptTable(dayLabel(d), rows);
    });
    $("#appointments").innerHTML = html;
  }
  function intakeText(r) {
    if (r.status === "done") return r.via === "fabric"
      ? '<span class="status status--fabric">Shared through Fabric</span>'
      : '<span class="status status--paper">Paper forms</span>';
    if (r.status === "arriving") return '<span class="status status--wait">Ready to scan</span>';
    return '<span class="status status--later">Not started</span>';
  }
  function renderIntake() {
    $("#intake").innerHTML = schedule.map(function (r) {
      var action = r.status === "arriving" ? '<button class="btn btn--primary btn--sm" type="button" data-scan>Scan</button>' : "";
      return "<tr><td>" + esc(r.time) + "</td><td><strong>" + esc(r.name) + "</strong></td><td>" + intakeText(r) + "</td><td>" + action + "</td></tr>";
    }).join("");
  }
  function renderSummaries() {
    $("#summaries").innerHTML = sentSummaries.length
      ? '<div class="panel"><table class="schedule"><thead><tr><th class="label">Sent</th><th class="label">Patient</th><th class="label">Visit</th><th class="label">Clinician</th></tr></thead><tbody>' +
        sentSummaries.map(function (v) {
          return "<tr><td>" + esc(v.at) + "</td><td><strong>" + esc(v.patient) + "</strong></td><td>" + esc(v.reason || "Visit") + "</td><td>" + esc(v.clinician || "") + "</td></tr>";
        }).join("") + "</tbody></table></div>"
      : '<p class="body muted intro">No summaries sent yet. Record a visit from a patient’s check-in, review the AI draft, and send it. It shows up here and on the patient’s timeline.</p>';
  }
  function renderSettings() {
    var rows = [
      ["Clinic", CLINIC],
      ["Plan", "Premium, $399 per physician per month"],
      ["Records system", "Import to chart from each patient’s check-in"],
      ["Account", Api.mode === "cloud" ? "Signed in as clinic staff" : "Offline demo, no account"]
    ];
    $("#settings").innerHTML = rows.map(function (r) {
      return '<tr><td class="label">' + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>";
    }).join("");
  }
  function renderPacket() {
    $("#packet").innerHTML = window.FabricPacket.render({
      keys: current.keys, pro: true, sharedAt: current.sharedAt, expires: current.expires, insuranceFixed: current.insuranceFixed
    });
    if (!$("#actions")) {
      var bar = document.createElement("div");
      bar.className = "actions"; bar.id = "actions";
      bar.innerHTML =
        '<p class="small muted actions__note">Nothing goes into your chart until you import it.</p>' +
        '<button class="btn btn--secondary" type="button" data-action="pdf">Print / PDF</button>' +
        '<button class="btn btn--secondary" type="button" data-action="import">Import to chart</button>' +
        '<button class="btn btn--secondary" type="button" data-action="record">Record visit</button>' +
        '<button class="btn btn--primary" type="button" data-action="complete">Finish check-in</button>';
      document.body.appendChild(bar);
    }
    $('[data-action="import"]').textContent = "Import to chart"; // reset for each new patient
  }

  // ---------- Scan flow ----------
  var pendingRequest = null, stopWatch = null;
  function openScan() {
    if (!clinicId) return gate();
    $("#scan-scrim").hidden = false; $("#scan-modal").hidden = false;
    step(1); $("#scan-error").hidden = true;
    setTimeout(function () { $("#fabric-id").focus(); }, 50);
  }
  function closeScan() {
    $("#scan-scrim").hidden = true; $("#scan-modal").hidden = true;
    if (stopWatch) { stopWatch(); stopWatch = null; }
    if (pendingRequest) { Api.cancelRequest(pendingRequest).catch(function () {}); pendingRequest = null; }
  }
  function step(n) { [1, 2, 3].forEach(function (i) { $("#scan-step-" + i).hidden = i !== n; }); }
  function scanError(msg) { var err = $("#scan-error"); err.textContent = msg; err.hidden = false; }

  function startScan(rawId) {
    var id = String(rawId || "").trim();
    if (!id) return scanError("Enter a Fabric ID.");
    $("#scan-error").hidden = true;
    Api.requestConsent(clinicId, id).then(function (r) {
      if (!r.found) return scanError("No Fabric member with that ID.");
      pendingRequest = r.id;
      $("#waiting-text").textContent = "A request just appeared on " + r.firstName + "’s phone. You’ll see only the sections they tick.";
      $("#approve-error").hidden = true;
      step(2);
      stopWatch = Api.watchRequest(r.id, function (status) {
        stopWatch = null;
        if (status === "approved") loadPacket(r.id);
        else { pendingRequest = null; step(3); }
      });
    }).catch(function (err) { scanError(err.message); });
  }
  $("#scan-form").addEventListener("submit", function (e) {
    e.preventDefault();
    startScan($("#fabric-id").value);
  });

  // Demo: no camera, so "scanning" reads the Fabric ID of the patient signed in on this browser.
  function simulateScan() {
    Api.myFabricId().then(function (fid) {
      if (!fid) return scanError("Sign up in the patient app on this browser first, or type a Fabric ID.");
      $("#fabric-id").value = fid;
      startScan(fid);
    }).catch(function (err) { scanError(err.message); });
  }
  $("#simulate-scan").addEventListener("click", simulateScan);
  $("#simulate-scan-qr").addEventListener("click", simulateScan);

  function loadPacket(id) {
    pendingRequest = null;
    if (stopWatch) { stopWatch(); stopWatch = null; }
    Api.packet(id).then(function (p) {
      window.FabricData.load(p.data);
      closeScan();
      current = { requestId: id, keys: p.keys, sharedAt: p.sharedAt, expires: p.expires, insuranceFixed: false };
      var row = schedule.filter(function (r) { return r.fabric; })[0];
      if (row && row.status !== "done") { row.name = D.patient.name; renderSchedule(); }
      renderPacket();
      show("packet");
      toast(D.patient.name + " shared " + p.keys.length + " of " + D.shareItems.length + " sections");
    }).catch(function (err) { closeScan(); toast(err.message); });
  }

  $("#simulate-approve").addEventListener("click", function () {
    var id = pendingRequest, btn = this;
    if (!id) return;
    btn.disabled = true;
    Api.approveAsPatient(id).then(function () { btn.disabled = false; loadPacket(id); })
      .catch(function (err) { btn.disabled = false; var e = $("#approve-error"); e.textContent = err.message; e.hidden = false; });
  });

  // ---------- Import to chart ----------
  var files = null;
  function exportFiles() {
    if (!files) {
      files = {
        fhir: JSON.stringify(window.FabricExport.fhirBundle(current.keys), null, 2),
        ccda: window.FabricExport.ccda(current.keys)
      };
    }
    return files;
  }
  function kb(s) { return (new Blob([s]).size / 1024).toFixed(1) + " KB"; }
  function openImport() {
    files = null;
    var f = exportFiles(), n = JSON.parse(f.fhir).entry.length;
    $("#fhir-meta").textContent = n + " resources · " + kb(f.fhir);
    $("#ccda-meta").textContent = (f.ccda.match(/<section>/g) || []).length + " sections · " + kb(f.ccda);
    $("#import-preview").hidden = true;
    $("#import-scrim").hidden = false; $("#import-modal").hidden = false;
  }
  function closeImport() { $("#import-scrim").hidden = true; $("#import-modal").hidden = true; }
  function showPreview(kind) {
    var f = exportFiles(), pre = $("#import-preview");
    pre.textContent = kind === "fhir" ? f.fhir : f.ccda.replace(/></g, ">\n<");
    pre.hidden = false; pre.scrollTop = 0;
  }
  function markImported(msg) {
    var btn = $('[data-action="import"]');
    if (btn) { btn.textContent = "Imported"; }
    toast(msg);
  }

  // ---------- Clicks ----------
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (t.closest("#open-scan") || t.closest("[data-scan]")) { openScan(); return; }
    if (t.closest("#scan-close") || t.closest("#scan-scrim") || t.closest("#declined-ok")) { closeScan(); return; }
    var nav = t.closest(".nav__item");
    if (nav) { show(nav.getAttribute("data-view")); return; }
    if (t.closest("#back-to-desk")) { show("checkin"); return; }

    if (t.closest("[data-close-import]") || t.closest("#import-scrim")) { closeImport(); return; }
    var prev = t.closest("[data-preview]");
    if (prev) { showPreview(prev.getAttribute("data-preview")); return; }
    var dl = t.closest("[data-download]");
    if (dl) {
      var kind = dl.getAttribute("data-download"), f = exportFiles();
      if (kind === "fhir") window.FabricExport.download(window.FabricExport.fileBase() + ".fhir.json", f.fhir, "application/fhir+json");
      else window.FabricExport.download(window.FabricExport.fileBase() + ".ccda.xml", f.ccda, "application/xml");
      markImported("Downloaded. Upload it in your records system.");
      return;
    }
    if (t.closest("#send-direct")) {
      closeImport();
      markImported("Sent to your chart inbox for a clinician to confirm (simulated).");
      return;
    }

    var send = t.closest("[data-send]");
    if (send) {
      var q = requests[+send.getAttribute("data-send")];
      q.sent = true; renderRequests();
      toast("Sent to " + q.to);
      return;
    }

    var act = t.closest("[data-action]");
    if (!act) return;
    var a = act.getAttribute("data-action");
    if (a === "fix-insurance") {
      current.insuranceFixed = true; renderPacket(); bump("issuesCaught", 1);
      toast("Member ID updated in your records");
    } else if (a === "pdf") {
      window.print();
    } else if (a === "import") {
      openImport();
    } else if (a === "record") {
      openVisit();
    } else if (a === "complete") {
      var row = schedule.filter(function (r) { return r.fabric; })[0];
      row.status = "done"; row.via = "fabric";
      renderSchedule(); show("checkin");
      bump("fabricCheckins", 1);
      if (current.keys.indexOf("records") !== -1) bump("outsideRecords", D.records.length);
      toast(D.patient.name + " is checked in");
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (!$("#visit-modal").hidden) closeVisit();
    else if (!$("#import-modal").hidden) closeImport();
    else if (!$("#scan-modal").hidden) closeScan();
  });

  // ---------- Visit recording: consent, record, AI draft, clinician review, send ----------
  // Made-up conversation for demos (no real patient).
  function sampleConversation(first) {
    return [
      "Doctor: Hi " + first + ", I'm Dr. Alvarez. What brings you in today?",
      "Patient: I just moved here for school, so I need a new primary care doctor. And my asthma has been acting up when I run.",
      "Doctor: How often are you getting wheezy?",
      "Patient: Maybe two or three times a week, usually about ten minutes into a run. It goes away after I stop.",
      "Doctor: Any night-time coughing or waking up short of breath?",
      "Patient: No, just with exercise.",
      "Doctor: Are you still using the albuterol inhaler?",
      "Patient: Only after it starts. I also take cetirizine every day for allergies.",
      "Doctor: Your lungs sound clear today and your oxygen is 98 percent. This sounds like exercise-induced symptoms on top of your mild asthma.",
      "Doctor: Let's have you take two puffs of albuterol about fifteen minutes before you run, instead of waiting until you're wheezy. Keep taking the cetirizine.",
      "Doctor: I'd also like a breathing test, a spirometry, here in the clinic in the next couple of weeks.",
      "Patient: Okay. Do I need anything for the cholesterol thing from my last blood test?",
      "Doctor: Your earlier doctor already ordered a repeat lipid panel for January, so keep that appointment. No medicine for that now.",
      "Doctor: If you need the inhaler more than twice a week outside of exercise, or it's not helping, call us sooner. Otherwise let's follow up in three months.",
      "Patient: Sounds good, thanks."
    ].join("\n");
  }
  // Hand-written for the offline demo only, shown with a label saying so (the offline demo can't reach Claude).
  function sampleSummary() {
    return {
      visitReason: "New patient visit and exercise-related asthma",
      patientSummary: "You came in to start care with us and because your asthma flares up when you run. Your lungs sounded clear and your oxygen level was normal. Dr. Alvarez thinks the wheezing is triggered by exercise. Using your inhaler before you run should help.",
      nextSteps: ["Take 2 puffs of albuterol about 15 minutes before running.", "Keep taking cetirizine every day.", "Book a breathing test (spirometry) at the clinic in the next 2 weeks.", "Keep your cholesterol blood test in January."],
      medications: ["Albuterol: now 2 puffs 15 minutes before exercise", "Cetirizine: continue daily"],
      testsOrdered: ["Spirometry (breathing test)"],
      followUp: "In 3 months, or sooner if you need your inhaler more than twice a week outside of exercise.",
      soap: null, checkWithClinician: []
    };
  }

  var visit = { consentAt: null, sample: false, rec: null, recording: false, startedAt: 0, elapsed: 0, timer: null, draft: null };
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function visitStep(name) {
    ["consent", "record", "review", "busy"].forEach(function (s) { $("#visit-" + s).hidden = s !== name; });
  }
  function openVisit() {
    var first = D.patient.name.split(" ")[0];
    $$("[data-visit-first]").forEach(function (el) { el.textContent = first; });
    $$("[data-visit-name]").forEach(function (el) { el.textContent = D.patient.name; });
    $("#consent-patient").checked = false; $("#consent-room").checked = false;
    $("#consent-error").hidden = true;
    $("#transcript").value = ""; $("#rec-note").textContent = "";
    visit.consentAt = null; visit.sample = false; visit.draft = null; visit.elapsed = 0;
    visitStep("consent");
    $("#visit-scrim").hidden = false; $("#visit-modal").hidden = false;
  }
  function closeVisit() {
    stopListening();
    $("#visit-scrim").hidden = true; $("#visit-modal").hidden = true;
  }

  // Timer and speech-to-text. Chrome and Safari turn speech into text in the browser's speech service;
  // elsewhere, type notes or use the sample conversation.
  function tick() {
    var s = Math.floor((visit.elapsed + (visit.recording ? Date.now() - visit.startedAt : 0)) / 1000);
    $("#rec-time").textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }
  function startListening() {
    visit.recording = true; visit.startedAt = Date.now();
    $(".rec-bar").classList.remove("is-paused"); $("#rec-state").textContent = "Recording";
    $("#pause-recording").textContent = "Pause";
    clearInterval(visit.timer); visit.timer = setInterval(tick, 500); tick();
    if (!SR) { $("#rec-note").textContent = "This browser can’t turn speech into text. Type notes above, or use the sample conversation."; return; }
    var rec = new SR();
    rec.continuous = true; rec.interimResults = true; rec.lang = "en-US";
    rec.onresult = function (e) {
      var interim = "";
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var txt = e.results[i][0].transcript.trim();
        if (e.results[i].isFinal) { var box = $("#transcript"); box.value += (box.value ? "\n" : "") + txt; box.scrollTop = box.scrollHeight; }
        else interim += txt + " ";
      }
      $("#rec-note").textContent = interim ? "Hearing: " + interim : "";
    };
    rec.onerror = function (e) {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        visit.rec = null; stopListening();
        $(".rec-bar").classList.add("is-paused"); $("#rec-state").textContent = "Not recording";
        $("#pause-recording").textContent = "Try again";
        $("#rec-note").textContent = "The microphone is blocked. Allow it in the browser, or type notes and use the sample conversation.";
      }
    };
    rec.onend = function () { if (visit.recording && visit.rec === rec) { try { rec.start(); } catch (err) { /* already running */ } } };
    visit.rec = rec;
    try { rec.start(); } catch (err) { /* ignore */ }
  }
  function stopListening() {
    if (visit.recording) visit.elapsed += Date.now() - visit.startedAt;
    visit.recording = false;
    clearInterval(visit.timer); tick();
    if (visit.rec) { var r = visit.rec; visit.rec = null; try { r.stop(); } catch (err) { /* ignore */ } }
  }

  $("#start-recording").addEventListener("click", function () {
    var err = $("#consent-error");
    if (!$("#consent-patient").checked) { err.textContent = "Only record if the patient agrees."; err.hidden = false; return; }
    if (!$("#consent-room").checked) { err.textContent = "Tell anyone else in the room first, then tick the second box."; err.hidden = false; return; }
    if (!$("#visit-clinician").value.trim()) { err.textContent = "Enter the clinician’s name."; err.hidden = false; return; }
    visit.consentAt = new Date().toISOString();
    $("#rec-consent").textContent = D.patient.name.split(" ")[0] + " agreed at " +
      new Date(visit.consentAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    visitStep("record");
    startListening();
  });
  $("#pause-recording").addEventListener("click", function () {
    if (visit.recording) {
      stopListening();
      $(".rec-bar").classList.add("is-paused"); $("#rec-state").textContent = "Paused"; this.textContent = "Resume";
    } else startListening();
  });
  $("#sample-visit").addEventListener("click", function () {
    visit.sample = true;
    $("#transcript").value = sampleConversation(D.patient.name.split(" ")[0]);
  });

  function lines(v) { return String(v || "").split("\n").map(function (s) { return s.trim(); }).filter(Boolean); }
  function medLine(m) {
    if (typeof m === "string") return m;
    var verb = { start: "Start", stop: "Stop", change: "Change", "continue": "Continue" }[m.change] || "";
    return (verb ? verb + " " : "") + m.name + (m.instructions ? ": " + m.instructions : "");
  }
  function fillReview(d, kicker, error) {
    visit.draft = d || {};
    d = visit.draft;
    $("#review-kicker").textContent = kicker;
    var e = $("#review-error"); e.textContent = error || ""; e.hidden = !error;
    $("#r-reason").value = d.visitReason || "";
    $("#r-summary").value = d.patientSummary || "";
    $("#r-next").value = (d.nextSteps || []).join("\n");
    $("#r-meds").value = (d.medications || []).map(medLine).join("\n");
    $("#r-tests").value = (d.testsOrdered || []).join("\n");
    $("#r-follow").value = d.followUp || "";
    var s = d.soap;
    $("#r-soap-wrap").hidden = !s;
    $("#r-soap").textContent = s ? "S: " + s.subjective + "\n\nO: " + s.objective + "\n\nA: " + s.assessment + "\n\nP: " + s.plan : "";
    var check = d.checkWithClinician || [];
    $("#review-check").hidden = !check.length;
    $("#review-check-list").innerHTML = check.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("");
    $("#r-reviewed").checked = false;
    visitStep("review");
  }

  $("#stop-recording").addEventListener("click", function () {
    stopListening();
    var transcript = $("#transcript").value.trim();
    if (transcript.length < 40) { $("#rec-note").textContent = "There isn’t enough in the transcript yet to summarize."; return; }
    visitStep("busy");
    Api.summarizeVisit({
      requestId: current.requestId, transcript: transcript, patientFirstName: D.patient.name.split(" ")[0],
      clinician: $("#visit-clinician").value.trim(), clinic: CLINIC
    }).then(function (r) {
      fillReview(Object.assign({ aiDrafted: true, aiModel: r.model }, r.summary), "AI draft. Check it before you send it.");
    }).catch(function (err) {
      if (visit.sample && err.aiOff) {
        fillReview(sampleSummary(), "Sample summary, written by hand for the demo (AI summaries aren’t turned on here yet).");
      } else {
        fillReview({}, "Write the summary", err.message);
      }
    });
  });

  $("#send-note").addEventListener("click", function () {
    var e = $("#review-error"), btn = this;
    var summary = $("#r-summary").value.trim();
    if (!summary) { e.textContent = "Write what the patient should see first."; e.hidden = false; return; }
    if (!$("#r-reviewed").checked) { e.textContent = "Tick the box once you’ve checked the summary."; e.hidden = false; return; }
    var d = visit.draft || {};
    var note = {
      visitReason: $("#r-reason").value.trim(), patientSummary: summary,
      nextSteps: lines($("#r-next").value), medications: lines($("#r-meds").value),
      testsOrdered: lines($("#r-tests").value), followUp: $("#r-follow").value.trim(),
      soap: d.soap || null, diagnoses: d.diagnoses || [],
      aiDrafted: !!d.aiDrafted, aiModel: d.aiModel || null, reviewedAt: new Date().toISOString()
    };
    btn.disabled = true;
    Api.saveVisitNote({ requestId: current.requestId, clinician: $("#visit-clinician").value.trim(), consentAt: visit.consentAt, note: note })
      .then(function () {
        sentSummaries.unshift({ patient: D.patient.name, clinician: $("#visit-clinician").value.trim(), reason: note.visitReason,
          at: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) });
        btn.disabled = false; closeVisit();
        toast("Visit summary sent to " + D.patient.name.split(" ")[0] + "’s timeline");
      })
      .catch(function (err) { btn.disabled = false; e.textContent = err.message; e.hidden = false; });
  });
  $("#visit-modal").addEventListener("click", function (e) { if (e.target.closest("[data-close-visit]")) closeVisit(); });

  // ---------- Init ----------
  $("#today").textContent = new Date().toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
  renderStats(); renderSchedule(); renderRequests();

  // ---------- Staff sign-in (cloud mode) ----------
  function joined(c) {
    clinicId = c.id; CLINIC = c.name;
    $("#clinic-name").textContent = c.name;
    $("#gate-scrim").hidden = true; $("#gate").hidden = true;
  }
  function gate(msg) {
    $("#gate-scrim").hidden = false; $("#gate").hidden = false;
    var err = $("#gate-error"); err.textContent = msg || ""; err.hidden = !msg;
    setTimeout(function () { $("#gate-email").focus(); }, 50);
  }
  function gateSubmit(signUp) {
    var email = $("#gate-email").value.trim(), pw = $("#gate-pw").value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return gate("Enter a valid email address.");
    if (pw.length < 8) return gate("Password must be at least 8 characters.");
    $$("#gate button").forEach(function (b) { b.disabled = true; });
    var run = signUp
      ? Api.signUp({ name: "Front Desk", dob: null, email: email, password: pw }).then(function (r) {
          if (r.needsConfirm) throw new Error("Check your email to confirm, then sign in.");
        })
      : Api.signIn(email, pw);
    run.then(function () { return Api.joinClinic(); }).then(joined)
      .catch(function (err) { gate(err.message); })
      .then(function () { $$("#gate button").forEach(function (b) { b.disabled = false; }); });
  }
  $("#gate-form").addEventListener("submit", function (e) { e.preventDefault(); gateSubmit(false); });
  $("#gate-signup").addEventListener("click", function () { gateSubmit(true); });
  $("#staff-signout").addEventListener("click", function () {
    if (Api.mode !== "cloud") { toast("This is the offline demo, so there’s no account to log out of."); return; }
    Api.signOut().then(function () { location.reload(); });
  });

  Api.ready.then(function () {
    if (Api.mode === "cloud" && !Api.signedIn()) return gate();
    return Api.joinClinic().then(joined);
  }).catch(function (err) { gate(err.message); });
})();
