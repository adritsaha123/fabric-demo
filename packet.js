/* Renders the patient packet a clinic sees after the patient approves.
   Used by the free clinic view (view.html) and the paid portal (clinic.html). */
(function () {
  "use strict";
  var D = window.FABRIC_DATA;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function age(dob) {
    var p = dob.split("/"), b = new Date(+p[2], +p[0] - 1, +p[1]), n = new Date();
    var a = n.getFullYear() - b.getFullYear();
    if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
    return a;
  }
  function time(d) { return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  function list(items, left, right) {
    return '<ul class="list">' + items.map(function (i) {
      return "<li><span>" + esc(left(i)) + "</span><span>" + esc(right(i)) + "</span></li>";
    }).join("") + "</ul>";
  }
  // One row of the packet: section name on the left, contents on the right.
  function sec(key, keys, title, inner, note, cls) {
    if (keys.indexOf(key) === -1) {
      return '<section class="sec is-locked"><div class="sec__name"><h3 class="label">' + esc(title) +
        '</h3></div><div class="sec__body">Not shared by the patient.</div></section>';
    }
    return '<section class="sec ' + (cls || "") + '"><div class="sec__name"><h3 class="label">' + esc(title) + "</h3>" +
      (note ? '<p class="small">' + note + "</p>" : "") + '</div><div class="sec__body">' + inner + "</div></section>";
  }

  function render(opts) {
    // In cloud mode the server sends only shared sections; fill the rest with empties.
    ["allergies", "medications", "conditions", "immunizations", "records"].forEach(function (k) { if (!D[k]) D[k] = []; });
    if (!D.intake) D.intake = {};
    if (!D.insurance) D.insurance = {};
    var keys = opts.keys, pro = !!opts.pro, p = D.patient, ins = D.insurance;
    var sharedAt = opts.sharedAt || new Date();
    var expires = opts.expires || new Date(sharedAt.getTime() + 24 * 3600 * 1000);
    var h = [];
    var endDay = expires.toLocaleDateString([], { month: "short", day: "numeric" });

    // Header
    h.push(
      '<header class="pkt-head">' +
        '<h1 class="pkt-head__name">' + esc(p.name) + "</h1>" +
        '<p class="pkt-head__meta">' + [p.dob ? "DOB " + esc(p.dob) + " (" + age(p.dob) + ")" : "", esc(p.sex), esc(D.fabricId)]
          .filter(Boolean).join("  ·  ") + "</p>" +
        '<p class="pkt-head__access"><strong>Shared by the patient at ' + time(sharedAt) + "</strong>" +
          "You can see this until " + endDay + ", " + time(expires) + "</p>" +
      "</header>"
    );

    // Things the front desk should act on first
    var alerts = [];
    if (keys.indexOf("allergies") !== -1 && D.allergies.length) {
      alerts.push('<div class="alert alert--danger"><p class="alert__text body"><strong>Allergy:</strong> ' +
        D.allergies.map(function (a) { return esc(a.name) + " (" + esc(a.reaction.toLowerCase()) + ")"; }).join(", ") + "</p></div>");
    }
    if (keys.indexOf("insurance") !== -1 && pro) {
      alerts.push(opts.insuranceFixed
        ? '<div class="alert alert--ok"><p class="alert__text body">Member ID updated to <code>' + esc(ins.memberId) + "</code>.</p></div>"
        : '<div class="alert alert--warn"><p class="alert__text body"><strong>The member ID you have on file is old.</strong> Yours: <code>' +
          esc(ins.onFileMemberId) + "</code>. Current: <code>" + esc(ins.memberId) +
          '</code>. A claim sent with the old one would probably be denied.</p><button class="btn btn--primary btn--sm" type="button" data-action="fix-insurance">Use the new ID</button></div>');
    }
    if (!pro) {
      alerts.push('<div class="alert"><p class="alert__text small">This is the free view. On the paid plan it imports straight into your records system and checks the insurance. ' +
        '<a class="link" href="clinic.html">See the clinic portal</a></p></div>');
    }
    if (alerts.length) h.push('<div class="alerts">' + alerts.join("") + "</div>");

    // The record itself, one section per row
    var g = [];
    g.push(sec("allergies", keys, "Allergies",
      list(D.allergies, function (a) { return a.name; }, function (a) { return a.reaction + ", " + a.severity.toLowerCase(); }), "", "sec--alert"));
    g.push(sec("medications", keys, "Medications",
      list(D.medications, function (m) { return m.name; }, function (m) { return m.sig; })));
    g.push(sec("conditions", keys, "Conditions",
      list(D.conditions, function (c) { return c.name; }, function (c) { return "since " + c.since; })));
    g.push(sec("insurance", keys, "Insurance",
      '<dl class="kv ins-kv"><dt>Payer</dt><dd>' + esc(ins.payer) + " (" + esc(ins.plan) + ")</dd>" +
        "<dt>Member</dt><dd>" + esc(ins.subscriber) + "</dd>" +
        '<dt>Member ID</dt><dd class="mono">' + esc(ins.memberId) + "</dd>" +
        '<dt>Group</dt><dd class="mono">' + esc(ins.group) + "</dd>" +
        "<dt>Copay</dt><dd>" + esc(ins.copay) + "</dd></dl>",
      pro ? "Coverage checked just now" : "Not checked in the free view"));
    g.push(sec("intake", keys, "Intake form",
      '<dl class="kv"><dt>Reason for visit</dt><dd>' + esc(D.intake.reason) + "</dd>" +
      "<dt>Symptoms</dt><dd>" + esc(D.intake.symptoms) + "</dd>" +
      "<dt>Address</dt><dd>" + esc(D.patient.address) + "</dd>" +
      "<dt>Phone</dt><dd>" + esc(D.patient.phone) + "</dd>" +
      "<dt>Pharmacy</dt><dd>" + esc(D.intake.pharmacy) + "</dd>" +
      "<dt>Consent to treat</dt><dd>" + (D.intake.consentSigned ? "Signed in Fabric" : "Not signed") + "</dd></dl>",
      "Filled in by the patient"));
    g.push(sec("immunizations", keys, "Immunizations",
      list(D.immunizations, function (i) { return i.name; }, function (i) { return i.date; })));
    g.push(sec("records", keys, "Visits & outside records",
      D.records.map(function (r) {
        return '<details class="rec"><summary><span class="rec__date">' + esc(r.date) + '</span><span><span class="title">' + esc(r.title) +
          '</span> <span class="small muted">' + esc(r.clinic) + '</span></span><span class="tag label">' + esc(r.type) + "</span></summary>" +
          '<div class="rec__body body">' + esc(r.summary) + '<p class="small muted">' + esc(r.provider) + ", " + esc(r.location) + "</p></div></details>";
      }).join(""),
      D.records.length + " from " + uniq(D.records.map(function (r) { return r.clinic; })).length + " providers"));
    h.push('<div class="doc">' + g.join("") + "</div>");
    return h.join("");
  }
  function uniq(a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); }

  // Open every record when printing so the PDF has the full history.
  window.addEventListener("beforeprint", function () {
    Array.prototype.forEach.call(document.querySelectorAll("details.rec"), function (d) { d.open = true; });
  });

  window.FabricPacket = { render: render, esc: esc };
})();
