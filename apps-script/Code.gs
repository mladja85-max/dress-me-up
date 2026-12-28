/**
 * DRESS ME UP - private outfit app: the part that keeps your data (Google Apps Script)
 *
 * The screens run from your GitHub page. This script answers only when the request carries your secret code.
 * Deploy as: Execute as "Me", Who has access "Anyone". Without the code, "Anyone" gets nothing.
 * Data: one private Google Sheet in your own Drive. It holds the list and the photos. The Sheet is never shared.
 * Permissions: only the files this app creates, and your email address. It cannot see the rest of your Drive.
 *
 * Lost a phone, or someone saw the code? Run newCode. Every device is locked out until it gets the new one.
 */

var TYPES = {
  'T-shirt':        { slot: 'top',    dress: 2, warm: 1 },
  'Polo':           { slot: 'top',    dress: 3, warm: 1 },
  'Casual shirt':   { slot: 'top',    dress: 3, warm: 1 },
  'Dress shirt':    { slot: 'top',    dress: 4, warm: 1 },
  'Sweater':        { slot: 'layer',  dress: 3, warm: 3 },
  'Hoodie':         { slot: 'layer',  dress: 1, warm: 3 },
  'Jacket':         { slot: 'layer',  dress: 2, warm: 2 },
  'Blazer or suit jacket': { slot: 'layer', dress: 4, warm: 2 },
  'Coat':           { slot: 'coat',   dress: 3, warm: 3 },
  'Dress pants':    { slot: 'bottom', dress: 4, warm: 2 },
  'Casual pants':   { slot: 'bottom', dress: 3, warm: 2 },
  'Jeans':          { slot: 'bottom', dress: 2, warm: 2 },
  'Sweatpants':     { slot: 'bottom', dress: 1, warm: 2 },
  'Shorts':         { slot: 'bottom', dress: 2, warm: 1 },
  'Dress shoes':    { slot: 'shoes',  dress: 4, warm: 2 },
  'Casual shoes':   { slot: 'shoes',  dress: 3, warm: 2 },
  'Sneakers':       { slot: 'shoes',  dress: 2, warm: 2 },
  'Boots':          { slot: 'shoes',  dress: 3, warm: 3 },
  'Sandals':        { slot: 'shoes',  dress: 1, warm: 1 },
  'Socks':          { slot: 'socks',  dress: 3, warm: 2 },
  'Belt':           { slot: 'belt',   dress: 3, warm: 1 },
  'Tie':            { slot: 'tie',    dress: 5, warm: 1 },
  'Hat':            { slot: 'hat',    dress: 2, warm: 2 },
  'Accessory':      { slot: 'extra',  dress: 3, warm: 1 }
};

var COLORS = ['black', 'charcoal', 'gray', 'white', 'cream', 'beige', 'tan', 'brown', 'navy', 'blue', 'light blue',
  'teal', 'green', 'olive', 'yellow', 'orange', 'red', 'burgundy', 'pink', 'purple', 'multicolor'];
var PATTERNS = ['solid', 'striped', 'checked', 'graphic', 'other pattern'];

/* lo-hi: dressiness allowed (1 lounge ... 5 formal). blazer / tie: how much the event wants one.
   suits: at most this many of the three looks may have a suit jacket or blazer. hint: told to the AI stylist. */
var EVENTS = [
  { id: 'church',   name: 'Church',            lo: 3, hi: 5, ideal: 3.5, blazer: -1,  tie: 0.3, suits: 1,
    hint: 'Smart and respectful, not formal: a shirt with nice pants, and a sweater or a neat jacket when it is cold.' },
  { id: 'wedding',  name: 'Wedding',           lo: 4, hi: 5, ideal: 4.5, blazer: 4,   tie: 2, formal: true },
  { id: 'gala',     name: 'Exclusive event',   lo: 4, hi: 5, ideal: 5,   blazer: 5,   tie: 3, formal: true },
  { id: 'sport',    name: 'Sporting event',    lo: 1, hi: 3, ideal: 2,   blazer: -9,  tie: -9 },
  { id: 'work',     name: 'Work meeting',      lo: 3, hi: 5, ideal: 3.7, blazer: 1,   tie: -0.5, suits: 1 },
  { id: 'dinner',   name: 'Dinner or date',    lo: 3, hi: 4, ideal: 3.3, blazer: 0.5, tie: -3, suits: 1 },
  { id: 'party',    name: 'Party',             lo: 2, hi: 4, ideal: 3,   blazer: 0,   tie: -4, suits: 1 },
  { id: 'theater',  name: 'Concert or theater', lo: 2, hi: 4, ideal: 3.2, blazer: 0.5, tie: -3, suits: 1 },
  { id: 'casual',   name: 'Casual day',        lo: 1, hi: 3, ideal: 2,   blazer: -9,  tie: -9 },
  { id: 'funeral',  name: 'Funeral',           lo: 4, hi: 5, ideal: 4.5, blazer: 4,   tie: 2, dark: true }
];

var ITEM_COLS = ['id', 'type', 'name', 'color', 'color2', 'pattern', 'dress', 'warm', 'set', 'status', 'photoId', 'added'];
var WEAR_COLS = ['id', 'date', 'event', 'details', 'pieces'];
var SKIP_COLS = ['key', 'added'];
var THUMB_COLS = ['id', 'data'];
var PART = 45000, PARTS = 8; /* a cell holds 50,000 characters, so a photo is split over up to 8 cells */
var PHOTO_COLS = ['id', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
var SHEETS = { 'Items': [0, ITEM_COLS], 'Worn': [1, WEAR_COLS], 'Not for me': [2, SKIP_COLS], 'Thumbs': [3, THUMB_COLS], 'Photos': [4, PHOTO_COLS] };

/* ---------- page ---------- */

/* The only things the app may ask for. */
var ALLOWED = ['boot', 'saveSettings', 'getKey', 'addItem', 'saveItem', 'deleteItem', 'getThumbs', 'getPhotos', 'saveMe', 'saveLook', 'suggest',
  'wearOutfit', 'removeWear', 'notForMe', 'newInvite', 'invites', 'dropInvite'];
var UNLOCKED = false; /* true only while answering a request that had the right code */

function doGet() { return ContentService.createTextOutput('Private.'); }

function doPost(e) {
  var out;
  try {
    var q = JSON.parse(e.postData.contents);
    if (q.fn === 'redeem') out = redeem_(q.args || []); /* the only thing answered without the code: "is this invitation good?" It gives out nothing. */
    else if (!codeOk_(q.code)) out = { e: 'CODE' };
    else if (ALLOWED.indexOf(q.fn) < 0) out = { e: 'Unknown request.' };
    else {
      UNLOCKED = true;
      var v = globalThis[q.fn].apply(null, q.args || []);
      out = { v: v === undefined ? null : v };
    }
  } catch (x) { out = { e: String((x && x.message) || x) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function hash_(t) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t)); }
function codeOk_(c) {
  var want = props_().getProperty('CODE_HASH');
  return !!want && typeof c === 'string' && c.length >= 40 && hash_(c) === want;
}

/** Run this once from the editor. It makes your data sheet if needed, and shows your secret code. */
function setup() {
  guard_();
  db_();
  if (props_().getProperty('CODE_HASH')) Logger.log('Ready. You already have a secret code. If you lost it, choose newCode at the top and press Run.');
  else newCode();
}

/** Makes a new secret code and locks out every device that has the old one. */
function newCode() {
  guard_();
  var c = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  props_().setProperty('CODE_HASH', hash_(c)); /* only a fingerprint is kept, so the code is shown just this once */
  Logger.log('Your secret code (copy it now, it is not shown again):\n\n' + c + '\n\nKeep it to yourself. Anyone with this code and your app link can open your closet.');
}

/* ---------- invitations ---------- */
/* Friends need one to start the app on their own phone. Only you can make them. Each works on one device, and an unused one stops after a week.
   An invitation opens nothing here: it only unlocks an empty closet on the friend's phone. Only a fingerprint of it is kept. */
var INVITE = 'INVITE_', INVITE_DAYS = 7;
function inviteList_() {
  var p = props_().getProperties();
  return Object.keys(p).filter(function (k) { return k.indexOf(INVITE) === 0; }).map(function (k) { var o = JSON.parse(p[k]); o.id = k.slice(INVITE.length); return o; });
}
function inviteOld_(o) { return !o.used && Date.now() - o.made > INVITE_DAYS * 864e5; }
function newInvite(name) {
  guard_();
  return locked_(function () {
    var l = inviteList_(); l.filter(inviteOld_).forEach(function (o) { props_().deleteProperty(INVITE + o.id); });
    if (l.length > 300) throw new Error('There are too many invitations. Remove some first.');
    var t = Utilities.getUuid().replace(/-/g, ''), id = Utilities.getUuid().slice(0, 13);
    props_().setProperty(INVITE + id, JSON.stringify({ name: String(name || '').slice(0, 40), made: Date.now(), hash: hash_(t), used: 0, device: '' }));
    return id + '.' + t;
  });
}
function invites() {
  guard_();
  return inviteList_().sort(function (a, b) { return b.made - a.made; }).map(function (o) { return { id: o.id, name: o.name, made: o.made, used: o.used, old: inviteOld_(o) }; });
}
function dropInvite(id) { guard_(); if (!/^[0-9a-f-]{13}$/.test(id)) throw new Error('That invitation is not there.'); props_().deleteProperty(INVITE + id); return true; }
/** a: [invitation, a random name for the device]. The same device may ask again, in case it never heard the first answer. */
function redeem_(a) {
  var t = String(a[0] || ''), d = String(a[1] || '');
  if (!/^[0-9a-f-]{13}\.[0-9a-f]{32}$/.test(t) || !/^[0-9a-f]{13}$/.test(d)) return { e: 'NOINVITE' };
  return locked_(function () {
    var k = INVITE + t.slice(0, 13), s = props_().getProperty(k), o = s && JSON.parse(s);
    if (!o || o.hash !== hash_(t.slice(14)) || inviteOld_(o)) return { e: 'NOINVITE' };
    if (o.used) return o.device === d ? { v: true } : { e: 'USED' };
    o.used = Date.now(); o.device = d; props_().setProperty(k, JSON.stringify(o));
    return { v: true };
  });
}

function isOwner_() {
  var a = Session.getActiveUser().getEmail(), o = Session.getEffectiveUser().getEmail();
  return !!a && a === o;
}
function guard_() { if (!UNLOCKED && !isOwner_()) throw new Error('This app is private.'); }

/* ---------- storage ---------- */

function props_() { return PropertiesService.getScriptProperties(); }

/** Id of the data sheet. Makes it the first time. */
function db_() {
  var p = props_(), id = p.getProperty('DATA_ID');
  if (id) return id;
  return locked_(function () {
    id = p.getProperty('DATA_ID');
    if (id) return id;
    var ss = api_(function () {
      return Sheets.Spreadsheets.create({ properties: { title: 'Dress Me Up - data' }, sheets: Object.keys(SHEETS).map(function (n) {
        return { properties: { sheetId: SHEETS[n][0], title: n, gridProperties: { rowCount: 1000, columnCount: SHEETS[n][1].length, frozenRowCount: 1 } } };
      }) });
    });
    append_(ss.spreadsheetId, Object.keys(SHEETS).map(function (n) { var h = {}; SHEETS[n][1].forEach(function (c) { h[c] = c; }); return [n, h]; }));
    p.setProperty('DATA_ID', ss.spreadsheetId);
    return ss.spreadsheetId;
  });
}

/** Google allows about 60 sheet calls a minute, so when it says "slow down" the app waits and tries again. */
function api_(fn) {
  for (var i = 0; ; i++) {
    try { return fn(); } catch (e) {
      if (i >= 4 || !/quota|rate|429|500|503|internal|unavailable|timed? ?out/i.test(e.message)) throw e;
      Utilities.sleep(3000 * (i + 1));
    }
  }
}

function locked_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(28000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function range_(name, a1) { return "'" + name + "'!" + a1; }
function get_(name, a1) { var id = db_(); return api_(function () { return Sheets.Spreadsheets.Values.get(id, range_(name, a1)); }).values || []; }
function col_(n) { return String.fromCharCode(64 + n); }

function read_(name, cols) {
  return get_(name, 'A2:' + col_(cols.length)).map(function (r, i) {
    var o = { _row: i + 2 };
    cols.forEach(function (c, j) { o[c] = r[j] === undefined ? '' : String(r[j]); });
    return o;
  }).filter(function (o) { return o[cols[0]] !== ''; });
}

/** Adds rows, all in one call: [[sheet name, object], ...]. Everything is stored as plain text, never as a formula. */
function append_(id, rows) {
  api_(function () {
    return Sheets.Spreadsheets.batchUpdate({ requests: rows.map(function (r) {
      return { appendCells: { sheetId: SHEETS[r[0]][0], fields: 'userEnteredValue', rows: [{ values: SHEETS[r[0]][1].map(function (c) {
        return { userEnteredValue: { stringValue: text_(r[1][c]) } };
      }) }] } };
    }) }, id);
  });
}
function text_(v) { return String(v === undefined || v === null ? '' : v); }
function write_(name, cols, obj, row) {
  var id = db_();
  if (!row) return append_(id, [[name, obj]]);
  api_(function () {
    return Sheets.Spreadsheets.Values.update({ values: [cols.map(function (c) { return text_(obj[c]); })] }, id, range_(name, 'A' + row), { valueInputOption: 'RAW' });
  });
}
/** Removes rows, all in one call: [[sheet name, row number], ...] */
function drop_(rows) {
  if (!rows.length) return;
  rows.sort(function (a, b) { return b[1] - a[1]; });
  var id = db_();
  api_(function () {
    return Sheets.Spreadsheets.batchUpdate({ requests: rows.map(function (r) {
      return { deleteDimension: { range: { sheetId: SHEETS[r[0]][0], dimension: 'ROWS', startIndex: r[1] - 1, endIndex: r[1] } } };
    }) }, id);
  });
}
/** Ids in the first column, by row. */
function ids_(name) { return get_(name, 'A2:A').map(function (r, i) { return { id: String(r[0] || ''), row: i + 2 }; }); }
function rowsOf_(name, test) { return ids_(name).filter(function (x) { return x.id && test(x.id); }).map(function (x) { return [name, x.row]; }); }

function items_() {
  return read_('Items', ITEM_COLS).map(function (o) {
    var t = TYPES[o.type];
    o.dress = Number(o.dress) || (t ? t.dress : 3);
    o.warm = Number(o.warm) || (t ? t.warm : 2);
    o.slot = t ? t.slot : '';
    return o;
  });
}
function wears_() {
  return read_('Worn', WEAR_COLS).map(function (w) {
    w.pieces = w.pieces.split(',').filter(String).map(function (s) { var a = s.split(':'); return { slot: a[0], id: a[1], type: a[2] }; });
    return w;
  });
}
function publicItem_(o) {
  return { id: o.id, type: o.type, name: o.name, color: o.color, color2: o.color2, pattern: o.pattern,
    dress: o.dress, warm: o.warm, set: o.set, status: o.status, slot: o.slot };
}
function publicWear_(w) { return { id: w.id, date: w.date, event: w.event, details: w.details, pieces: w.pieces }; }

/* ---------- settings ---------- */

function settings_() {
  var p = props_().getProperties();
  return {
    city: p.CITY || '', lat: p.LAT || '', lon: p.LON || '',
    months: Math.max(1, Number(p.MONTHS) || 3),
    strict: p.STRICT === '1',
    look: p.LOOK || '',
    hasKey: !!p.AI_KEY,
    hasMe: p.HAS_ME === '1'
  };
}

function boot() {
  guard_();
  return {
    items: items_().map(publicItem_), wears: wears_().map(publicWear_), settings: settings_(),
    types: TYPES, colors: COLORS, patterns: PATTERNS,
    events: EVENTS.map(function (e) { return { id: e.id, name: e.name }; })
  };
}

function saveSettings(s) {
  guard_();
  var p = props_();
  if ('months' in s) p.setProperty('MONTHS', String(Math.min(12, Math.max(1, Number(s.months) || 3))));
  if ('strict' in s) p.setProperty('STRICT', s.strict ? '1' : '0');
  if ('look' in s) p.setProperty('LOOK', String(s.look).slice(0, 600));
  if ('key' in s) {
    var k = String(s.key).trim();
    if (k) p.setProperty('AI_KEY', k.slice(0, 300)); else p.deleteProperty('AI_KEY');
  }
  if ('city' in s) {
    if (s.city && isFinite(s.lat) && isFinite(s.lon)) p.setProperties({ CITY: String(s.city).slice(0, 100), LAT: String(Number(s.lat)), LON: String(Number(s.lon)) });
    else { p.deleteProperty('CITY'); p.deleteProperty('LAT'); p.deleteProperty('LON'); }
  }
  return settings_();
}

/** Your AI key, for the app to use. Needs the secret code like everything else. */
function getKey() { guard_(); return props_().getProperty('AI_KEY') || ''; }

/* ---------- photos and items ---------- */

function photoRow_(id, b64) {
  var o = { id: id };
  for (var i = 0; i < PARTS; i++) o['p' + (i + 1)] = b64.slice(i * PART, (i + 1) * PART);
  return o;
}
function checkPhoto_(d) {
  if (!d || !d.photo || !d.thumb) throw new Error('No photo arrived.');
  if (d.thumb.length > 49000 || d.photo.length > PART * PARTS) throw new Error('That photo could not be made small enough.');
}

/** One photo in, one item out. d: {photo, thumb, type, color, tags}. tags is what the AI saw, or empty. */
function addItem(d) {
  guard_();
  checkPhoto_(d);
  var tags = d.tags || {};
  var type = TYPES[d.type] ? d.type : (TYPES[tags.type] ? tags.type : '');
  var t = TYPES[type] || { dress: 3, warm: 2 };
  var color = [tags.color, d.color, 'gray'].filter(function (c) { return COLORS.indexOf(c) >= 0; })[0];
  var id = /^[0-9a-f-]{13}$/.test(d.id || '') ? d.id : Utilities.getUuid().slice(0, 13);
  if (d.again) { /* sent before, but the phone never heard back: use the piece if it did arrive */
    var there = items_().filter(function (x) { return x.id === id; })[0];
    if (there) return { item: publicItem_(there) };
  }
  var o = { id: id, type: type, name: String(tags.name || (cap_(color) + ' ' + (type || 'item').toLowerCase().replace(' or suit jacket', ''))).slice(0, 80),
    color: color, color2: COLORS.indexOf(tags.color2) >= 0 && tags.color2 !== color ? tags.color2 : '',
    pattern: PATTERNS.indexOf(tags.pattern) >= 0 ? tags.pattern : 'solid',
    dress: Math.min(5, Math.max(1, Number(tags.dress) || t.dress)), warm: Math.min(3, Math.max(1, Number(tags.warm) || t.warm)),
    set: '', status: type ? 'ready' : 'sort', photoId: '', added: d.today || '' };
  append_(db_(), [['Items', o], ['Thumbs', { id: id, data: d.thumb }], ['Photos', photoRow_(id, d.photo)]]);
  o.slot = TYPES[type] ? TYPES[type].slot : '';
  return { item: publicItem_(o) };
}

function saveItem(d) {
  guard_();
  return locked_(function () {
    var o = find_(items_(), d.id, 'That piece');
    if (d.type !== undefined) { if (!TYPES[d.type]) throw new Error('Pick what this piece is.'); o.type = d.type; if (o.status === 'sort') o.status = 'ready'; }
    ['name', 'set'].forEach(function (k) { if (d[k] !== undefined) o[k] = String(d[k]).slice(0, 80).trim(); });
    if (COLORS.indexOf(d.color) >= 0) o.color = d.color;
    if (d.color2 !== undefined) o.color2 = COLORS.indexOf(d.color2) >= 0 ? d.color2 : '';
    if (PATTERNS.indexOf(d.pattern) >= 0) o.pattern = d.pattern;
    if (d.dress) o.dress = Math.min(5, Math.max(1, Number(d.dress)));
    if (d.warm) o.warm = Math.min(3, Math.max(1, Number(d.warm)));
    if (d.status === 'ready' || d.status === 'laundry') o.status = TYPES[o.type] ? d.status : 'sort';
    write_('Items', ITEM_COLS, o, o._row);
    o.slot = TYPES[o.type] ? TYPES[o.type].slot : '';
    return publicItem_(o);
  });
}

function deleteItem(id) {
  guard_();
  return locked_(function () {
    var same = function (x) { return x === id; };
    drop_([['Items', find_(items_(), id, 'That piece')._row]].concat(rowsOf_('Thumbs', same),
      rowsOf_('Photos', function (x) { return x === id || (x.indexOf('look:') === 0 && x.indexOf(id) > 0); })));
    return true;
  });
}

function find_(list, id, what) {
  var o = list.filter(function (x) { return x.id === id; })[0];
  if (!o) throw new Error(what + ' is no longer there. Close and reopen the app.');
  return o;
}

/** Small pictures, a batch at a time: {thumbs: {id: base64}, next: row or 0} */
function getThumbs(from) {
  guard_();
  var start = Math.max(2, Number(from) || 2), out = {}, last = ids_('Thumbs').length + 1;
  if (last < start) return { thumbs: out, next: 0 };
  var end = Math.min(last, start + 49);
  get_('Thumbs', 'A' + start + ':B' + end).forEach(function (r) { if (r[0]) out[r[0]] = r[1]; });
  return { thumbs: out, next: end < last ? end + 1 : 0 };
}

/** Full photos: {id: base64}. Ids that have none are left out. */
function getPhotos(ids) {
  guard_();
  var want = ids_('Photos').filter(function (x) { return ids.indexOf(x.id) >= 0; }), out = {};
  if (!want.length) return out;
  var id = db_();
  api_(function () {
    return Sheets.Spreadsheets.Values.batchGet(id, { ranges: want.map(function (x) { return range_('Photos', 'A' + x.row + ':I' + x.row); }) });
  }).valueRanges.forEach(function (v) { var r = v.values[0]; out[r[0]] = r.slice(1).join(''); });
  return out;
}

/** Your own photo. The pictures made from the old one are removed. */
function saveMe(d) {
  guard_();
  checkPhoto_(d);
  return locked_(function () {
    drop_(rowsOf_('Thumbs', function (x) { return x === 'me'; }).concat(rowsOf_('Photos', function (x) { return x === 'me' || x.indexOf('look:') === 0; })));
    append_(db_(), [['Thumbs', { id: 'me', data: d.thumb }], ['Photos', photoRow_('me', d.photo)]]);
    props_().setProperty('HAS_ME', '1');
    if (d.look) props_().setProperty('LOOK', String(d.look).slice(0, 600));
    return settings_();
  });
}

/** Keeps a picture of you in an outfit, so seeing it again costs nothing. */
function saveLook(key, photo) {
  guard_();
  key = 'look:' + key;
  if (!photo || photo.length > PART * PARTS) return false;
  return locked_(function () {
    drop_(rowsOf_('Photos', function (x) { return x === key; }));
    append_(db_(), [['Photos', photoRow_(key, photo)]]);
    return true;
  });
}

function obj_(props) { return { type: 'object', properties: props, required: Object.keys(props), additionalProperties: false }; }

/* ---------- dates and the no-repeat rule ---------- */

function pad_(n) { return (n < 10 ? '0' : '') + n; }
function addMonths_(ymd, m) {
  var a = ymd.split('-').map(Number), i = a[0] * 12 + a[1] - 1 + m, y = Math.floor(i / 12), mo = i % 12;
  var last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  return y + '-' + pad_(mo + 1) + '-' + pad_(Math.min(a[2], last));
}
/** True when the two dates are within the rest period of each other (full months, so the repeat falls after it). */
function tooClose_(a, b, months) { return a <= b ? b <= addMonths_(a, months) : a <= addMonths_(b, months); }

/**
 * What makes two outfits "the same": the same top with the same pants, or the same sweater/hoodie with the same pants
 * (that is what people see). Swapping only socks, belt, shoes or tie does not make it a new outfit.
 * Strict: every top and layer also rests on its own.
 */
function keys_(pieces, strict) {
  var by = {}; pieces.forEach(function (p) { by[p.slot] = p; });
  var k = [];
  if (by.top && by.bottom) k.push('T:' + by.top.id + '+' + by.bottom.id);
  if (by.layer && by.bottom && (by.layer.type === 'Sweater' || by.layer.type === 'Hoodie')) k.push('C:' + by.layer.id + '+' + by.bottom.id);
  if (strict) { if (by.top) k.push('I:' + by.top.id); if (by.layer) k.push('I:' + by.layer.id); }
  return k;
}
function blockedMap_(wears, date, months, strict) {
  var m = {};
  wears.forEach(function (w) {
    if (tooClose_(w.date, date, months)) keys_(w.pieces, strict).forEach(function (k) { if (!m[k] || m[k] < w.date) m[k] = w.date; });
  });
  return m;
}
function hit_(pieces, map, strict) {
  var k = keys_(pieces, strict).filter(function (x) { return map[x]; })[0];
  return k ? map[k] : '';
}

/* ---------- weather ---------- */

/** The page looks up the forecast and sends it along. Without one, a typical high for the month is used. */
function weather_(date, w) {
  if (w && isFinite(w.hi) && w.hi !== null) return { hi: Math.round(w.hi), lo: Math.round(w.lo), rain: Number(w.rain) || 0, real: true };
  return { hi: [44, 47, 57, 68, 76, 85, 89, 87, 80, 69, 58, 48][Number(date.slice(5, 7)) - 1], rain: 0, real: false };
}

/* ---------- picking outfits by rules ---------- */

var NEUTRAL = ['black', 'charcoal', 'gray', 'white', 'cream', 'beige', 'tan', 'brown', 'navy'];
var CLASH = ['red+orange', 'red+pink', 'red+green', 'red+purple', 'orange+pink', 'orange+purple', 'green+purple', 'burgundy+orange',
  'burgundy+red', 'green+orange', 'teal+red', 'olive+purple', 'yellow+pink', 'teal+green', 'olive+green'];
var GOOD = ['light blue+burgundy', 'blue+burgundy', 'olive+burgundy', 'light blue+olive', 'blue+pink', 'light blue+pink', 'blue+orange', 'blue+light blue', 'pink+burgundy', 'light blue+purple'];

function colorFit_(a, b) {
  if (a === b) return a === 'black' || a === 'gray' || a === 'charcoal' ? 1 : (NEUTRAL.indexOf(a) >= 0 ? -0.5 : -1.5);
  var k1 = a + '+' + b, k2 = b + '+' + a;
  if (CLASH.indexOf(k1) >= 0 || CLASH.indexOf(k2) >= 0) return -3;
  if (k1 === 'black+brown' || k2 === 'black+brown') return -1;
  if (k1 === 'black+navy' || k2 === 'black+navy') return -0.5;
  if (GOOD.indexOf(k1) >= 0 || GOOD.indexOf(k2) >= 0) return 2;
  var n = (NEUTRAL.indexOf(a) >= 0 ? 1 : 0) + (NEUTRAL.indexOf(b) >= 0 ? 1 : 0);
  if (n === 2) { var light = ['white', 'cream', 'beige', 'tan', 'gray']; return (light.indexOf(a) >= 0) !== (light.indexOf(b) >= 0) ? 2.5 : 1; }
  return n === 1 ? 2 : -1;
}
function busy_(o) { return o.pattern !== 'solid' || o.color === 'multicolor'; }
function leather_(c) { return ['brown', 'tan', 'beige', 'burgundy'].indexOf(c) >= 0 ? 'brown' : (c === 'charcoal' ? 'black' : c); }
var DARK = ['black', 'charcoal', 'navy', 'gray'];

function fitsTogether_(o) { /* o: {top, bottom, layer, shoes, tie} - things that are simply wrong */
  var t = o.top, b = o.bottom, l = o.layer, s = o.shoes;
  var blazer = l && l.type === 'Blazer or suit jacket';
  if (blazer && ['Shorts', 'Sweatpants'].indexOf(b.type) >= 0) return false;
  if (l && l.set && b.set !== l.set && blazer) return false;
  if (l && l.type === 'Hoodie' && t.type === 'Dress shirt') return false;
  if (s && s.type === 'Dress shoes' && ['Shorts', 'Sweatpants'].indexOf(b.type) >= 0) return false;
  if (s && s.type === 'Sandals' && b.type !== 'Shorts') return false;
  if (o.tie && t.type !== 'Dress shirt') return false;
  return true;
}

/** Season and weather rule. Clothes that fail it are never offered, not by the built-in rules and not by the AI. */
function seasonOk_(o, wx, date) {
  var m = Number(date.slice(5, 7)), summer = m >= 4 && m <= 10;
  if ((o.type === 'Shorts' || o.type === 'Sandals') && !(summer && wx.hi >= 70)) return false;
  if (wx.hi >= 78 && o.slot === 'layer' && o.type !== 'Blazer or suit jacket') return false;
  if (wx.hi >= 65 && o.slot === 'coat') return false;
  if (wx.hi >= 82 && o.warm === 3 && o.slot !== 'shoes') return false;
  return true;
}

function blazer_(o) { return !!o && o.type === 'Blazer or suit jacket'; }
function bow_(o) { return !!o && /\bbow[ -]?tie\b/i.test(o.name); }

function best_(list, score) {
  var b = null, s = -1e9;
  list.forEach(function (x) { var v = score(x); if (v > s) { s = v; b = x; } });
  return { item: b, score: s };
}

function ruleOutfits_(ctx, want, taken) {
  var ev = ctx.event, wx = ctx.weather, pool = {}, relaxed = false;
  ctx.items.forEach(function (o) { (pool[o.slot] = pool[o.slot] || []).push(o); });
  var g = function (s) { return pool[s] || []; };
  var inRange = function (o) { return o.dress >= ev.lo && o.dress <= ev.hi; };
  var pick = function (slot) {
    var ok = g(slot), a = ok.filter(inRange);
    if (a.length) return a;
    a = ok.filter(function (o) { return o.dress >= ev.lo - 1 && o.dress <= ev.hi + 1; });
    if (a.length) { relaxed = true; return a; }
    return [];
  };
  var tops = pick('top'), bottoms = pick('bottom'), shoes = pick('shoes');
  /* a neat everyday jacket may go over a dressier outfit when it is cold */
  var layers = g('layer').filter(function (o) { return inRange(o) || (!ev.formal && ev.lo > 1 && wx.hi < 60 && o.type === 'Jacket' && o.dress >= ev.lo - 1); });
  var fresh = function (o) { var d = ctx.lastWorn[o.id]; return d ? Math.min(1.5, daysApart_(d, ctx.date) / 60) : 1.5; };
  var base = function (o) { return -Math.abs(o.dress - ev.ideal) * 1.2 + fresh(o) + ctx.random() * 1.6; };
  var dark = function (o) { return ev.dark && DARK.indexOf(o.color) < 0 ? -5 : 0; };
  var done = [], needLayer = wx.hi < 66;

  tops.forEach(function (t) {
    var tb = base(t) + (ev.dark && ['white', 'light blue', 'gray', 'black'].indexOf(t.color) < 0 ? -4 : 0) + (ev.dark && busy_(t) ? -4 : 0);
    bottoms.forEach(function (b) {
      if (ctx.skips['T:' + t.id + '+' + b.id]) return;
      if (hit_([pc_(t), pc_(b)], ctx.blocked, ctx.strict)) return;
      var s = tb + base(b) + dark(b) + colorFit_(t.color, b.color) * 1.3 - (busy_(t) && busy_(b) ? 3 : 0) - Math.abs(t.dress - b.dress);
      [false, true].forEach(function (wantBlazer) {
        var fits = 0;
        layers.filter(function (l) { return blazer_(l) === wantBlazer; }).forEach(function (l) { var v = score(l); if (v > 0) { fits++; done.push({ top: t, bottom: b, layer: l, score: s + v }); } });
        if (!fits && !wantBlazer) done.push({ top: t, bottom: b, score: s - (ev.blazer >= 4 ? 3 : 0) });
        function score(l) {
          if (!fitsTogether_({ top: t, bottom: b, layer: l })) return -1e9;
          if (hit_([pc_(t), pc_(b), pc_(l)], ctx.blocked, ctx.strict)) return -1e9;
          if (/tuxedo/i.test(l.name) && !ev.formal) return -1e9;
          var suit = l.set && l.set === b.set, v = base(l) + dark(l) + colorFit_(l.color, t.color) - Math.abs(l.dress - b.dress);
          v += suit ? 4 : (wantBlazer && l.color === b.color ? (l.dress >= 4 ? 1 : -1) : colorFit_(l.color, b.color));
          /* half of a suit with other pants looks like a mistake */
          if (wantBlazer && !l.set && /\bsuit\b|tuxedo/i.test(l.name) && l.color !== b.color) return -1e9;
          v += (wantBlazer ? ev.blazer : 0) + (needLayer ? 3 : (wx.hi > 74 ? -4 : -1.5)) - (busy_(l) && (busy_(t) || busy_(b)) ? 2 : 0);
          return v;
        }
      });
    });
  });
  done.sort(function (a, b) { return b.score - a.score; });

  var chosen = [];
  var cap = ev.suits === undefined ? 99 : ev.suits;
  /* The three should look different. A jacket or sweater that is already in another look loses many points, a shirt or pants of the same color a few.
     It still comes back when there is nothing else that fits. */
  var seen = {}; (ctx.seen || []).forEach(function (id) { seen[id] = 1; });
  var alike = function (o, others) {
    var v = (o.layer && seen[o.layer.id] ? 5 : 0) + (seen[o.top.id] ? 1.5 : 0);
    others.forEach(function (c) {
      if (o.layer && c.layer === o.layer) v += 9; else if (o.layer && c.layer && o.layer.color === c.layer.color) v += 1;
      if (c.top.color === o.top.color) v += 3;
      if (c.bottom.color === o.bottom.color) v += 1.5;
    });
    return v;
  };
  /* first: no shared top or pants between the three. then: only new pairs. last: more suits than the event likes, if nothing else is left */
  [[true, true], [false, true], [false, false]].forEach(function (pass) {
    while (chosen.length < want) {
      var others = chosen.concat(taken || []), suits = others.filter(function (c) { return blazer_(c.layer); }).length, top = null, max = -1e9;
      done.forEach(function (o) {
        if (o.score <= max) return; /* it can only lose points from here */
        if (pass[1] && blazer_(o.layer) && suits >= cap) return;
        if (others.some(function (c) { return (c.top === o.top && c.bottom === o.bottom) || (pass[0] && (c.top === o.top || c.bottom === o.bottom)); })) return;
        var v = o.score - alike(o, others); if (v > max) { max = v; top = o; }
      });
      if (!top) break;
      chosen.push(top);
    }
  });
  if (cap < 3) chosen = chosen.filter(function (o) { return !blazer_(o.layer); }).concat(chosen.filter(function (o) { return blazer_(o.layer); })); /* the suit comes last */
  ctx.used = {}; (taken || []).forEach(function (o) { pieces_(o).forEach(function (p) { ctx.used[p.id] = 1; }); });
  chosen.forEach(function (o) { finish_(o, ctx, shoes, g); pieces_(o).forEach(function (p) { ctx.used[p.id] = 1; }); o.why = why_(o, wx); });
  return { outfits: chosen, relaxed: relaxed, noTops: !tops.length, noBottoms: !bottoms.length };
}

/** Adds shoes, belt, socks, tie, coat and hat to a top + pants + layer. */
function finish_(o, ctx, shoes, g) {
  var ev = ctx.event, wx = ctx.weather, r = function () { return ctx.random(); }, again = function (x, n) { return ctx.used && ctx.used[x.id] ? n : 0; }; /* already in another of the three looks */
  if (!o.shoes) o.shoes = best_(shoes.filter(function (s) { return fitsTogether_({ top: o.top, bottom: o.bottom, layer: o.layer, shoes: s }); }), function (s) {
    var c = leather_(s.color), v = -Math.abs(s.dress - o.bottom.dress) * 1.5 + r() + (s.color === 'white' ? 0.5 : colorFit_(c, o.bottom.color));
    if (c === 'brown' && o.bottom.color === 'black') v -= 2;
    if (o.layer && o.layer.type === 'Blazer or suit jacket' && s.type === 'Dress shoes') v += 2;
    if (ev.dark && c !== 'black') v -= 3;
    if (wx.rain > 60 && s.type === 'Boots') v += 1;
    return v - again(s, 1);
  }).item;
  var smart = (o.bottom.dress + o.top.dress) / 2;
  if (!o.belt && ['Sweatpants', 'Shorts'].indexOf(o.bottom.type) < 0) o.belt = best_(g('belt'), function (b) {
    return (o.shoes && leather_(b.color) === leather_(o.shoes.color) ? 4 : 0) - Math.abs(b.dress - smart) + r() * 0.5;
  }).item;
  if (!o.socks && o.shoes && o.shoes.type !== 'Sandals') o.socks = best_(g('socks'), function (s) {
    var v = r() * 0.8 - Math.abs(s.dress - smart) * 0.5;
    if (s.color === 'white') return v + (o.shoes.type === 'Sneakers' ? 3 : -4);
    if (s.color === o.bottom.color) v += 3; else if (s.color === o.shoes.color) v += 2;
    return v + (ev.dark && busy_(s) ? -4 : 0);
  }).item;
  if (!o.tie && ev.tie > 0 && o.layer && o.layer.type === 'Blazer or suit jacket' && o.top.type === 'Dress shirt') {
    var t = best_(g('tie'), function (x) {
      if (bow_(x) && !(ev.formal && /tuxedo/i.test(o.layer.name))) return -1e9; /* a bow tie only with a tuxedo, at weddings and formal events */
      return ev.tie + (bow_(x) ? 6 : 0) + colorFit_(x.color, o.top.color) + colorFit_(x.color, o.layer.color) * 0.7 - (busy_(x) && busy_(o.top) ? 2 : 0) - again(x, 3)
        + (ev.dark && DARK.indexOf(x.color) < 0 ? -9 : 0) + r();
    });
    if (t.item && t.score + again(t.item, 3) > 0) o.tie = t.item;
  }
  if (!o.coat && wx.hi < 50) o.coat = best_(g('coat'), function (c) { return -Math.abs(c.dress - smart) + colorFit_(c.color, o.bottom.color) * 0.5 + r() - again(c, 3); }).item;
  if (!o.hat && ev.hi <= 3) { var h = best_(g('hat'), function (x) { return colorFit_(x.color, o.top.color) + r(); }); if (h.item && h.score > 1) o.hat = h.item; }
}

function cap_(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function why_(o, wx) {
  var a = [], suit = o.layer && o.layer.set && o.layer.set === o.bottom.set;
  if (suit) a.push('The full ' + o.layer.color + ' suit with a ' + o.top.color + ' ' + o.top.type.toLowerCase() + '.');
  else a.push(o.top.color === o.bottom.color ? cap_(o.top.color) + ' on ' + o.bottom.color + ', head to toe.' : cap_(o.top.color) + ' on top against ' + o.bottom.color + ' below.');
  if (o.shoes && o.belt && leather_(o.shoes.color) === leather_(o.belt.color)) a.push('Belt and shoes match.');
  if (o.coat) a.push('Coat for a high of ' + wx.hi + '\u00B0.');
  else if (o.layer && !suit && wx.hi < 66) a.push('The extra layer covers a high of ' + wx.hi + '\u00B0.');
  return a.join(' ');
}
function pc_(o) { return { slot: o.slot, id: o.id, type: o.type }; }
function daysApart_(a, b) { return Math.abs(Date.parse(a) - Date.parse(b)) / 864e5; }
var ORDER = ['hat', 'coat', 'layer', 'top', 'tie', 'belt', 'bottom', 'socks', 'shoes', 'extra'];
function pieces_(o) { return ORDER.filter(function (s) { return o[s]; }).map(function (s) { return o[s]; }); }

/* ---------- picking outfits with AI ---------- */

/** What the page should ask the AI. order: the item behind each number. */
function aiRequest_(ctx, details) {
  var n = {}, list = ctx.items.map(function (o, i) {
    n[o.id] = i + 1;
    return [i + 1, o.type, o.name, o.color + (o.color2 ? '/' + o.color2 : ''), o.pattern, 'dress ' + o.dress, 'warm ' + o.warm, o.set ? 'suit: ' + o.set : ''].join(' | ');
  });
  var not = Object.keys(ctx.blocked).concat(Object.keys(ctx.skips)).filter(function (k) { return k.charAt(0) !== 'I'; }).map(function (k) {
    var a = k.slice(2).split('+'); return n[a[0]] && n[a[1]] ? n[a[0]] + '+' + n[a[1]] : '';
  }).filter(String);
  var wx = ctx.weather, look = settings_().look;
  return { order: ctx.items.map(function (o) { return o.id; }),
    system: 'You are a sharp, practical menswear stylist. You dress one man using only the clothes he owns.',
    text: 'Event: ' + ctx.event.name + (ctx.event.hint ? '. ' + ctx.event.hint : '') +
      (ctx.event.suits !== undefined ? ' At most ' + ctx.event.suits + ' of the outfits may have a suit jacket or blazer.' : '') + (ctx.event.formal ? '' : ' No bow ties, no tuxedo.') + '\nDate: ' + ctx.date + (details ? '\nHis notes on the event: ' + details : '') +
      '\nWeather: high ' + wx.hi + 'F' + (wx.real ? ', low ' + wx.lo + 'F, rain chance ' + wx.rain + '%' : ' (typical for the season, no forecast yet)') +
      (look ? '\nAbout him: ' + look : '') +
      '\n\nHis clothes (number | type | name | color | pattern | dressiness 1 lounge to 5 formal | warmth 1 to 3):\n' + list.join('\n') +
      (not.length ? '\n\nNever put these pairs together, he wore them recently or dislikes them:\n' + not.join(', ') : '') +
      '\n\nGive 5 different outfits, best first, each with a different top + pants pair. Make them clearly different from each other: a different jacket, shirt color and tie each time, as long as he has others that fit the event. Each needs exactly one top (T-shirt, Polo, Casual shirt or Dress shirt), one bottom and one pair of shoes. ' +
      'Add at most one each of layer, coat, tie, belt, socks, hat when they fit the event, weather and season. Below 50F include a coat or warm layer if he has one. A suit jacket goes only with the pants of the same suit. Match belt to shoes. ' +
      'reason: one or two short, plain sentences on why it works for this event and for him. Do not mention item numbers.',
    schema: obj_({ outfits: { type: 'array', items: obj_({ items: { type: 'array', items: { type: 'integer' } }, reason: { type: 'string' } }) } })
  };
}

/** Turns the AI's answer into outfits, dropping anything that breaks a rule. */
function aiOutfits_(ctx, answer, order) {
  var by = {}, out = [], ev = ctx.event, cap = ev.suits === undefined ? 99 : ev.suits;
  ctx.items.forEach(function (o) { by[o.id] = o; });
  ((answer && answer.outfits) || []).forEach(function (x) {
    var o = {}, bad = false;
    (x.items || []).forEach(function (i) { var it = by[order[i - 1]]; if (!it || (o[it.slot] && it.slot !== 'extra')) bad = true; else o[it.slot] = it; });
    /* The app, not the AI, has the last word on the no-repeat rule. */
    if (bad || !o.top || !o.bottom || !fitsTogether_(o)) return;
    if (hit_(pieces_(o).map(pc_), ctx.blocked, ctx.strict) || ctx.skips['T:' + o.top.id + '+' + o.bottom.id]) return;
    if (out.some(function (p) { return p.top === o.top && p.bottom === o.bottom; })) return;
    if (!ev.formal && (bow_(o.tie) || /tuxedo/i.test((o.layer || {}).name || ''))) return;
    if (blazer_(o.layer) && out.filter(function (p) { return blazer_(p.layer); }).length >= cap) return;
    o.why = String(x.reason).slice(0, 320); o.ai = true; out.push(o);
  });
  /* the best three, but one with a jacket or shirt that is already there waits behind the others */
  var pick = [], wait = [];
  out.forEach(function (o) { (pick.some(function (p) { return (o.layer && p.layer === o.layer) || p.top === o.top; }) ? wait : pick).push(o); });
  return pick.concat(wait).slice(0, 3);
}

/**
 * r: {event, date, details, weather, shown: [pair keys already on screen], ask, ai, order, aiError}
 * With a key the page calls twice: first with ask = true to get the question for the AI, then with the AI's answer.
 */
function suggest(r) {
  guard_();
  checkDate_(r.date);
  var s = settings_(), ev = EVENTS.filter(function (e) { return e.id === r.event; })[0];
  if (!ev) throw new Error('Pick an event first.');
  var wears = wears_(), all = items_(), last = {}, skips = {};
  wears.forEach(function (w) { w.pieces.forEach(function (p) { if (w.date <= r.date && (!last[p.id] || last[p.id] < w.date)) last[p.id] = w.date; }); });
  read_('Not for me', SKIP_COLS).forEach(function (k) { skips[k.key] = 1; });
  (r.shown || []).forEach(function (k) { skips[k] = 1; });
  var wx = weather_(r.date, r.weather);
  /* a suit jacket whose own pants are not in the closet at all may go with other pants, or it would never be worn */
  all.forEach(function (o) { if (blazer_(o) && o.set && !all.some(function (p) { return p.slot === 'bottom' && p.set === o.set; })) o.set = ''; });
  var ctx = { event: ev, date: r.date, weather: wx, items: all.filter(function (o) { return o.status === 'ready' && o.slot && seasonOk_(o, wx, r.date); }),
    seen: (r.seen || []).slice(0, 300), blocked: blockedMap_(wears, r.date, s.months, s.strict), strict: s.strict, skips: skips, lastWorn: last, random: Math.random };
  var got = [], notes = [];
  if (r.ask && s.hasKey && ctx.items.length) return { ask: aiRequest_(ctx, String(r.details || '').slice(0, 500)) };
  if (r.ai) got = aiOutfits_(ctx, r.ai, r.order || []);
  if (r.aiError) notes.push(String(r.aiError).slice(0, 200) + ' These picks come from the built-in style rules.');
  var info = { };
  if (got.length < 3) { info = ruleOutfits_(ctx, 3 - got.length, got); got = got.concat(info.outfits); }
  if (info.relaxed && got.length) notes.push('Nothing you have ready fully matches this event, so these are the closest.');
  var have = {}; ctx.items.forEach(function (o) { have[o.slot] = 1; });
  if (got.length && !have.shoes) notes.push('No shoes are ready in your closet yet.');
  var empty = '';
  if (!got.length) {
    if (!have.top || !have.bottom) empty = 'Add at least one ' + (!have.top ? 'shirt or T-shirt' : 'pair of pants') + ' that suits the season to your closet first.';
    else if (info.noTops || info.noBottoms) empty = 'None of your ' + (info.noTops ? 'tops' : 'pants') + ' suit this event and weather. Add some, or check their dressiness in Closet.';
    else if ((r.shown || []).length) empty = 'You have seen every new combination for this event.';
    else empty = 'Every combination for this event was worn less than ' + s.months + (s.months === 1 ? ' month ago' : ' months ago') + (skips && Object.keys(skips).length ? ' or marked not for you' : '') + '. A new shirt or pair of pants opens up more.';
  }
  return { outfits: got.map(function (o) { return { ids: pieces_(o).map(function (x) { return x.id; }), why: o.why, ai: !!o.ai, key: 'T:' + o.top.id + '+' + o.bottom.id }; }),
    weather: ctx.weather, notes: notes, empty: empty };
}

function checkDate_(d) { if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '') || isNaN(Date.parse(d))) throw new Error('Pick a date first.'); }

/** Puts an outfit on the calendar. Refuses a repeat inside the rest period. r: {ids, date, event, details} */
function wearOutfit(r) {
  guard_();
  checkDate_(r.date);
  return locked_(function () {
    var all = items_(), s = settings_(), ps = r.ids.map(function (id) { return pc_(find_(all, id, 'One of these pieces')); });
    var by = {}; ps.forEach(function (p) { by[p.slot] = 1; });
    if (!by.top || !by.bottom) throw new Error('An outfit needs a top and pants.');
    var was = hit_(ps, blockedMap_(wears_(), r.date, s.months, s.strict), s.strict);
    if (was) throw new Error('REPEAT|' + was);
    var w = { id: Utilities.getUuid().slice(0, 13), date: r.date, event: String(r.event || '').slice(0, 60), details: String(r.details || '').slice(0, 200),
      pieces: ps.map(function (p) { return p.slot + ':' + p.id + ':' + p.type; }).join(',') };
    write_('Worn', WEAR_COLS, w);
    w.pieces = ps;
    return publicWear_(w);
  });
}

function removeWear(id) {
  guard_();
  return locked_(function () { drop_([['Worn', find_(wears_(), id, 'That outfit')._row]]); return true; });
}

function notForMe(key, today) {
  guard_();
  if (!/^T:[\w-]+\+[\w-]+$/.test(key)) throw new Error('Could not save that.');
  locked_(function () { write_('Not for me', SKIP_COLS, { key: key, added: today }); });
  return true;
}
