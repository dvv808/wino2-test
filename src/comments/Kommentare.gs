/**
 * Wino-Prototyp: Kommentare (Kommentar-Modus).
 *
 * Google Apps Script, im Google Sheet unter Erweiterungen → Apps Script einfügen und als Web-App bereitstellen
 * (Anleitung: src/comments/SETUP.md). Der Prototyp schreibt und liest die Kommentare über diese Web-App;
 * jede Zeile im Blatt "Kommentare" ist ein Kommentar.
 *
 * Nicht von der App geladen (.gs): wird nur hier aufbewahrt.
 */

// Eigenen Zugangscode wählen: denselben gibst du dem Kunden. Ohne diesen Code kann niemand lesen oder schreiben.
const CODE = "HIER-EIGENEN-CODE-EINTRAGEN";

const SHEET = "Kommentare";
const COLS = ["id", "erstellt", "autor", "seite", "text", "status", "antworten", "element", "fx", "fy", "x", "y", "kontext", "geaendert"];

function doGet(e) {
  return handle_((e && e.parameter) || {});
}

function doPost(e) {
  let body = {};
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return out_({ ok: false, error: "json" });
  }
  return handle_(body);
}

function handle_(req) {
  if (String(req.code || "") !== CODE) return out_({ ok: false, error: "code" });
  const action = req.action || "list";
  const lock = LockService.getScriptLock();
  if (action !== "list") lock.waitLock(15000);
  try {
    const sh = sheet_();
    if (action === "list") return out_({ ok: true, comments: readAll_(sh) });
    const c = req.comment || {};
    const now = new Date().toISOString();
    if (action === "add") {
      if (!c.id || !c.text) return out_({ ok: false, error: "leer" });
      if (findRow_(sh, c.id) < 0) {
        // The new row is formatted as plain text first, so text starting with =, +, - or @ never becomes a formula.
        const next = sh.getLastRow() + 1;
        if (next > sh.getMaxRows()) sh.insertRowAfter(sh.getMaxRows());
        const rng = sh.getRange(next, 1, 1, COLS.length);
        rng.setNumberFormat("@");
        rng.setValues([[
          str_(c.id), str_(c.erstellt || now), str_(c.autor), str_(c.seite), str_(c.text), "offen", "[]",
          str_(c.element), Number(c.fx) || 0, Number(c.fy) || 0, Number(c.x) || 0, Number(c.y) || 0, str_(c.kontext), now,
        ]]);
      }
    } else {
      const row = findRow_(sh, req.id);
      if (row < 0) return out_({ ok: false, error: "nicht gefunden" });
      if (action === "reply") {
        const cell = sh.getRange(row, COLS.indexOf("antworten") + 1);
        const list = parse_(cell.getValue());
        const r = req.reply || {};
        if (r.text && !list.some((x) => x.id === r.id)) list.push({ id: r.id, autor: r.autor || "", erstellt: r.erstellt || now, text: r.text });
        cell.setValue(JSON.stringify(list));
      } else if (action === "status") {
        sh.getRange(row, COLS.indexOf("status") + 1).setValue(req.status === "erledigt" ? "erledigt" : "offen");
      } else if (action === "edit") {
        sh.getRange(row, COLS.indexOf("text") + 1).setNumberFormat("@").setValue(str_(req.text));
      } else if (action === "delete") {
        sh.deleteRow(row);
        return out_({ ok: true, comments: readAll_(sh) });
      }
      sh.getRange(row, COLS.indexOf("geaendert") + 1).setValue(now);
    }
    return out_({ ok: true, comments: readAll_(sh) });
  } finally {
    if (action !== "list") lock.releaseLock();
  }
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.getRange(1, 1, 1, COLS.length).setValues([COLS]).setFontWeight("bold");
    sh.setFrozenRows(1);
    // Everything as plain text, so Sheets never turns dates or numbers into something else.
    sh.getRange(1, 1, sh.getMaxRows(), COLS.length).setNumberFormat("@");
  }
  return sh;
}

function readAll_(sh) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, COLS.length).getValues().map((v) => {
    const o = {};
    COLS.forEach((k, i) => (o[k] = v[i]));
    o.antworten = parse_(o.antworten);
    return o;
  });
}

function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2 || !id) return -1;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function str_(v) {
  return v == null ? "" : String(v);
}

function parse_(v) {
  try {
    const x = JSON.parse(v || "[]");
    return Array.isArray(x) ? x : [];
  } catch (e) {
    return [];
  }
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
