/**
 * GGPoGo Monthly Codes Import
 * Version: 1.0.0 (2026-12-27)
 *
 * Runs once a day inside the gardengrovepogo@gmail.com account. Finds the
 * "Monthly Digital Codes" emails from the Community Ambassador team (sent
 * straight to this inbox, or forwarded by Eric or Daniel), pulls the
 * passcodes out, and adds any new ones to the Code Drop bank (cd:codes)
 * in the ggpogo-tools-us Realtime Database, in the same shape the Manage
 * Codes bulk add writes.
 *
 * Safety:
 *   - Only mail whose sender is the CA team, or an allowed forwarder whose
 *     message carries the CA team's address, is read.
 *   - A batch is skipped (and labelled for review) when the code count is
 *     out of range, the expiry date can't be read, or it has already
 *     expired. Nothing is half-imported.
 *   - Codes already in the bank (same value, any case) are never added twice.
 *   - DRY_RUN starts true: the first runs only log what they would add.
 *   - The summary email never contains codes, only counts.
 */

var CONFIG = {
  DB_URL: 'https://ggpogo-tools-us-default-rtdb.firebaseio.com',
  CA_SENDER: 'communityambassador' + String.fromCharCode(64) + 'nia-ops.com',
  FORWARDERS: [
    'nianiiki14' + String.fromCharCode(64) + 'gmail.com',
    'dbalchowsky' + String.fromCharCode(64) + 'gmail.com'
  ],
  LOOKBACK: '60d',
  LABEL_DONE: 'GGPoGo/Codes imported',
  LABEL_REVIEW: 'GGPoGo/Codes need review',
  REWARD: 'Monthly CA passcode',
  NOTIFY: 'eric.bautista.91' + String.fromCharCode(64) + 'gmail.com',
  MIN_CODES: 5,
  MAX_CODES: 300,
  DRY_RUN: true
};

// ---------- entry points ----------

/** Daily run. Also safe to run by hand from the editor. */
function importMonthlyCodes() {
  var query = 'subject:"Monthly Digital Codes" newer_than:' + CONFIG.LOOKBACK +
    ' -label:"' + CONFIG.LABEL_DONE + '" -label:"' + CONFIG.LABEL_REVIEW + '"';
  var threads = GmailApp.search(query, 0, 50);
  if (!threads.length) { Logger.log('No new code emails.'); return; }

  var bank = readBank_();
  var report = [];
  var batches = [];

  threads.forEach(function (thread) {
    var found = [];
    var problems = [];
    thread.getMessages().forEach(function (msg) {
      var check = checkSender_(msg.getFrom(), msg.getPlainBody());
      if (!check.ok) { return; }
      var parsed = parseCodesEmail(msg.getPlainBody());
      if (parsed.error) { problems.push(parsed.error); return; }
      found.push(parsed);
    });
    var subject = thread.getFirstMessageSubject();
    if (!found.length) {
      report.push(subject + ': skipped. ' + (problems[0] || 'No message from the CA team or an allowed forwarder.'));
      labelThread_(thread, CONFIG.LABEL_REVIEW);
      return;
    }
    batches.push({ thread: thread, subject: subject, parsed: found });
  });

  var added = 0;
  batches.forEach(function (b) {
    var plan = planAdditions(b.parsed, bank, Date.now());
    if (!plan.newCodes.length) {
      report.push(b.subject + ': nothing new (' + plan.dupes + ' already in the bank).');
      labelThread_(b.thread, CONFIG.LABEL_DONE);
      return;
    }
    if (CONFIG.DRY_RUN) {
      report.push(b.subject + ': DRY RUN, would add ' + plan.newCodes.length + ' codes expiring ' +
        new Date(plan.newCodes[0].expiresAt).toISOString().slice(0, 10) + ' (' + plan.dupes + ' duplicates skipped).');
      return;
    }
    writeCodes_(plan.newCodes);
    plan.newCodes.forEach(function (c) { bank.values[c.value.toLowerCase()] = true; });
    bank.maxOrder = plan.maxOrder;
    added += plan.newCodes.length;
    report.push(b.subject + ': added ' + plan.newCodes.length + ' codes expiring ' +
      new Date(plan.newCodes[0].expiresAt).toISOString().slice(0, 10) + ' (' + plan.dupes + ' duplicates skipped).');
    labelThread_(b.thread, CONFIG.LABEL_DONE);
  });

  var text = report.join('\n');
  Logger.log(text);
  if (!CONFIG.DRY_RUN) {
    MailApp.sendEmail(CONFIG.NOTIFY, 'GGPoGo codes import: ' + added + ' added',
      text + '\n\nCodes are in Event Tools under Manage Codes.');
  }
}

/** One-time: installs the daily 9 AM trigger. Run once from the editor. */
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'importMonthlyCodes') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('importMonthlyCodes').timeBased().everyDays(1).atHour(9).create();
  Logger.log('Daily trigger installed.');
}

/** Checks the database connection without changing anything. */
function testFirebase() {
  var bank = readBank_();
  Logger.log('Firebase OK. Codes in the bank: ' + Object.keys(bank.values).length + ', highest order ' + bank.maxOrder);
}

// ---------- pure helpers (no Google services, tested offline) ----------

var MONTHS = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6,
  august: 7, september: 8, october: 9, november: 10, december: 11 };

/** Pulls codes and expiry out of a CA codes email (plain text). */
function parseCodesEmail(body) {
  var start = body.indexOf('Passcodes:');
  if (start < 0) return { error: 'No "Passcodes:" section found.' };
  var end = body.indexOf('Community Ambassador Team', start);
  var section = body.slice(start + 10, end > 0 ? end : undefined);
  var codes = [];
  var seen = {};
  (section.match(/\b[A-Z0-9]{13}\b/g) || []).forEach(function (c) {
    if (!seen[c]) { seen[c] = true; codes.push(c); }
  });
  if (codes.length < CONFIG.MIN_CODES || codes.length > CONFIG.MAX_CODES) {
    return { error: 'Found ' + codes.length + ' codes, outside the expected ' + CONFIG.MIN_CODES + ' to ' + CONFIG.MAX_CODES + '.' };
  }
  var m = body.replace(/\s+/g, ' ').match(/expire\s+([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\s+at\s+(\d{1,2}):(\d{2}):(\d{2})/i);
  if (!m || MONTHS[m[1].toLowerCase()] === undefined) return { error: 'Could not read the expiry date.' };
  var expiresAt = Date.UTC(+m[3], MONTHS[m[1].toLowerCase()], +m[2], +m[4], +m[5], +m[6]);
  return { codes: codes, expiresAt: expiresAt };
}

/** Accepts the CA team directly, or an allowed forwarder quoting the CA team. */
function checkSender_(from, body) {
  var addr = (String(from).match(/[^\s<>]+\u0040[^\s<>]+/) || [''])[0].toLowerCase();
  if (addr === CONFIG.CA_SENDER) return { ok: true };
  if (CONFIG.FORWARDERS.indexOf(addr) >= 0 && body.toLowerCase().indexOf(CONFIG.CA_SENDER) >= 0) return { ok: true };
  return { ok: false };
}

/** Works out which codes are new, in Manage Codes' bulk-add shape. */
function planAdditions(parsedList, bank, now) {
  var newCodes = [];
  var dupes = 0;
  var order = bank.maxOrder;
  var taken = {};
  parsedList.forEach(function (p) {
    if (p.expiresAt <= now) return;
    p.codes.forEach(function (v) {
      var key = v.toLowerCase();
      if (bank.values[key] || taken[key]) { dupes++; return; }
      taken[key] = true;
      order += 1;
      newCodes.push({ id: newId_(bank.ids), value: v, claimed: false, claimedBy: null, order: order,
        expiresAt: p.expiresAt, reward: CONFIG.REWARD, claimedAt: null, addedAt: now });
    });
  });
  return { newCodes: newCodes, dupes: dupes, maxOrder: order };
}

function newId_(ids) {
  var id;
  do { id = Math.random().toString(36).slice(2, 10); } while (ids[id]);
  ids[id] = true;
  return id;
}

// ---------- Google services ----------

function readBank_() {
  var res = UrlFetchApp.fetch(CONFIG.DB_URL + '/cd:codes.json', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Firebase read failed (' + res.getResponseCode() + '): ' + res.getContentText().slice(0, 200));
  var data = JSON.parse(res.getContentText()) || {};
  var bank = { values: {}, ids: {}, maxOrder: 0 };
  Object.keys(data).forEach(function (id) {
    bank.ids[id] = true;
    var v = data[id] || {};
    if (v.value) bank.values[String(v.value).toLowerCase()] = true;
    if (typeof v.order === 'number' && v.order > bank.maxOrder) bank.maxOrder = v.order;
  });
  return bank;
}

function writeCodes_(codes) {
  var patch = {};
  codes.forEach(function (c) {
    patch[c.id] = { value: c.value, claimed: false, claimedBy: null, order: c.order,
      expiresAt: c.expiresAt, reward: c.reward, claimedAt: null, addedAt: c.addedAt };
  });
  var res = UrlFetchApp.fetch(CONFIG.DB_URL + '/cd:codes.json', {
    method: 'patch', contentType: 'application/json', payload: JSON.stringify(patch),
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Firebase write failed (' + res.getResponseCode() + '): ' + res.getContentText().slice(0, 200));
}

function labelThread_(thread, name) {
  var label = GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
  thread.addLabel(label);
}
