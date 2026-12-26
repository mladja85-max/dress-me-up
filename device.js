/* A closet that lives on this device only: no account, no server. The list and photos are in the browser's own storage (IndexedDB).
   It answers the same questions as the Google script, with the same rules (rules.js). */
var closetBox = null;
function closetDb() {
  closetBox = closetBox || new Promise(function (ok, no) {
    if (!window.indexedDB) return no(new Error('This browser cannot keep a closet. Open the app in Chrome, Edge or Safari, not in a private window.'));
    var r = indexedDB.open('dress-me-up-closet', 1);
    r.onupgradeneeded = function () { ['data', 'pics', 'thumbs'].forEach(function (n) { r.result.createObjectStore(n); }); };
    r.onsuccess = function () { r.result.onclose = function () { closetBox = null; }; r.result.onversionchange = function () { r.result.close(); closetBox = null; }; ok(r.result); };
    r.onerror = function () { no(new Error('This browser does not let the app save anything. Private windows do that. Open it in a normal window.')); };
  });
  closetBox.catch(function () { closetBox = null; });
  return closetBox;
}
/* One step on the storage: all of it is saved, or nothing. body(t) starts the work and returns a function that gives the answer. */
function closetStep(mode, body, again) {
  return closetDb().then(function (db) {
    return new Promise(function (ok, no) {
      var t, err = null, answer;
      try { t = db.transaction(['data', 'pics', 'thumbs'], mode); } catch (e) { closetBox = null; if (again) return no(e); return closetStep(mode, body, true).then(ok, no); } /* phones may drop the connection in the background */
      t.oncomplete = function () { ok(answer()); };
      t.onabort = function () {
        var e = err || t.error; no(e && e.name === 'QuotaExceededError' ? new Error('There is no storage left on this device. Free up some space and try again.') : err || new Error('This device could not save that. Try again.'));
      };
      answer = body(t, function (e) { err = e; t.abort(); });
    });
  });
}
function emptyCloset() { return { tables: { 'Items': [], 'Worn': [], 'Not for me': [] }, props: {} }; }
function onDevice(fn, args) {
  if (fn === 'getThumbs') return closetStep('readonly', function (t) {
    var s = t.objectStore('thumbs'), k = s.getAllKeys(), v = s.getAll();
    return function () { var o = {}; k.result.forEach(function (id, i) { o[id] = v.result[i]; }); return { thumbs: o, next: 0 }; };
  });
  if (fn === 'getPhotos') return closetStep('readonly', function (t) {
    var s = t.objectStore('pics'), q = args[0].map(function (id) { return [id, s.get(id)]; });
    return function () { var o = {}; q.forEach(function (x) { if (x[1].result) o[x[0]] = x[1].result; }); return o; };
  });
  var look = ['boot', 'suggest', 'getKey'].indexOf(fn) >= 0;
  return closetStep(look ? 'readonly' : 'readwrite', function (t, fail) {
    var out, d = t.objectStore('data'), a = d.get('state'), b = t.objectStore('thumbs').getAllKeys(), c = t.objectStore('pics').getAllKeys();
    c.onsuccess = function () {
      try {
        var st = a.result || emptyCloset(); st.keys = { Thumbs: b.result, Photos: c.result }; st.put = []; st.del = [];
        out = closetRules(st)[fn].apply(null, args);
        if (look) return;
        st.del.forEach(function (x) { t.objectStore(x[0]).delete(x[1]); });
        st.put.forEach(function (x) { t.objectStore(x[0]).put(x[2], x[1]); });
        d.put({ tables: st.tables, props: st.props }, 'state');
      } catch (e) { fail(e); }
    };
    return function () { return out; };
  });
}
/* asks the browser not to clear the closet when space runs low */
function keepSafe() { return navigator.storage && navigator.storage.persist ? navigator.storage.persist().catch(function () { return false; }) : Promise.resolve(false); }
function wipeCloset() { return closetStep('readwrite', function (t) { ['data', 'pics', 'thumbs'].forEach(function (n) { t.objectStore(n).clear(); }); return function () { return true; }; }); }

/* ---------- backup file ---------- */
/* Everything but the AI key. Pictures of you in outfits are left out: they can be made again. Photos go in one by one, so a big closet does not fill the memory. */
function makeBackup(events) {
  return closetStep('readonly', function (t) {
    var s = t.objectStore('data').get('state'), th = t.objectStore('thumbs'), k = th.getAllKeys(), v = th.getAll();
    return function () { return { st: s.result || emptyCloset(), keys: k.result, thumbs: v.result }; };
  }).then(function (r) {
    delete r.st.props.AI_KEY;
    var parts = ['{"app":"dress-me-up","v":1,"date":' + JSON.stringify(today()) + ',"events":' + JSON.stringify(events) + ',"tables":' + JSON.stringify(r.st.tables) + ',"props":' + JSON.stringify(r.st.props) + ',"photos":{'], n = 0;
    return r.keys.reduce(function (p, id, i) {
      return p.then(function () { return onDevice('getPhotos', [[id]]); }).then(function (o) { parts.push(new Blob([(n++ ? ',' : '') + JSON.stringify(id) + ':' + JSON.stringify([r.thumbs[i], o[id] || ''])])); });
    }, Promise.resolve()).then(function () { parts.push('}}'); return new Blob(parts, { type: 'application/json' }); });
  });
}
/* Reads a backup file and lets through only what a closet can hold. A file can come from anyone. */
function readBackup(file) {
  var no = new Error('That is not a Dress Me Up backup file.');
  return file.text().then(function (t) {
    var j; try { j = JSON.parse(t); } catch (e) { throw no; }
    if (!j || j.app !== 'dress-me-up' || !j.tables || !Array.isArray(j.tables.Items) || !j.photos) throw no;
    var R = closetRules(emptyCloset()), id = /^[\w-]{1,40}$/, day = /^\d{4}-\d{2}-\d{2}$/, b64 = /^[A-Za-z0-9+\/]+=*$/, st = emptyCloset(), photos = {};
    function row(cols, o) { var r = {}; cols.forEach(function (c) { var v = o[c]; r[c] = typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 2000) : ''; }); return r; }
    function rows(name, cols, good) { return (Array.isArray(j.tables[name]) ? j.tables[name] : []).filter(function (o) { return o && typeof o === 'object'; }).map(function (o) { return row(cols, o); }).filter(good); }
    Object.keys(j.photos).forEach(function (k) { var p = j.photos[k]; if (id.test(k) && Array.isArray(p) && b64.test(p[0]) && b64.test(p[1])) photos[k] = [p[0], p[1]]; });
    var once = {};
    st.tables.Items = rows('Items', R.ITEM_COLS, function (o) {
      if (!id.test(o.id) || once[o.id] || !photos[o.id]) return false; once[o.id] = 1;
      if (!Object.prototype.hasOwnProperty.call(R.TYPES, o.type)) { o.type = ''; o.status = 'sort'; } else if (o.status !== 'laundry') o.status = 'ready';
      if (R.COLORS.indexOf(o.color) < 0) o.color = 'gray'; if (R.COLORS.indexOf(o.color2) < 0) o.color2 = ''; if (R.PATTERNS.indexOf(o.pattern) < 0) o.pattern = 'solid';
      return true;
    });
    st.tables.Worn = rows('Worn', R.WEAR_COLS, function (o) { return id.test(o.id) && day.test(o.date) && o.pieces.split(',').every(function (p) { var a = p.split(':'); return a.length === 3 && /^[a-z]+$/.test(a[0]) && id.test(a[1]) && R.TYPES[a[2]]; }); });
    st.tables['Not for me'] = rows('Not for me', R.SKIP_COLS, function (o) { return /^T:[\w-]+\+[\w-]+$/.test(o.key); });
    var p = j.props || {}; ['CITY', 'LAT', 'LON', 'MONTHS', 'STRICT', 'LOOK'].forEach(function (k) { if (typeof p[k] === 'string') st.props[k] = p[k].slice(0, 600); });
    if (!isFinite(st.props.LAT) || !isFinite(st.props.LON)) { delete st.props.CITY; delete st.props.LAT; delete st.props.LON; }
    if (photos.me) st.props.HAS_ME = '1';
    var ev = (Array.isArray(j.events) ? j.events : []).filter(function (e) { return e && /^my-[\w-]{1,40}$/.test(e.id) && typeof e.name === 'string' && /^[a-z]{1,20}$/.test(e.base); }).map(function (e) { return { id: e.id, name: e.name.slice(0, 30), base: e.base }; });
    return { st: st, photos: photos, events: ev, date: day.test(j.date) ? j.date : '', count: st.tables.Items.length };
  });
}
/* the closet on this device is replaced in one step: if anything fails, the old one stays */
function putBackup(b) {
  return closetStep('readwrite', function (t) {
    var d = t.objectStore('data'), q = d.get('state');
    q.onsuccess = function () {
      var key = q.result && q.result.props.AI_KEY; if (key) b.st.props.AI_KEY = key;
      ['pics', 'thumbs'].forEach(function (n) { t.objectStore(n).clear(); });
      Object.keys(b.photos).forEach(function (id) { t.objectStore('thumbs').put(b.photos[id][0], id); t.objectStore('pics').put(b.photos[id][1], id); });
      d.put(b.st, 'state');
    };
    return function () { return b.count; };
  });
}
