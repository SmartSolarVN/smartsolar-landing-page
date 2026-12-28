/* Contact form (contact-us/, en/contact-us/). One file for both languages: the wording comes from the page's
   <script id="page-text"> block, which is edited at /admin/. */
(function () {
  "use strict";
  /* Where messages go: the web app URL of scripts/lead-sheet.gs, the same one as LEAD_ENDPOINT in calculator.js
     (setup: docs/LEADS.md). While it is empty nothing can be delivered from here, so the
     form opens the visitor's email app with the message filled in instead of claiming it was sent. */
  var FORM_ENDPOINT = "https://script.google.com/macros/s/AKfycbzasNRLDbHjPmtpsS81n8QLKJGBww52GnNCM-Ok1qeIxE1rB76g2bRhZQ7p12GfHlEK9A/exec";
  var EMAIL = "hello@smartsolar.com.vn";
  var LANG = document.documentElement.lang === "en" ? "en" : "vi";
  var form = document.querySelector("form.cf");
  if (!form) return;
  var TXT = JSON.parse(document.getElementById("page-text").textContent);
  var $ = function (id) { return document.getElementById(id); };
  var email = $("cf-email"), phone = $("cf-phone"), need = $("cf-need"), msg = $("cf-msg"), hp = $("cf-hp");
  var status = $("cf-status"), button = form.querySelector(".cf-submit");

  function normPhone(s) {
    var d = String(s).replace(/\D/g, "");
    if (d.indexOf("0084") === 0) d = d.slice(4);
    if (d.indexOf("84") === 0 && d.length >= 11) d = d.slice(2);
    if (d.charAt(0) === "0") d = d.slice(1);
    return d.length >= 8 && d.length <= 10 ? "+84" + d : "";
  }
  function show(text, bad) {
    status.className = "cf-msg " + (bad ? "bad" : "ok");
    status.textContent = text;
    status.hidden = false;
  }
  function clear() {
    status.hidden = true;
    [email, phone].forEach(function (el) { el.removeAttribute("aria-invalid"); });
  }
  function fail(text, fields) {
    fields.forEach(function (el) { el.setAttribute("aria-invalid", "true"); });
    show(text, true);
    fields[0].focus();
  }
  form.addEventListener("input", clear);
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (hp.value) return; /* honeypot */
    clear();
    var em = email.value.trim(), ph = phone.value.trim(), tel = ph ? normPhone(ph) : "";
    if (!em && !ph) return fail(TXT.eContact, [email, phone]);
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return fail(TXT.eEmail, [email]);
    if (ph && !tel) return fail(TXT.ePhone, [phone]);

    if (!FORM_ENDPOINT) {
      var lines = [msg.value.trim(), ""];
      if (need.value) lines.push(TXT.need + ": " + need.value);
      if (em) lines.push("Email: " + em);
      if (tel) lines.push(TXT.phone + ": " + tel);
      show(TXT.mail, false);
      window.location.href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent(TXT.subject) + "&body=" + encodeURIComponent(lines.join("\r\n").trim());
      return;
    }
    var q = new URLSearchParams(location.search), utm = {};
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid"].forEach(function (k) { if (q.get(k)) utm[k] = q.get(k); });
    TXT.submit = button.textContent;
    button.disabled = true; button.textContent = TXT.sending;
    /* text/plain: Apps Script can't answer the preflight request that JSON would trigger */
    fetch(FORM_ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({
      email: em || null, phone: tel || null, looking_for: need.value || null, message: msg.value.trim() || null,
      source_type: "inbound", source_channel: "smartsolar_website", source_channel_detail: "contact_form",
      lang: LANG, page: location.href, referrer: document.referrer || null, utm: utm, submitted_at: new Date().toISOString()
    }) }).then(function (res) {
      if (!res.ok) throw new Error(res.status);
      return res.json();
    }).then(function (saved) {
      if (saved.ok !== true) throw new Error("not saved");
      form.reset(); show(TXT.ok, false);
      if (window.gtag) window.gtag("event", "contact_submit", {});
    }).catch(function () { show(TXT.fail, true); })
      .then(function () { button.disabled = false; button.textContent = TXT.submit; });
  });
})();
