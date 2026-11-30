/* SMART on FHIR connector: lets a patient sign in to a provider's patient portal and pull a copy of their records.
   Standalone patient launch with PKCE, as a public client: no secret, and the access token never leaves this browser.
   Pointed at the SMART Health IT sandbox, which only holds synthetic (made-up) patients. */
(function () {
  "use strict";

  var SANDBOX = {
    id: "smart-sandbox",
    name: "SMART Health IT sandbox",
    // Launcher URL for a patient standalone launch (settings are encoded in the /sim/ segment; generated at launch.smarthealthit.org)
    iss: "https://launch.smarthealthit.org/v/r4/sim/WzMsIiIsIiIsIkFVVE8iLDAsMCwwLCIiLCIiLCIiLCIiLCIiLCIiLCIiLDAsMSwiIl0/fhir",
    clientId: "fabric-demo"
  };
  var SCOPE = "launch/patient patient/*.read";
  var KEY = "fabric-smart-auth";

  function redirectUri() { return location.origin + location.pathname; }
  function b64url(bytes) {
    var s = ""; bytes = new Uint8Array(bytes);
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function random(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); }
  function json(url, opts) {
    return fetch(url, opts).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error("The portal answered " + r.status + ". " + t.slice(0, 160)); });
      return r.json();
    });
  }
  function config(iss) { return json(iss.replace(/\/$/, "") + "/.well-known/smart-configuration"); }

  // Step 1: send the person to the portal's sign-in and consent screen.
  function authorize(source, returnHash) {
    source = source || SANDBOX;
    var verifier = random(48), state = random(16);
    return Promise.all([config(source.iss), crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))])
      .then(function (r) {
        var conf = r[0];
        sessionStorage.setItem(KEY, JSON.stringify({
          state: state, verifier: verifier, source: source, tokenUrl: conf.token_endpoint, returnHash: returnHash || "#timeline"
        }));
        var q = new URLSearchParams({
          response_type: "code", client_id: source.clientId, redirect_uri: redirectUri(), scope: SCOPE,
          state: state, aud: source.iss, code_challenge: b64url(r[1]), code_challenge_method: "S256"
        });
        location.assign(conf.authorization_endpoint + "?" + q.toString());
      });
  }

  // Is this page load the portal sending the person back?
  function pending() {
    var p = new URLSearchParams(location.search);
    if (!p.get("state")) return null;
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) { /* ignore */ }
    if (!saved || saved.state !== p.get("state")) return null;
    return { code: p.get("code"), error: p.get("error_description") || p.get("error"), saved: saved };
  }
  function clearUrl(hash) {
    sessionStorage.removeItem(KEY);
    history.replaceState(null, "", location.pathname + (hash || ""));
  }

  // Step 2: trade the code for a token, then read the records.
  function finish(cb) {
    if (cb.error) return Promise.reject(new Error("The portal didn’t share your records: " + cb.error));
    var s = cb.saved;
    var body = new URLSearchParams({
      grant_type: "authorization_code", code: cb.code, redirect_uri: redirectUri(),
      client_id: s.source.clientId, code_verifier: s.verifier
    });
    return json(s.tokenUrl, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body })
      .then(function (tok) {
        if (!tok.patient) throw new Error("The portal didn’t say which patient you are.");
        return pull(s.source, tok.access_token, tok.patient);
      });
  }

  function pull(source, token, pid) {
    var base = source.iss.replace(/\/$/, "") + "/";
    function get(path) {
      return json(base + path, { headers: { Authorization: "Bearer " + token, Accept: "application/fhir+json" } })
        .then(function (b) { return path.indexOf("?") === -1 ? b : (b.entry || []).map(function (e) { return e.resource; }); })
        .catch(function () { return []; }); // a resource type the server doesn't have shouldn't stop the import
    }
    var p = "patient=" + encodeURIComponent(pid);
    return Promise.all([
      get("Patient/" + encodeURIComponent(pid)),
      get("Encounter?" + p + "&_sort=-date&_count=30&_include=Encounter:service-provider&_include=Encounter:participant&_include=Encounter:location"),
      get("DiagnosticReport?" + p + "&category=LAB&_sort=-date&_count=15"),
      get("Immunization?" + p + "&_sort=-date&_count=30"),
      get("Condition?" + p + "&_count=100"),
      get("AllergyIntolerance?" + p + "&_count=50"),
      get("MedicationRequest?" + p + "&status=active&_count=50"),
      get("Appointment?" + p + "&date=ge" + new Date().toISOString().slice(0, 10) + "&_count=20")
    ]).then(function (r) { return toFabric(source, r); });
  }

  // ---------- FHIR -> Fabric ----------
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function day(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return iso.length <= 7 ? MON[d.getUTCMonth()] + " " + d.getUTCFullYear() : MON[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear();
  }
  function time(iso) {
    if (!iso || iso.length <= 10) return "";
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  function year(iso) { return iso ? String(iso).slice(0, 4) : ""; }
  function text(cc) {
    if (!cc) return "";
    if (Array.isArray(cc)) cc = cc[0];
    if (!cc) return "";
    return cc.text || (cc.coding && cc.coding[0] && (cc.coding[0].display || cc.coding[0].code)) || "";
  }
  function clean(s) { return String(s || "").replace(/\s*\((procedure|finding|disorder|situation|regime\/therapy|observable entity)\)$/i, ""); }
  function title(s) { s = clean(s).replace(/^['"]+|['"]+$/g, ""); return s.charAt(0).toUpperCase() + s.slice(1); }
  // "NORTH SHORE MEDICAL CENTER -" -> "North Shore Medical Center"
  function place(s) {
    s = String(s || "").replace(/[\s,-]+$/, "");
    if (s && s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
    return s;
  }
  function uniqBy(list, key) {
    var seen = {};
    return list.filter(function (x) { var k = key(x); if (seen[k]) return false; seen[k] = 1; return true; });
  }

  // Names of the doctors, clinics and places that visits point to (sent alongside via _include).
  function nameOf(res) {
    if (res.resourceType === "Practitioner") {
      var n = (res.name || [])[0] || {};
      return [(n.prefix || []).join(" "), (n.given || []).join(" "), n.family].filter(Boolean).join(" ").replace(/\d+/g, "");
    }
    return res.name || "";
  }
  function toFabric(source, r) {
    var patient = r[0] || {}, src = source.id, records = [], names = {};
    var encounters = r[1].filter(function (x) {
      if (x.resourceType === "Encounter") return true;
      names[x.resourceType + "/" + x.id] = place(nameOf(x));
      return false;
    });
    function ref(o) { return o ? place(o.display || names[o.reference] || "") : ""; }
    var encOrg = {};
    var nm = (patient.name || [])[0] || {};
    var who = [(nm.given || []).join(" "), nm.family].filter(Boolean).join(" ").replace(/\d+/g, "");

    encounters.forEach(function (e) {
      var start = e.period && e.period.start;
      if (!start) return;
      var doc = ref(e.participant && e.participant[0] && e.participant[0].individual);
      var place = ref(e.location && e.location[0] && e.location[0].location);
      var org = ref(e.serviceProvider) || place || source.name;
      var reason = text(e.reasonCode);
      encOrg["Encounter/" + e.id] = org;
      records.push({
        id: src + "-enc-" + e.id, date: day(start), time: time(start),
        title: title((text(e.type) || (e.class && e.class.display) || "Visit").replace(/^encounter for\s+/i, "")),
        type: "VISIT", provider: doc || org, providerShort: doc || "", clinic: org, location: place || org, src: src,
        summary: reason ? "Reason: " + clean(reason) + "." : "Visit record from " + source.name + "."
      });
    });
    r[2].forEach(function (d) {
      var when = d.effectiveDateTime || d.issued;
      if (!when) return;
      var n = (d.result || []).length, lab = (d.performer && d.performer[0] && d.performer[0].display) || source.name;
      records.push({
        id: src + "-lab-" + d.id, date: day(when), time: time(when), title: title(text(d.code) || "Lab report"),
        type: "LAB RESULT", provider: lab, providerShort: "", clinic: lab, location: lab, src: src,
        summary: d.conclusion || (n ? n + " result" + (n === 1 ? "" : "s") + " in this report." : "Lab report.")
      });
    });
    var shots = r[3].filter(function (i) { return i.status !== "entered-in-error" && i.occurrenceDateTime; });
    shots.slice(0, 12).forEach(function (i) {
      var where = ref(i.location) || (i.encounter && encOrg[i.encounter.reference]) || source.name;
      records.push({
        id: src + "-imm-" + i.id, date: day(i.occurrenceDateTime), time: time(i.occurrenceDateTime), title: clean(text(i.vaccineCode)) || "Vaccine",
        type: "IMMUNIZATION", provider: where, providerShort: "", clinic: where, location: where, src: src,
        summary: "Vaccine given: " + clean(text(i.vaccineCode)) + "."
      });
    });
    r[7].forEach(function (a) {
      if (!a.start || a.status === "cancelled") return;
      var actor = (a.participant || []).map(function (x) { return x.actor && x.actor.display; }).filter(Boolean);
      records.push({
        id: src + "-appt-" + a.id, date: day(a.start), time: time(a.start), title: title(a.description || text(a.serviceType) || "Appointment"),
        type: "APPOINTMENT", provider: actor[0] || source.name, providerShort: actor[0] || "", clinic: actor[1] || source.name,
        location: actor[1] || source.name, src: src, summary: a.comment || "Booked through " + source.name + "."
      });
    });

    var active = function (c) { return !c.clinicalStatus || /active|recurrence|relapse/.test(text(c.clinicalStatus) || (c.clinicalStatus.coding || [{}])[0].code); };
    return {
      src: src,
      source: { id: src, name: source.name, patient: who, at: new Date().toISOString() },
      records: uniqBy(records, function (x) { return x.id; }),
      conditions: uniqBy(r[4].filter(active).map(function (c) {
        return { name: title(text(c.code)), since: year(c.onsetDateTime || c.recordedDate), src: src };
      }), function (x) { return x.name; }),
      allergies: r[5].map(function (a) {
        var rx = a.reaction && a.reaction[0];
        return { name: title(text(a.code)), reaction: rx ? clean(text(rx.manifestation)) : "", severity: (rx && rx.severity) || a.criticality || "", src: src };
      }),
      medications: uniqBy(r[6].map(function (m) {
        return { name: text(m.medicationCodeableConcept) || (m.medicationReference && m.medicationReference.display) || "Medication",
                 sig: (m.dosageInstruction && m.dosageInstruction[0] && m.dosageInstruction[0].text) || "", since: year(m.authoredOn), src: src };
      }), function (x) { return x.name; }),
      immunizations: uniqBy(shots.map(function (i) {
        return { name: clean(text(i.vaccineCode)), date: day(i.occurrenceDateTime), src: src };
      }), function (x) { return x.name; })
    };
  }

  window.FabricSmart = { sandbox: SANDBOX, authorize: authorize, pending: pending, finish: finish, clearUrl: clearUrl, toFabric: toFabric };
})();
