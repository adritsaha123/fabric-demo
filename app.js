(function () {
  "use strict";
  var Api = window.FabricApi, D = window.FABRIC_DATA;
  var APP_SCREENS = ["home", "timeline", "profile", "qr"];
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // ---------- Helpers ----------
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function when(d) {
    var mins = Math.round((Date.now() - d) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return mins + " min ago";
    if (mins < 1440) return Math.round(mins / 60) + " h ago";
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  }
  function until(d) {
    var h = Math.max(0, Math.round((d - Date.now()) / 3600000));
    return h < 1 ? "Ends within the hour" : "Ends in " + h + " h";
  }

  var toastTimer;
  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg;
    t.hidden = false;
    t.style.animation = "none"; void t.offsetWidth; t.style.animation = "";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function busy(btn, label) {
    var old = btn.textContent;
    btn.disabled = true; btn.textContent = label;
    return function () { btn.disabled = false; btn.textContent = old; };
  }

  // ---------- Session ----------
  var loaded = false, stopWatching = null;
  function signedIn() { return Api.signedIn() && loaded; }
  function afterSignIn() {
    return Api.loadMyData().then(function (data) {
      window.FabricData.load(data);
      loaded = true;
      qrFor = {};
      if (!stopWatching) stopWatching = Api.watchRequests(onRequest);
    });
  }
  function signOut() {
    if (stopWatching) { stopWatching(); stopWatching = null; }
    loaded = false;
    return Api.signOut();
  }

  // ---------- Binding ----------
  function bindUser() {
    if (!D.patient) return;
    var parts = D.patient.name.trim().split(/\s+/), first = parts[0], rest = parts.slice(1).join(" ");
    var set = function (name, text) { $$('[data-bind="' + name + '"]').forEach(function (el) { el.textContent = text; }); };
    set("firstName", first);
    set("fullName", D.patient.name);
    set("fabricId", D.fabricId);
    set("insurer", D.insurance ? D.insurance.payer : "Not added");
    set("pharmacy", D.intake ? D.intake.pharmacy.split(",")[0] : "Not added");
    $$('[data-bind="fullNameStacked"]').forEach(function (el) {
      el.innerHTML = esc(first) + (rest ? "<br />" + esc(rest) : "");
    });
  }

  var qrFor = {};
  function renderQr(sel) {
    sel = sel || "#qr-code";
    var box = $(sel);
    if (!box || !window.QRCode || qrFor[sel] === D.fabricId) return;
    box.innerHTML = "";
    new window.QRCode(box, { text: D.fabricId, width: 250, height: 250, colorDark: "#31354a", colorLight: "#ffffff",
      correctLevel: window.QRCode.CorrectLevel.M });
    box.removeAttribute("title");
    qrFor[sel] = D.fabricId;
  }

  // ---------- Home ----------
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function byDate(dir) {
    var F = window.FabricData;
    return function (a, b) { return dir * ((F.parseDate(a.date) || 0) - (F.parseDate(b.date) || 0)); };
  }
  function pastRecords() {
    return (D.records || []).filter(function (r) { return !window.FabricData.isUpcoming(r); }).sort(byDate(-1));
  }
  function renderHome() {
    renderQr("#home-qr");
    var F = window.FabricData;
    var up = (D.records || []).filter(F.isUpcoming).sort(byDate(1)).slice(0, 1);
    $("#upcoming").innerHTML = up.length
      ? up.map(function (r) {
          var d = F.parseDate(r.date);
          return '<button type="button" class="up-row" data-record="' + esc(r.id) + '">' +
            '<span class="up-date"><span>' + MON[d.getMonth()] + "</span><b>" + d.getDate() + "</b></span>" +
            '<span class="up-row__text"><span class="title">' + esc(r.title) + '</span><span class="small muted">' +
            esc((r.time ? r.time + " · " : "") + r.clinic) + "</span></span>" +
            '<span class="row__go">→</span></button>';
        }).join("")
      : '<p class="small muted" style="padding:12px 0">Nothing booked.</p>';
    $("#doc-count").textContent = pastRecords().length;
    $("#med-count").textContent = (D.medications || []).length;
  }
  function documentsSheet() {
    var docs = pastRecords();
    return sheetHead("Records", docs.length + " on file") +
      (docs.length ? '<div class="rows">' + docs.map(function (r) {
        return '<button type="button" class="row row--link doc-row" data-record="' + esc(r.id) + '"><span class="access__who"><span>' +
          esc(r.title) + '</span><span class="small muted">' + esc(r.clinic) + '</span></span><span class="access__when">' +
          esc(r.date) + "</span></button>";
      }).join("") + "</div>" : '<p class="body muted">No records yet. Upload one from Home, or connect a portal on the Profile tab.</p>') +
      '<button class="btn btn--light" type="button" data-close>Close</button>';
  }
  function medicationsSheet() {
    var meds = D.medications || [];
    return sheetHead("Active medications", meds.length + " active") +
      (meds.length ? '<div class="rows">' + meds.map(function (m) {
        return '<div class="row"><span class="access__who"><span>' + esc(m.name) + '</span><span class="small muted">' +
          esc(m.sig || "") + '</span></span><span class="access__when">' + esc(m.since ? "Since " + m.since : "") + "</span></div>";
      }).join("") + "</div>" : '<p class="body muted">No active medications.</p>') +
      '<button class="btn btn--light" type="button" data-close>Close</button>';
  }
  // Upload: adds the document to your records. Demo: only its name and date are kept, not the file itself.
  $("#upload-input").addEventListener("change", function () {
    var input = this, file = input.files && input.files[0];
    if (!file) return;
    var now = new Date(), F = window.FabricData;
    var mine = (D.records || []).filter(function (r) { return r.src === "uploads"; });
    var rec = {
      id: "upload-" + now.getTime(), date: MON[now.getMonth()] + " " + now.getDate() + ", " + now.getFullYear(),
      time: now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
      title: file.name.replace(/\.[^.]+$/, "") || "Uploaded record", type: "UPLOADED", provider: "Uploaded by you", providerShort: "",
      clinic: "Uploaded by you", location: "This phone", src: "uploads",
      summary: "You uploaded " + file.name + ". In this demo only the name and date are saved, not the file."
    };
    var imp = { src: "uploads", records: mine.concat([rec]), source: { id: "uploads", name: "Uploaded by you", at: now.toISOString() } };
    Api.saveImport(imp).then(afterSignIn).then(function () {
      input.value = "";
      bindUser(); renderHome();
      toast("Added " + file.name + " to your documents");
    }).catch(function (err) { input.value = ""; toast(err.message); });
  });

  // ---------- Timeline ----------
  var filterQuery = "";
  // ---------- Timeline: oldest at the top, today in the middle, upcoming below, joined by one thread ----------
  var TODAY_FMT = { month: "short", day: "numeric", year: "numeric" };
  function renderTimeline() {
    var list = $("#entries"), F = window.FabricData;
    list.innerHTML = "";
    var q = filterQuery.toLowerCase();
    var items = (D.records || []).filter(function (r) {
      return !q || [r.title, r.provider, r.clinic, r.location, r.type, r.date].join(" ").toLowerCase().indexOf(q) !== -1;
    }).map(function (r) { return { r: r, t: (F.parseDate(r.date) || new Date(0)).getTime() }; })
      .sort(function (a, b) { return a.t - b.t; });
    var filterBar = $(".filter");
    filterBar.hidden = !q;
    $("span", filterBar).textContent = items.length + " result" + (items.length === 1 ? "" : "s") + " for “" + filterQuery + "”";

    if (!items.length) {
      list.classList.remove("thread");
      list.innerHTML = q
        ? '<p class="empty body">Nothing matches that search.</p>'
        : '<p class="empty body">No records yet. Records you import, and visits shared with you, show up here.</p>';
      return;
    }
    list.classList.add("thread");
    var html = "", todayDone = false;
    function todayMark() {
      todayDone = true;
      return '<div class="knot knot--today" id="today"><span class="label">Today</span><span class="mono">' +
        esc(new Date().toLocaleDateString("en-US", TODAY_FMT)) + "</span></div>";
    }
    items.forEach(function (x) {
      var r = x.r, up = F.isUpcoming(r);
      if (up && !todayDone) html += todayMark();
      html += '<button type="button" class="event' + (up ? " event--upcoming" : "") + '" data-record="' + esc(r.id) + '">' +
        '<span class="event__meta"><span class="label event__type">' + esc(up ? "Upcoming · " + r.type : r.type) + "</span>" +
        '<span class="mono">' + esc(r.date) + "</span></span>" +
        '<span class="title">' + esc(r.title) + "</span>" +
        '<span class="small muted">' + esc(r.providerShort ? r.providerShort + ", " + r.clinic : r.clinic) + "</span>" +
        "</button>";
    });
    if (!todayDone) html += todayMark();
    list.innerHTML = html;
  }
  // Put today in the middle of the screen.
  function centerToday() {
    var box = $('[data-screen="timeline"] .content'), mark = $("#today");
    if (!box || !mark) return;
    var top = mark.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTop = Math.max(0, top - box.clientHeight / 2 + mark.offsetHeight / 2);
  }

  // ---------- Profile: who can see your records ----------
  function renderAccess() {
    Api.myAccess().then(function (a) {
      $("#access-active").innerHTML = a.active.length
        ? a.active.map(function (x) {
            return '<div class="row"><span class="access__who"><span>' + esc(x.who) + '</span><span class="small muted">' +
              until(x.expires) + '</span></span><button type="button" class="small access__end" data-end="' + esc(x.kind) +
              '" data-id="' + esc(x.id) + '">End now</button></div>';
          }).join("")
        : '<div class="row"><span class="muted">Only you.</span></div>';
      $("#access-log").innerHTML = a.log.length
        ? a.log.map(function (l) {
            return '<div class="row"><span class="access__who"><span>' + esc(l.who) + '</span><span class="small muted">' +
              esc(l.detail) + '</span></span><span class="access__when">' + when(l.at) + "</span></div>";
          }).join("")
        : '<div class="row"><span class="muted">No one has opened your records.</span></div>';
    }).catch(function () {
      $("#access-active").innerHTML = '<div class="row"><span class="muted">Couldn’t load this right now.</span></div>';
    });
  }

  // ---------- Bottom sheet ----------
  var sheetHideTimer;
  function openSheet(html) {
    clearTimeout(sheetHideTimer);
    $("#sheet-body").innerHTML = html;
    var scrim = $("#scrim"), sheet = $("#sheet");
    scrim.hidden = false; sheet.hidden = false;
    requestAnimationFrame(function () { scrim.classList.add("is-open"); sheet.classList.add("is-open"); });
  }
  function closeSheet() {
    var scrim = $("#scrim"), sheet = $("#sheet");
    if (sheet.hidden) return;
    scrim.classList.remove("is-open"); sheet.classList.remove("is-open");
    sheetHideTimer = setTimeout(function () { scrim.hidden = true; sheet.hidden = true; }, 300);
  }
  function sheetHead(kicker, title) {
    return '<div class="sheet__title"><p class="label sheet__kicker">' + esc(kicker) + '</p><p class="h-m">' + esc(title) + "</p></div>";
  }

  // ---------- Sharing ----------
  function shareChecklist() {
    return '<div class="share-list">' + D.shareItems.map(function (i) {
      return '<label class="share-item"><input type="checkbox" name="share" value="' + i.key + '" checked />' +
        '<span class="checkbox"><img src="assets/icon-check.svg" width="16" height="16" alt="" /></span>' +
        "<span>" + esc(i.label) + "</span></label>";
    }).join("") + "</div>";
  }
  function checkedKeys() {
    return $$('#sheet-body input[name="share"]:checked').map(function (c) { return c.value; });
  }

  var pendingConsent = null;
  function onRequest(ev) {
    if (ev.type === "request") {
      if (!signedIn()) return;
      pendingConsent = ev;
      openSheet(
        sheetHead("Request from the front desk", ev.clinic + " is asking for your records") +
        '<p class="small muted">Untick anything you’d rather keep private. They can see the rest for 24 hours.</p>' +
        shareChecklist() +
        '<div class="sheet__actions"><button class="btn btn--primary" type="button" data-consent="approve">Share ticked sections</button>' +
        '<button class="btn btn--secondary" type="button" data-consent="decline">Share nothing</button></div>'
      );
    } else if (ev.type === "note") {
      if (!signedIn()) return;
      afterSignIn().then(function () {
        bindUser();
        var name = (location.hash || "").replace(/^#/, "");
        if (name === "timeline") { renderTimeline(); centerToday(); }
        toast("New visit summary from " + ev.clinic + ". It’s on your timeline.");
      });
    } else if (ev.type === "gone" && pendingConsent && ev.id === pendingConsent.id) {
      pendingConsent = null;
      closeSheet();
      toast("The clinic withdrew the request");
    }
  }

  function shareLinkSheet() {
    return sheetHead("Share by link", "Send a link to the clinic") +
      '<p class="small muted">It opens in any browser, so the clinic doesn’t need Fabric. It stops working after 24 hours.</p>' +
      shareChecklist() +
      '<div class="sheet__actions"><button class="btn btn--primary" type="button" data-share-link>Create link</button></div>';
  }
  function linkReadySheet(url) {
    return sheetHead("Link ready", "Paste it into an email or text") +
      '<p class="share-url" id="share-url">' + esc(url) + "</p>" +
      '<div class="sheet__actions"><button class="btn btn--primary" type="button" data-copy-link>Copy link</button>' +
      '<a class="btn btn--secondary" href="' + esc(url) + '" target="_blank" rel="noopener">See what the clinic will see</a></div>';
  }

  function recordSheet(r) {
    return sheetHead(r.type, r.title) +
      '<div class="kv small">' +
        '<div class="kv__row"><span>Date</span><span>' + esc(r.date) + ", " + esc(r.time) +
          (window.FabricData.isUpcoming(r) ? " (upcoming)" : "") + "</span></div>" +
        '<div class="kv__row"><span>Provider</span><span>' + esc(r.provider) + "</span></div>" +
        '<div class="kv__row"><span>Location</span><span>' + esc(r.location) + "</span></div>" +
      "</div>" +
      '<p class="body">' + esc(r.summary) + "</p>" + visitNoteHtml(r.visitNote) +
      '<button class="btn btn--light" type="button" data-close>Close</button>';
  }
  // Extra sections for a visit summary the clinic sent after recording the visit.
  function visitNoteHtml(v) {
    if (!v) return "";
    function list(title, items) {
      return items && items.length ? '<div class="note-sec"><p class="label">' + title + '</p><ul class="note-list body">' +
        items.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>" : "";
    }
    var when = v.consentAt ? new Date(v.consentAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
    return list("What to do next", v.nextSteps) + list("Medicines", v.medications) + list("Tests", v.testsOrdered) +
      (v.followUp ? '<div class="note-sec"><p class="label">Follow-up</p><p class="body">' + esc(v.followUp) + "</p></div>" : "") +
      '<p class="small muted note-src">' + (v.aiDrafted ? "Drafted by AI from a recording" : "Written from a recording") +
      (when ? " you agreed to at " + esc(when) : " you agreed to") + ", then checked by " + esc(v.clinician) + ".</p>";
  }

  function transferSheet() {
    var steps = [
      ["done", "Request sent", "Today, to the Brown Health records office"],
      ["current", "Brown Health is reviewing it", "This will take a couple of minutes"],
      ["todo", "Delivered to RI Hospital", "You’ll get a notification"]
    ];
    return sheetHead("Records transfer", "Brown Health → RI Hospital") +
      '<div class="steps">' + steps.map(function (s, i) {
        return '<div class="step step--' + s[0] + '"><span class="step__n">0' + (i + 1) + "</span>" +
          '<span><p class="title">' + s[1] + '</p><p class="small muted">' + s[2] + "</p></span></div>";
      }).join("") + "</div>" +
      '<button class="btn btn--secondary" type="button" data-toast="Reminder sent to Brown Health">Nudge Brown Health</button>';
  }

  function insuranceSheet() {
    var i = D.insurance;
    if (!i || !i.payer) {
      return sheetHead("Insurance", "No card on file") +
        '<p class="body muted">You said you don’t have insurance when you signed up. If you share this section, the clinic sees there’s no card on file.</p>' +
        '<button class="btn btn--primary" type="button" data-close>Done</button>';
    }
    return sheetHead("Insurance", "Your card") +
      (i.cardImage ? '<img class="ins-card__photo" src="' + esc(i.cardImage) + '" alt="Photo of your insurance card" />' : "") +
      '<div class="ins-card">' +
        '<div class="ins-card__row"><span class="title">' + esc(i.payer) + '</span><span class="label">' + esc(i.plan) + "</span></div>" +
        '<div><p class="label">Member</p><p class="title">' + esc(D.patient.name) + "</p></div>" +
        '<div class="ins-card__row">' +
          '<div><p class="label">Member ID</p><p class="mono">' + esc(i.memberId) + "</p></div>" +
          '<div><p class="label">Group</p><p class="mono">' + esc(i.group) + "</p></div>" +
        "</div>" +
      "</div>" +
      '<button class="btn btn--primary" type="button" data-close>Done</button>';
  }

  function newPasswordSheet() {
    return sheetHead("Account", "Choose a new password") +
      '<form class="form" id="new-password-form" novalidate>' +
        '<label class="field"><span class="label">New password</span><span class="input">' +
          '<input type="password" name="password" placeholder="8 characters or more" autocomplete="new-password" minlength="8" required /></span></label>' +
        '<p class="form__error small" hidden></p>' +
        '<button class="btn btn--primary" type="submit">Save password</button>' +
      "</form>";
  }

  // ---------- Router ----------
  function route() {
    var name = (location.hash || "").replace(/^#/, "") || (signedIn() ? "home" : "opening");
    if (!$('[data-screen="' + name + '"]')) name = "opening";
    if (APP_SCREENS.indexOf(name) !== -1 && !signedIn()) name = "signin";
    if ((name === "signin" || name === "signup" || name === "opening") && signedIn()) name = "home";
    if (location.hash !== "#" + name) history.replaceState(null, "", "#" + name);

    if (!pendingConsent) closeSheet();
    $$(".screen").forEach(function (s) { s.classList.toggle("is-active", s.getAttribute("data-screen") === name); });

    var screen = $('[data-screen="' + name + '"]');
    var tab = screen.getAttribute("data-tab");
    var nav = $("#navbar");
    nav.hidden = !tab;
    $$("a", nav).forEach(function (a) {
      var active = a.getAttribute("data-tab") === tab;
      a.classList.toggle("is-active", active);
      if (active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });

    bindUser();
    if (name === "signup" && !signup) setStep(1);
    if (name === "timeline") renderTimeline();
    if (name === "qr") renderQr();
    if (name === "home") renderHome();
    if (name === "profile") { renderAccess(); renderConnections(); }
    ($(".content", screen) || screen).scrollTop = 0;
    if (name === "timeline") centerToday();
  }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

  // ---------- Forms ----------
  function showError(form, msg, input, isNote) {
    var err = $(".form__error", form);
    err.textContent = msg;
    err.hidden = false;
    err.classList.toggle("form__note", !!isNote);
    $$(".input", form).forEach(function (i) { i.classList.remove("is-invalid"); });
    if (input) { input.closest(".input").classList.add("is-invalid"); input.focus(); }
  }
  function clearError(form) {
    $(".form__error", form).hidden = true;
    $$(".input", form).forEach(function (i) { i.classList.remove("is-invalid"); });
  }

  $("#signin-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, email = f.email.value.trim(), pw = f.password.value;
    if (!EMAIL_RE.test(email)) return showError(f, "Enter a valid email address.", f.email);
    if (!pw) return showError(f, "Enter your password.", f.password);
    clearError(f);
    var done = busy($('button[type="submit"]', f), "Signing in…");
    Api.signIn(email, pw).then(afterSignIn).then(function () { return applyPending(email); }).then(function () {
      done(); f.reset(); go("#home");
    }).catch(function (err) { done(); showError(f, err.message); });
  });

  $("#forgot").addEventListener("click", function () {
    var f = $("#signin-form"), email = f.email.value.trim();
    if (!EMAIL_RE.test(email)) return showError(f, "Type your email above first.", f.email);
    Api.resetPassword(email).then(function () {
      showError(f, Api.mode === "cloud" ? "If there’s an account for that email, we’ve sent a reset link." : "Offline demo: no email gets sent.", null, true);
    }).catch(function (err) { showError(f, err.message); });
  });

  var dobInput = $('#signup-form [name="dob"]');
  dobInput.addEventListener("input", function () {
    var d = dobInput.value.replace(/\D/g, "").slice(0, 8);
    var out = d.slice(0, 2);
    if (d.length > 2) out += " / " + d.slice(2, 4);
    if (d.length > 4) out += " / " + d.slice(4);
    dobInput.value = out;
  });

  // ---------- Sign up: account, then insurance, then records import ----------
  var signup = null; // { account, insurance, photo }
  function setStep(n) {
    $$(".setup-step").forEach(function (el) { el.hidden = +el.getAttribute("data-step") !== n; });
    $("#signup-step").textContent = "Step " + n + " of 3";
    $("#signup-back").setAttribute("href", n === 1 ? "#opening" : "#signup");
    $("#signup-back").setAttribute("data-step-back", n === 1 ? "" : String(n - 1));
    $('[data-screen="signup"]').scrollTop = 0;
  }
  $("#signup-back").addEventListener("click", function (e) {
    var to = +this.getAttribute("data-step-back");
    if (to) { e.preventDefault(); setStep(to); }
  });

  $("#signup-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target;
    var name = f.name.value.trim(), email = f.email.value.trim(), pw = f.password.value;
    var dob = f.dob.value.replace(/\D/g, "");
    var mm = +dob.slice(0, 2), dd = +dob.slice(2, 4), yyyy = +dob.slice(4);
    if (name.split(/\s+/).length < 2) return showError(f, "Enter your first and last name.", f.name);
    if (dob.length !== 8 || mm < 1 || mm > 12 || dd < 1 || dd > 31 || yyyy < 1900 || yyyy > new Date().getFullYear())
      return showError(f, "Enter your date of birth as MM / DD / YYYY.", f.dob);
    if (!EMAIL_RE.test(email)) return showError(f, "Enter a valid email address.", f.email);
    if (pw.length < 8) return showError(f, "Password must be at least 8 characters.", f.password);
    if (!f.terms.checked) return showError(f, "Please agree to the Terms and Privacy Policy.");
    clearError(f);
    var iso = dob.slice(4) + "-" + dob.slice(0, 2) + "-" + dob.slice(2, 4);
    signup = { account: { name: name, dob: iso, email: email, password: pw }, insurance: null, photo: null };
    setStep(2);
  });

  // Insurance photo: shrink to ~640px wide so it fits in the account record.
  var photoInput = $('#insurance-form [name="photo"]');
  photoInput.addEventListener("change", function () {
    var file = photoInput.files && photoInput.files[0];
    if (!file || !signup) return;
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var scale = Math.min(1, 640 / img.naturalWidth), c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      signup.photo = c.toDataURL("image/jpeg", 0.72);
      var prev = $(".card-photo__img");
      prev.src = signup.photo; prev.hidden = false;
      $(".card-photo__empty").hidden = true; $(".card-photo__change").hidden = false;
      $(".card-photo").classList.add("has-photo");
    };
    img.onerror = function () { URL.revokeObjectURL(url); showError($("#insurance-form"), "That file isn’t an image we can read. Try a JPG or PNG."); };
    img.src = url;
  });

  $("#insurance-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, v = function (k) { return f[k].value.trim(); };
    if (!v("payer")) return showError(f, "Enter your insurance company, or tap “I don’t have insurance”.", f.payer);
    if (!v("memberId")) return showError(f, "Enter the member ID from your card.", f.memberId);
    clearError(f);
    signup.insurance = { payer: v("payer"), plan: v("plan"), memberId: v("memberId"), group: v("group"),
                         subscriber: signup.account.name, cardImage: signup.photo || null };
    renderSources(); setStep(3);
  });
  $("#no-insurance").addEventListener("click", function () {
    signup.insurance = null; renderSources(); setStep(3);
  });

  function renderSources() {
    $("#import-sources").innerHTML = window.FabricData.sources.map(function (src) {
      return '<label class="share-item"><input type="checkbox" name="source" value="' + src.id + '" checked />' +
        '<span class="checkbox"><img src="assets/icon-check.svg" width="16" height="16" alt="" /></span>' +
        '<span class="source__text"><span>' + esc(src.name) + '</span><span class="small muted">' + esc(src.detail) + "</span></span>" +
        '<span class="source__status" data-status="' + src.id + '"></span></label>';
    }).join("");
  }
  function countFrom(id) {
    var d = window.FabricData.demo(), n = 0;
    ["allergies", "medications", "conditions", "immunizations", "records"].forEach(function (k) {
      n += d[k].filter(function (x) { return x.src === id; }).length;
    });
    return n;
  }
  // Simulated: each provider answers in turn, quickly, so the person sees what came from where.
  function runImport(ids) {
    return ids.reduce(function (p, id) {
      return p.then(function () {
        var el = $('[data-status="' + id + '"]');
        el.textContent = "Requesting…";
        return new Promise(function (r) { setTimeout(r, 380); }).then(function () {
          var n = countFrom(id);
          el.textContent = n + " item" + (n === 1 ? "" : "s"); el.classList.add("is-done");
        });
      });
    }, Promise.resolve());
  }

  // If the account needs email confirmation, keep the setup on this device until the first sign-in.
  var PENDING = "fabric-pending-setup";
  function readPending(email) {
    try { var p = JSON.parse(localStorage.getItem(PENDING) || "null"); return p && p.email === email ? p.setup : null; }
    catch (e) { return null; }
  }
  function writePending(email, setup) {
    try { localStorage.setItem(PENDING, JSON.stringify(setup ? { email: email, setup: setup } : null)); } catch (e) { /* storage blocked */ }
  }
  function applyPending(email) {
    var setup = readPending(email);
    if (!setup) return Promise.resolve();
    return Api.saveSetup(setup).then(function () { writePending(email, null); return afterSignIn(); });
  }

  function lockImport(on) { $$("#import-form button").forEach(function (b) { b.disabled = on; }); }
  function finishSignup(sources, btn, connect) {
    var a = signup.account, setup = { insurance: signup.insurance, sources: sources };
    var done = busy(btn, sources.length ? "Importing…" : "Creating account…");
    lockImport(true);
    (sources.length ? runImport(sources) : Promise.resolve()).then(function () {
      return Api.signUp({ name: a.name, dob: a.dob, email: a.email, password: a.password });
    }).then(function (r) {
      if (r.needsConfirm) { writePending(a.email, setup); return "confirm"; }
      return afterSignIn().then(function () { return Api.saveSetup(setup); }).then(afterSignIn);
    }).then(function (result) {
      if (connect && result !== "confirm") return window.FabricSmart.authorize(window.FabricSmart.sandbox, "#timeline");
      done(); lockImport(false); resetSignup();
      if (result === "confirm") {
        go("#signin");
        showError($("#signin-form"), "Check your email to confirm your account, then sign in. Your insurance and records get added then." +
          (connect ? " Connect your portal from the Profile tab." : ""), null, true);
        return;
      }
      go(sources.length ? "#timeline" : "#home");
      toast(sources.length ? "Account created. Your records are on the timeline." : "Account created. Your Fabric ID is on the Profile tab.");
    }).catch(function (err) {
      done(); lockImport(false);
      $$(".source__status").forEach(function (el) { el.textContent = ""; el.classList.remove("is-done"); });
      setStep(1); showError($("#signup-form"), err.message);
    });
  }
  function resetSignup() {
    signup = null;
    ["#signup-form", "#insurance-form", "#import-form"].forEach(function (s) { $(s).reset(); clearError($(s)); });
    $(".card-photo").classList.remove("has-photo");
    $(".card-photo__img").hidden = true; $(".card-photo__empty").hidden = false; $(".card-photo__change").hidden = true;
    setStep(1);
  }

  $("#import-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, ids = $$("#import-sources input:checked").map(function (c) { return c.value; });
    if (!ids.length) return showError(f, "Tick at least one place, or tap “Skip for now”.");
    if (!f.consent.checked) return showError(f, "Tick the box to allow the request, or tap “Skip for now”.");
    clearError(f);
    finishSignup(ids, $('button[type="submit"]', f));
  });
  $("#skip-import").addEventListener("click", function () { finishSignup([], this); });
  $("#connect-smart").addEventListener("click", function () {
    var f = $("#import-form");
    if (!f.consent.checked) return showError(f, "Tick the box below to allow the request first.");
    clearError(f);
    finishSignup([], this, true);
  });

  // ---------- Connected records (SMART on FHIR) ----------
  function renderConnections() {
    var c = (D.connections || []).filter(function (x) { return x.id !== "uploads"; });
    $("#connections").innerHTML = c.length
      ? c.map(function (x) {
          var n = (D.records || []).filter(function (r) { return r.src === x.id; }).length;
          return '<div class="row"><span class="access__who"><span>' + esc(x.name) + '</span><span class="small muted">' +
            esc((x.patient ? "As " + x.patient + ". " : "") + n + " records, " + new Date(x.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })) +
            '</span></span><button class="link small" type="button" data-reconnect="' + esc(x.id) + '">Refresh</button></div>';
        }).join("")
      : '<p class="row small muted">Nothing connected yet.</p>';
  }
  function connectPortal() {
    window.FabricSmart.authorize(window.FabricSmart.sandbox, "#profile").catch(function (err) { toast(err.message); });
  }
  $("#connect-portal").addEventListener("click", connectPortal);
  $("#connections").addEventListener("click", function (e) { if (e.target.closest("[data-reconnect]")) connectPortal(); });

  // Back from the portal: swap the code for a token, read the records, save them to the account.
  function finishPortalImport(cb) {
    var back = cb.saved.returnHash;
    if (!signedIn()) { window.FabricSmart.clearUrl("#signin"); toast("Sign in, then connect your portal from the Profile tab."); return Promise.resolve(); }
    toast("Importing your records…");
    return window.FabricSmart.finish(cb)
      .then(function (imp) { return Api.saveImport(imp).then(afterSignIn).then(function () { return imp; }); })
      .then(function (imp) {
        window.FabricSmart.clearUrl(back);
        toast("Imported " + imp.records.length + " records" + (imp.source.patient ? " for " + imp.source.patient : "") + " from " + imp.source.name + ".");
      })
      .catch(function (err) { window.FabricSmart.clearUrl(back); toast(err.message); });
  }

  // ---------- Clicks ----------
  document.addEventListener("click", function (e) {
    var t = e.target;

    var rec = t.closest("[data-record]");
    if (rec) {
      var r = (D.records || []).filter(function (x) { return x.id === rec.getAttribute("data-record"); })[0];
      if (r) openSheet(recordSheet(r));
      return;
    }
    var opener = t.closest("[data-open]");
    if (opener) {
      var which = opener.getAttribute("data-open");
      openSheet(which === "transfer" ? transferSheet() : which === "share-link" ? shareLinkSheet() :
        which === "documents" ? documentsSheet() : which === "medications" ? medicationsSheet() : insuranceSheet());
      return;
    }
    var consent = t.closest("[data-consent]");
    if (consent && pendingConsent) {
      var ok = consent.getAttribute("data-consent") === "approve", keys = checkedKeys(), req = pendingConsent;
      if (ok && !keys.length) { toast("Tick at least one section, or tap Share nothing"); return; }
      var done = busy(consent, ok ? "Sharing…" : "One moment…");
      Api.respond(req.id, ok, ok ? keys : [], req.clinic).then(function () {
        pendingConsent = null;
        closeSheet();
        toast(ok ? "Shared with " + req.clinic : "Nothing was shared");
        if (location.hash === "#profile") renderAccess();
      }).catch(function (err) { done(); pendingConsent = null; closeSheet(); toast(err.message); });
      return;
    }
    var mk = t.closest("[data-share-link]");
    if (mk) {
      var linkKeys = checkedKeys();
      if (!linkKeys.length) { toast("Tick at least one section"); return; }
      var doneLink = busy(mk, "Creating…");
      Api.createShareLink(linkKeys).then(function (url) {
        openSheet(linkReadySheet(url));
      }).catch(function (err) { doneLink(); toast(err.message); });
      return;
    }
    if (t.closest("[data-copy-link]")) {
      var url = $("#share-url").textContent;
      var copied = navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject();
      copied.then(function () { toast("Link copied"); }, function () { toast("Press and hold the link to copy it"); });
      return;
    }
    var end = t.closest("[data-end]");
    if (end) {
      end.disabled = true;
      Api.endAccess(end.getAttribute("data-end"), end.getAttribute("data-id")).then(function () {
        toast("Access ended"); renderAccess();
      }).catch(function (err) { end.disabled = false; toast(err.message); });
      return;
    }
    var toaster = t.closest("[data-toast]");
    if (toaster) { e.preventDefault(); toast(toaster.getAttribute("data-toast")); return; }

    if (t.closest("#scrim") || t.closest(".sheet__grabber") || t.closest("[data-close]")) {
      if (!pendingConsent) closeSheet();
      return;
    }
    if (t.closest("#logout")) { signOut().then(function () { go("#opening"); }); return; }
    if (t.closest("#clear-filter")) { filterQuery = ""; renderTimeline(); }
  });

  document.addEventListener("submit", function (e) {
    if (e.target.id !== "new-password-form") return;
    e.preventDefault();
    var f = e.target, pw = f.password.value;
    if (pw.length < 8) return showError(f, "Password must be at least 8 characters.", f.password);
    Api.updatePassword(pw).then(function () { closeSheet(); toast("Password updated"); })
      .catch(function (err) { showError(f, err.message); });
  });

  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !pendingConsent) closeSheet(); });

  $("#home-search").addEventListener("submit", function (e) {
    e.preventDefault();
    filterQuery = e.target.q.value.trim();
    e.target.reset();
    if (location.hash === "#timeline") renderTimeline(); else location.hash = "#timeline";
  });
  $$("#navbar a").forEach(function (a) {
    a.addEventListener("click", function () { if (a.getAttribute("data-tab") === "timeline") filterQuery = ""; });
  });

  // ---------- Boot ----------
  $("#home-date").textContent = new Date().toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  window.addEventListener("hashchange", route);
  // The QR library loads after this script: draw any code that's on screen once it arrives.
  window.addEventListener("load", function () {
    if (location.hash === "#qr") renderQr();
    if (location.hash === "#home" && signedIn()) renderQr("#home-qr");
  });
  Api.ready
    .then(function () { return Api.signedIn() ? afterSignIn() : null; })
    .catch(function (err) { toast(err.message); })
    .then(function () {
      var cb = window.FabricSmart && window.FabricSmart.pending();
      return cb ? finishPortalImport(cb) : null;
    })
    .then(function () {
      route();
      Api.onRecovery(function () { openSheet(newPasswordSheet()); });
    });
})();
