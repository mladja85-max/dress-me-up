/* Makes rules.js, the outfit rules for closets that live on the phone itself, from apps-script/Code.gs.
   Run after every change to Code.gs:  node tools/make-rules.js   (add --check to only compare) */
var fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
var gs = fs.readFileSync(path.join(root, 'apps-script/Code.gs'), 'utf8').replace(/\r/g, '');
function part(from, to) { var a = gs.indexOf(from), b = to ? gs.indexOf(to, a) : gs.length; if (a < 0 || b < 0) throw new Error('Not found: ' + from); return gs.slice(a, b); }
var out = '/* Made by tools/make-rules.js from apps-script/Code.gs. Do not edit here. */\n' +
  '/* st: {tables: {Items, Worn, "Not for me"}, props, keys: {Thumbs, Photos}, put: [[store, id, data]], del: [[store, id]]} */\n' +
  'function closetRules(st) {\n' +
  "function guard_() {}\nfunction locked_(fn) { return fn(); }\nfunction db_() { return ''; }\n" +
  "var Utilities = { getUuid: function () { return newId() + '-0'; } };\n" +
  'var PROPS = { getProperties: function () { return st.props; }, getProperty: function (k) { return st.props[k] || null; }, setProperty: function (k, v) { st.props[k] = String(v); }, setProperties: function (o) { for (var k in o) st.props[k] = String(o[k]); }, deleteProperty: function (k) { delete st.props[k]; } };\n' +
  'function props_() { return PROPS; }\n' +
  "function text_(v) { return String(v === undefined || v === null ? '' : v); }\n" +
  'function row_(cols, o) { var r = {}; cols.forEach(function (c) { r[c] = text_(o[c]); }); return r; }\n' +
  'function read_(name, cols) { return st.tables[name].map(function (o, i) { var r = row_(cols, o); r._row = i; return r; }); }\n' +
  'function write_(name, cols, o, row) { if (row === undefined) st.tables[name].push(row_(cols, o)); else st.tables[name][row] = row_(cols, o); }\n' +
  "function append_(id, rows) { rows.forEach(function (r) { if (r[0] === 'Thumbs') st.put.push(['thumbs', r[1].id, r[1].data]); else if (r[0] === 'Photos') st.put.push(['pics', r[1].id, PHOTO_COLS.slice(1).map(function (c) { return r[1][c] || ''; }).join('')]); else write_(r[0], SHEETS[r[0]][1], r[1]); }); }\n" +
  'function ids_(name) { return st.keys[name].map(function (id) { return { id: id, row: id }; }); }\n' +
  "function drop_(rows) { rows.forEach(function (r) { if (r[0] === 'Thumbs') st.del.push(['thumbs', r[1]]); else if (r[0] === 'Photos') st.del.push(['pics', r[1]]); else st.tables[r[0]].splice(r[1], 1); }); }\n\n" +
  part('var TYPES = {', '/* ---------- page ---------- */') +
  part('function rowsOf_(', '/** Small pictures, a batch at a time') +
  part('/** Your own photo. The pictures made', '') +
  '\nreturn { boot: boot, saveSettings: saveSettings, getKey: getKey, addItem: addItem, saveItem: saveItem, deleteItem: deleteItem, saveMe: saveMe, saveLook: saveLook,\n' +
  '  suggest: suggest, wearOutfit: wearOutfit, removeWear: removeWear, notForMe: notForMe, TYPES: TYPES, COLORS: COLORS, PATTERNS: PATTERNS, ITEM_COLS: ITEM_COLS, WEAR_COLS: WEAR_COLS, SKIP_COLS: SKIP_COLS };\n}\n';
var file = path.join(root, 'rules.js');
if (process.argv[2] === '--check') { if (fs.readFileSync(file, 'utf8') !== out) { console.log('rules.js is out of date'); process.exit(1); } console.log('rules.js matches Code.gs'); }
else fs.writeFileSync(file, out);
