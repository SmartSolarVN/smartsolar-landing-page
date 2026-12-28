/* Google Apps Script: saves leads from the website to the Google Sheet it is attached to, one tab for the
 * savings calculator and one for the Contact page.
 * Setup: docs/LEADS.md. This file is not part of the website; paste it into the Sheet's script editor. */
const FOLDER = "SmartSolar bill photos";
const PHOTO_MAX = 10 * 1024 * 1024;
const CALCULATOR = [
  ["Received", d => new Date()],
  ["Status", d => "New"],
  ["Phone (Zalo)", d => d.phone],
  ["Customer type", d => d.customer_type],
  ["Monthly bill (VND)", d => d.monthly_evn_bill_vnd],
  ["System size (kWp)", d => d.estimated_capacity_kwp],
  ["Panels", d => calc(d).panels],
  ["Usage (kWh/month)", d => calc(d).kwh_month],
  ["System cost (VND)", d => calc(d).est_system_cost_vnd],
  ["Savings/month (VND)", d => calc(d).est_monthly_savings_vnd],
  ["Bill reduction (%)", d => calc(d).est_savings_pct],
  ["Bill photo", d => d.photo_url],
  ["Language", d => d.lang],
  ["Page", d => d.page],
  ["Came from", d => d.referrer],
  ["Campaign", d => campaign(d)],
  ["Notice shown", d => d.contact_notice],
  ["Notes", d => ""],
];
const CONTACT = [
  ["Received", d => new Date()],
  ["Status", d => "New"],
  ["Phone (Zalo)", d => d.phone],
  ["Email", d => d.email],
  ["Looking for", d => d.looking_for],
  ["Message", d => d.message],
  ["Language", d => d.lang],
  ["Page", d => d.page],
  ["Came from", d => d.referrer],
  ["Campaign", d => campaign(d)],
  ["Notes", d => ""],
];
const campaign = d => Object.keys(d.utm || {}).map(k => k + "=" + d.utm[k]).join(" ");
const calc = d => d.calculator || {};

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const contact = d.source_channel_detail === "contact_form";
    const phone = /^\+84\d{8,10}$/.test(d.phone), email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email);
    if (contact ? !(phone || email) : !phone) return reply({ ok: false, error: "contact details" });
    /* a failed photo must not lose the phone number */
    if (d.bill_photo && !contact) {
      try { d.photo_url = savePhoto(d.bill_photo, d.phone); }
      catch (x) { console.error(x); d.photo_url = "Photo could not be saved: " + x.message; }
    }
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    const columns = contact ? CONTACT : CALCULATOR;
    try { sheet(contact ? "Contact page" : "Calculator", columns).appendRow(columns.map(c => cell(c[1](d)))); SpreadsheetApp.flush(); }
    finally { lock.releaseLock(); }
    return reply({ ok: true });
  } catch (x) {
    console.error(x);
    return reply({ ok: false, error: "server" });
  }
}
function doGet() { return reply({ ok: true, ready: true }); }

function sheet(name, columns) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const s = book.getSheetByName(name) || book.insertSheet(name);
  if (!s.getLastRow()) { s.appendRow(columns.map(c => c[0])); s.setFrozenRows(1); }
  return s;
}
function savePhoto(p, phone) {
  if (!/^(image\/[\w.+-]+|application\/pdf)$/.test(p.type)) throw new Error("file type");
  const bytes = Utilities.base64Decode(p.data);
  if (bytes.length > PHOTO_MAX) throw new Error("too large");
  const found = DriveApp.getFoldersByName(FOLDER), folder = found.hasNext() ? found.next() : DriveApp.createFolder(FOLDER);
  return folder.createFile(Utilities.newBlob(bytes, p.type, phone + " " + String(p.name).slice(0, 100))).getUrl();
}
/* Text from visitors is stored as text: a leading = or + would otherwise run as a formula. */
function cell(v) {
  if (v === null || v === undefined) return "";
  if (typeof v !== "string") return v;
  v = v.slice(0, 5000);
  return /^[=+\-@\t\r']/.test(v) ? "'" + v : v;
}
function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* Run this once from the editor: it asks for the permissions and adds a test row to each tab. */
function setup() {
  DriveApp.getRootFolder();
  [{ phone: "+84900000000", customer_type: "TEST ROW, delete me" },
   { phone: "+84900000000", message: "TEST ROW, delete me", source_channel_detail: "contact_form" }]
    .forEach(d => console.log(doPost({ postData: { contents: JSON.stringify(d) } }).getContent()));
}
