/* Dress Me Up. This file holds nothing personal: closets, links and codes are kept only on each person's own devices.
   A closet lives on the device itself (device.js) or in a person's own Google account (apps-script). */
var S = null, thumbs = {}, tab = 'dress', filter = 'all', up = null;
var D = { event: '', date: today(), details: '', res: null, shown: [], busy: false };
var $ = function (id) { return document.getElementById(id); };

/* ---------- your private connection ---------- */
var LINK = 'dress-me-up-link', CODE = 'dress-me-up-code', installer = null;
function keep(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); return true; } catch (e) { return false; } }
function kept(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
var link = kept(LINK), code = kept(CODE);
var HOME = 'dress-me-up-home', SAVED = 'dress-me-up-backup', here = kept(HOME) === 'device'; /* here: the closet is on this device */
var UA = navigator.userAgent, APPLE = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
var PLACE = /iPhone|Android.*Mobile/.test(UA) ? 'phone' : APPLE || /Android/.test(UA) ? 'tablet' : 'computer';
function installed() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
function appLink() { return location.origin + location.pathname; }
function goodLink(u) { return /^https:\/\/script\.google\.com\/macros\/(u\/\d+\/)?s\/[\w-]+\/exec$/.test(u); }
function goodCode(c) { return /^[0-9a-f]{64}$/.test(c); }
/* a device link carries both after the #, which browsers never send to any server */
function readDevice(t) {
  var m = /#c=([\w-]+)/.exec(t); if (!m) return null;
  try { var a = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')).split('|'); return goodLink(a[0]) && goodCode(a[1]) ? a : null; } catch (e) { return null; }
}
function deviceLink() { return location.origin + location.pathname + '#c=' + btoa(link + '|' + code).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }

/* ---------- invitations: only the owner of the Google closet can let someone in ---------- */
var PASS = 'dress-me-up-pass', SELF = 'dress-me-up-device', invited = '';
function b64u(t) { return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function inviteLink(t) { return appLink() + '#i=' + b64u(link + '|' + t); }
function readInvite(t) {
  var m = /#i=([\w-]+)/.exec(t); if (!m) return null;
  try { var a = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')).split('|'); return goodLink(a[0]) && /^[0-9a-f-]{13}\.[0-9a-f]{32}$/.test(a[1]) ? a : null; } catch (e) { return null; }
}
/* Every request has a time limit, until the last byte is in. Without one, a stalled connection keeps the app waiting forever. */
function timed(url, o, sec) {
  var c = new AbortController(), late = false, t = setTimeout(function () { late = true; c.abort(); }, sec * 1000); o.signal = c.signal;
  return fetch(url, o).then(function (r) { return r.text().then(function (x) { clearTimeout(t); return { status: r.status, text: x }; }); }).catch(function (e) { clearTimeout(t); throw late ? new Error('SLOW') : e; });
}
/* asks the owner's script to use up the invitation. Nothing else is sent. */
function redeem() {
  if (kept(PASS)) return Promise.resolve();
  var a = readInvite(invited), d = kept(SELF); if (!a) return Promise.reject(new Error('You need an invitation to start.'));
  if (!d) { d = newId(); keep(SELF, d); }
  return timed(a[0], { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn: 'redeem', args: [a[1], d] }) }, 40).then(function (r) { return JSON.parse(r.text); })
    .catch(function () { throw new Error('The invitation could not be checked. Check your internet and try again.'); }).then(function (j) {
      if (j.v === true) { invited = ''; keep(PASS, '1'); return; }
      throw new Error(j.e === 'USED' ? 'This invitation was already used on another device. Ask for a new one.' : j.e === 'NOINVITE' ? 'This invitation is no longer good. Ask for a new one.' : 'Invitations are not switched on yet. Ask the person who invited you.');
    });
}
function send(fn, args, tries) {
  return timed(link, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ code: code, fn: fn, args: args }) }, fn === 'suggest' || fn === 'boot' ? 30 : 60).then(function (r) {
    try { return JSON.parse(r.text); } catch (e) { throw new Error('PAGE'); }
  }).catch(function (e) {
    /* only questions are asked again; anything that saves is not, so nothing is saved twice */
    if (tries > (fn === 'suggest' ? 1 : 0) && /^(boot|get|suggest)/.test(fn)) return new Promise(function (ok) { setTimeout(ok, 1500); }).then(function () { return send(fn, args, tries - 1); });
    if (e.message === 'SLOW') throw new Error(/^(boot|get|suggest|invites)/.test(fn) ? 'Your closet took too long to answer. Check your internet and try again.' : 'Your closet took too long to answer. Close and reopen the app to see if it was saved before you try again.');
    throw new Error(e.message === 'PAGE' ? 'Your Google script did not answer. Check that it is deployed with access set to Anyone.' : 'No connection to your closet. Check your internet and try again.');
  });
}
function run(fn) {
  if (here) return onDevice(fn, [].slice.call(arguments, 1));
  return send(fn, [].slice.call(arguments, 1), 2).then(function (j) {
    if (j.e === 'CODE') { code = ''; keep(CODE, ''); lock('That code is not right, or it was changed. Paste the current one.'); throw new Error('This device needs the secret code.'); }
    if (j.e) throw new Error(j.e);
    return j.v;
  });
}
function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function today() { return ymd(new Date()); }
function utc(s) { var a = s.split('-'); return Date.UTC(a[0], a[1] - 1, a[2]); }
function days(a, b) { return Math.round((utc(b) - utc(a)) / 864e5); }
function nice(s) { var a = s.split('-'); return new Date(a[0], a[1] - 1, a[2]).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: a[0] === today().slice(0, 4) ? undefined : 'numeric' }); }
/* first day an outfit may come back: the day after the full rest period */
function freeOn(s, m) {
  var a = s.split('-').map(Number), i = a[0] * 12 + a[1] - 1 + m, y = Math.floor(i / 12), mo = i % 12;
  var last = new Date(y, mo + 1, 0).getDate();
  return ymd(new Date(y, mo, Math.min(a[2], last) + 1));
}
function item(id) { return S.items.filter(function (x) { return x.id === id; })[0]; }
function src(id) { return thumbs[id] ? 'data:image/jpeg;base64,' + thumbs[id] : ''; }
function pic(id, alt) { return src(id) ? '<img alt="' + esc(alt || '') + '" src="' + src(id) + '">' : ''; }
function msg(e) {
  var t = (e && e.message) || String(e);
  t = t.replace(/^(Error|Exception):\s*/, '');
  if (t.indexOf('REPEAT|') === 0) return 'You wore this combination on ' + nice(t.slice(7)) + '. It has to rest ' + months(S.settings.months) + '. Swap the top or the pants.';
  return t;
}
function months(n) { return n + (Number(n) === 1 ? ' month' : ' months'); }
var tt;
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(function () { $('toast').hidden = true; }, 4500); }
function opts(list, cur, blank) { return (blank !== undefined ? '<option value="">' + esc(blank) + '</option>' : '') + list.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); }
function open_(html, look) { $('dlg').className = look || ''; $('sheet').innerHTML = html; if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; }
function head(t) { return '<div class="head"><h2>' + esc(t) + '</h2><button class="close" data-do="close">Close</button></div>'; }
function shut() { if ($('dlg').open) $('dlg').close(); }

var ICON = {
  plus: 'M12 5v14M5 12h14',
  own: 'M12 21s7-6.200 7-11.500a7 7 0 1 0-14 0C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  dress: 'M12 9V7.500a2.200 2.200 0 1 1 2.200-2.200M12 9l8.600 6.300c1.200.9.600 2.700-.9 2.700H4.300c-1.500 0-2.100-1.800-.9-2.700z',
  closet: 'M5 3h14a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM12 3v17M9.500 11v2M14.500 11v2M7 20v2M17 20v2',
  worn: 'M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.6-3.600 3.600-5.500 7.500-5.500s6.900 1.900 7.500 5.500',
  church: 'M12 2v6M10 4h4M12 8l5 4v9H7v-9zM7 14l-4 2v5h4M17 14l4 2v5h-4M12 21v-4',
  wedding: 'M9 20a5.500 5.500 0 1 0 0-11 5.500 5.500 0 0 0 0 11zM15 20a5.500 5.500 0 1 0-3-10M7 4h4l1 2-3 3-3-3z',
  gala: 'M12 3l2.200 6.300L21 12l-6.800 2.700L12 21l-2.200-6.300L3 12l6.800-2.700z',
  sport: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8l3.800 2.800-1.400 4.400H9.600l-1.400-4.400zM12 3v5M20.500 10l-4.700.8M17.300 19l-2.900-3.800M6.700 19l2.900-3.800M3.500 10l4.700.8',
  work: 'M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18',
  dinner: 'M7 3h10l-.6 6a4.400 4.400 0 0 1-8.800 0zM12 13.500V21M8.500 21h7M7.400 8h9.200',
  party: 'M4 20l4.500-12L16 15.500zM14 4c1.500 1.500 1.500 3 0 4.500M20 10c-1.500-1-3-1-4.500.5M19 4l.01 0M20 15l.01 0M10 3l.01 0',
  theater: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
  casual: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  funeral: 'M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 6c0-4 5-3.500 4.500 0 3.500.5 2.500 5-1.500 4.500M12 6c0-4-5-3.500-4.500 0-3.500.5-2.500 5 1.500 4.500M12 12v9M12 18c1-2.500 3-3 5-3',
  top: 'M8.500 3L3 6l2 5 2.500-1V21h9V10l2.500 1 2-5-5.500-3a3.500 3.500 0 0 1-7 0z',
  layer: 'M8 3L4 6 3 20h4l.5-7M16 3l4 3 1 14h-4l-.5-7M8 3l4 6 4-6zM7 13v8h10v-8M12 9v12',
  bottom: 'M7 3h10l1.500 18H14l-2-11-2 11H5.500zM7 6h10',
  cam: 'M4 8h3l1.500-2.500h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z',
  pics: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 16l4.500-4.500 4 4 2.500-2.500 5 5M15.500 9l.01 0',
  shoes: 'M3 8v9h18v-2c0-2-2-2.500-4.500-3L11 8c-1 1.500-3 2-5 1.500zM3 14h18M12 9.500l-1 1.500M14.500 11l-1 1.500'
};
function ic(n) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICON[n] + '"/></svg>'; }
$('tabs').innerHTML = [['dress', 'Dress me'], ['closet', 'Closet'], ['worn', 'Worn'], ['me', 'Me']].map(function (t) { return '<button data-tab="' + t[0] + '">' + ic(t[0]) + t[1] + '</button>'; }).join('');
function tile(id) { return '<i class="ph">' + pic(id) + '</i>'; }

/* ---------- screens ---------- */
function draw() {
  if (tab !== 'closet') sel = null;
  $('nav').hidden = !!sel; $('movebar').hidden = !sel; if (sel) $('movebar').innerHTML = '<b>' + chosen().length + ' selected</b><button data-do="unselect">Cancel</button><button class="go" data-do="movesheet">Move to</button>';
  $('face').hidden = false; $('face').innerHTML = pic('me') || ic('me');
  document.querySelectorAll('nav button').forEach(function (b) { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('main').innerHTML = ({ dress: vDress, closet: vCloset, worn: vWorn, me: vMe })[tab]();
}
function has(slot) { return S.items.some(function (i) { return i.slot === slot && i.status === 'ready'; }); }

/* Your own events. Each borrows the rules of a built-in one, and its name goes to the AI stylist. Kept on this device. */
var MINE = 'dress-me-up-events', STYLES = [['casual', 'Relaxed: jeans, T-shirt, sneakers'], ['party', 'Smart casual: nice shirt, neat pants'], ['church', 'Dressy: dress shirt, maybe a jacket'], ['gala', 'Formal: suit']];
function mine() { try { var l = JSON.parse(kept(MINE) || '[]'); return Array.isArray(l) ? l.filter(function (e) { return e && e.name && e.base; }) : []; } catch (e) { return []; } }
/* Built-in events you removed. Only hidden, so they can come back. Kept on this device. */
var HIDDEN = 'dress-me-up-hidden';
function hidden() { return kept(HIDDEN).split(',').filter(Boolean); }
function events() { var x = hidden(); return S.events.filter(function (e) { return x.indexOf(e.id) < 0; }).concat(mine()); }
function bringBack(id) { return keep(HIDDEN, hidden().filter(function (x) { return x !== id; }).join(',')); }
function aiSay() { return stylist() ? 'On. Reads your details and coloring, about 2 to 3 cents each time.' : 'Off. Picks are free, from the built-in style rules.'; }
function eventSheet() {
  open_(head('Add your own event') + '<label for="v_name">What is it?</label><input id="v_name" maxlength="30" placeholder="Bowling" autocomplete="off"><label for="v_base">How do people dress there?</label><select id="v_base">' +
    STYLES.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('') + '</select><button class="btn" style="margin-top:20px" data-do="addevent">Add event</button>' +
    (hidden().length ? '<h3 style="margin:26px 0 10px">Bring back a removed event</h3><div class="events">' + S.events.filter(function (e) { return hidden().indexOf(e.id) >= 0; }).map(function (e) { return '<button data-do="unhide" data-v="' + e.id + '">' + ic(ICON[e.id] ? e.id : 'own') + '<span>' + esc(e.name) + '</span></button>'; }).join('') + '</div>' : ''));
  $('v_name').focus();
}
/* Off: outfits come from the built-in style rules and cost nothing. On: Google AI picks, for a few cents. Kept on this device. */
var STYLIST = 'dress-me-up-stylist';
function stylist() { return S.settings.hasKey && kept(STYLIST) === 'on'; }
function vDress() {
  var h = '<h1>Where are you going?</h1>';
  if (!has('top') || !has('bottom')) {
    return h + '<div class="note">Your closet needs at least one top and one pair of pants before the app can dress you. The more you add, the longer it goes without repeating.' + (S.items.some(function (i) { return i.status === 'sort'; }) ? ' Some of your photos are still waiting to be sorted.' : '') + '</div><button class="btn" data-tab="closet">Add clothes</button>';
  }
  h = '<div class="split"><section>' + h + '<div class="events">' + events().map(function (e) { return '<button data-do="event" data-v="' + e.id + '" aria-pressed="' + (D.event === e.id) + '">' + ic(ICON[e.id] ? e.id : 'own') + '<span>' + esc(e.name) + '</span></button>'; }).join('') + '<button class="own" data-do="newevent">' + ic('plus') + '<span>Something else</span></button></div>' +
    events().filter(function (e) { return e.id === D.event; }).map(function (e) { return '<button class="link" data-do="dropevent">Remove ' + esc(e.name) + '</button>'; }).join('') +
    '<div class="row"><div><label for="d1">Date</label><input type="date" id="d1" value="' + D.date + '"></div>' +
    '<div><label for="d2">Details</label><input id="d2" maxlength="300" placeholder="Outdoors" value="' + esc(D.details) + '"></div></div>' +
    (S.settings.hasKey ? '<label class="check pick"><input type="checkbox" role="switch" id="ai"' + (stylist() ? ' checked' : '') + '><span><b>AI stylist</b><span class="soft" id="aisay">' + aiSay() + '</span></span></label>' : '') +
    '<button class="btn" style="margin:18px 0 24px" data-do="go"' + (D.busy ? ' disabled' : '') + '>' + (D.busy ? D.step : 'Dress me') + '</button>' + (D.busy ? '<button class="link" style="margin:-12px 0 16px" data-do="halt">Stop</button>' : '') + '</section><div id="res">' + vRes() + '</div></div>';
  return h;
}
function vRes() {
  if (D.busy) return '<div class="look wait"><div class="lay">' + ['m3', 'm3', 'm3', '', '', '', ''].map(function (c) { return '<div class="pc ' + c + '"><i class="ph"></i></div>'; }).join('') + '</div></div>';
  var r = D.res; if (!r) return '';
  var w = r.weather, h = '';
  h += '<p class="soft">' + esc(nice(D.rdate)) + (w.real ? ', high ' + w.hi + '\u00B0, low ' + w.lo + '\u00B0' + (w.rain > 30 ? ', ' + w.rain + '% chance of rain' : '') : ', dressed for a typical high of ' + w.hi + '\u00B0 this time of year') + '</p>';
  h += r.notes.map(function (n) { return '<div class="note">' + esc(n) + '</div>'; }).join('');
  h += r.outfits.map(vLook).join('');
  if (r.empty) h += '<div class="note">' + esc(r.empty) + '</div>';
  if (r.outfits.length) h += '<button class="btn quiet" data-do="more"' + (D.busy ? ' disabled' : '') + '>Show different outfits</button>';
  else if (D.shown.length) h += '<button class="btn quiet" data-do="go">Start over</button>';
  return h;
}
function vLook(o, i) {
  var big = 0, main = ['layer', 'top', 'bottom'];
  var ps = o.ids.map(item).filter(Boolean);
  ps.sort(function (a, b) { return rank(a) - rank(b); });
  function rank(p) { var k = main.indexOf(p.slot); return k < 0 ? 9 : k; }
  var n = ps.filter(function (p) { return rank(p) < 9; }).length;
  var html = ps.map(function (p) {
    var b = rank(p) < 9 && n === 2;
    return '<button class="pc' + (rank(p) < 9 ? (b ? ' m2' : ' m3') : '') + '" data-do="swap" data-i="' + i + '" data-v="' + p.id + '" aria-label="Open ' + esc(p.name) + '">' + tile(p.id) + '<span>' + esc(p.name) + wasTag(p.id, o.wid) + '</span></button>';
  }).join('');
  return '<article class="look"><h2>Look ' + (i + 1) + '</h2>' + (o.image && !o.flat ? '<img class="onme" alt="You wearing this outfit" src="' + o.image + '">' : '<div class="lay">' + html + '</div>') +
    '<p>' + esc(o.why) + '</p>' + wornNote(o) +
    (o.done ? '<p><b>Saved for ' + esc(nice(o.done)) + '.</b> It rests until ' + esc(nice(freeOn(o.done, S.settings.months))) + '.</p>'
      : '<div class="row"><button class="btn small" data-do="wear" data-i="' + i + '">Wear this</button>' +
        (o.image ? '<button class="btn quiet small" data-do="flip" data-i="' + i + '">' + (o.flat ? 'Show on me' : 'Show pieces') + '</button>'
          : '<button class="btn quiet small" data-do="onme" data-i="' + i + '"' + (o.making ? ' disabled' : '') + '>' + (o.making ? 'Dressing you' : 'See it on me') + '</button>') + '</div>' +
        '<div style="display:flex;gap:22px;margin:6px 2px -6px"><button class="link" data-do="nope" data-i="' + i + '">Not for me</button>' +
        (o.image ? '<button class="link" data-do="again" data-i="' + i + '"' + (o.making ? ' disabled' : '') + '>' + (o.making ? 'Making a new picture' : 'New picture') + '</button>' + (FACE === '' ? '<button class="link" data-do="tome">Not your face?</button>' : '') : '') + '</div>') + '</article>';
}
var GROUPS = [['suit', 'Suits'], ['Dress shirt', 'Dress shirts'], ['Casual shirt', 'Casual shirts'], ['Polo', 'Polos'], ['T-shirt', 'T-shirts'], ['layer', 'Jackets and hoodies'], ['bottom', 'Pants'], ['shoes', 'Shoes'], ['coat', 'Coats'], ['socks', 'Socks'], ['belt', 'Belts'], ['tie', 'Ties'], ['hat', 'Hats'], ['watch', 'Watches'], ['extra', 'Accessories']];
var BLAZER = 'Blazer or suit jacket';
/* Where a piece shows in the closet. Suits: suit jackets and blazers, plus the pants that carry a suit name. Watches count as accessories in the outfit rules. */
function section(i) {
  if (i.slot === 'extra') return i.set === 'watch' || (i.set !== 'other' && /\bwatch(es)?\b|chronograph/i.test(i.name)) ? 'watch' : 'extra';
  if (i.slot === 'top') return i.type; /* each kind of shirt has its own section */
  return i.type === BLAZER || (i.slot === 'bottom' && i.set) ? 'suit' : i.slot;
}
function kinds(s) { return S.types[s] ? [s] : s === 'watch' || s === 'extra' ? ['Accessory'] : s === 'suit' ? [BLAZER] : Object.keys(S.types).filter(function (t) { return S.types[t].slot === s && t !== BLAZER; }); }

/* ---------- sorting by hand, one photo after another ---------- */
var KINDS = [['Shirts', ['T-shirt', 'Polo', 'Casual shirt', 'Dress shirt']], ['Over a shirt', ['Sweater', 'Hoodie', 'Jacket', BLAZER, 'Coat']], ['Pants', ['Dress pants', 'Casual pants', 'Jeans', 'Sweatpants', 'Shorts']],
  ['Shoes', ['Dress shoes', 'Casual shoes', 'Sneakers', 'Boots', 'Sandals']], ['Everything else', ['Socks', 'Belt', 'Tie', 'Hat', 'Watch', 'Accessory']]], later = {}, stale = false;
function sortSheet() {
  var l = S.items.filter(function (i) { return i.status === 'sort' && !later[i.id]; }), i = l[0];
  if (!i) { var left = Object.keys(later).length; later = {}; shut(); draw(); return toast(left ? 'Done. The ones you skipped are still waiting' : 'All sorted'); }
  open_(head('What is this?') + '<div class="sorter"><div><img id="big" alt="Piece to sort" src="' + src(i.id) + '"><p class="soft">' + (l.length === 1 ? 'Last one' : l.length + ' left') + '</p></div><div>' +
    KINDS.map(function (g) { return '<h3>' + g[0] + '</h3><div class="kinds">' + g[1].map(function (t) { return '<button data-do="sortas" data-i="' + i.id + '" data-v="' + t + '">' + t + '</button>'; }).join('') + '</div>'; }).join('') +
    '<div class="row"><div><label for="s_color">Main color</label><select id="s_color">' + opts(S.colors, i.color) + '</select></div><div><label for="s_pattern">Pattern</label><select id="s_pattern">' + opts(S.patterns, i.pattern) + '</select></div></div>' +
    '<p class="soft" style="margin-top:6px">The color is read from the photo. Fix it before you tap the kind.</p><button class="link" data-do="sortskip" data-v="' + i.id + '">Skip</button> &nbsp; <button class="link" data-do="sortdel" data-v="' + i.id + '">Delete this photo</button></div></div>', 'view');
  run('getPhotos', [i.id]).then(function (r) { var b = $('big'), n = document.querySelector('[data-do=sortskip]'); if (b && n && n.dataset.v === i.id && r[i.id]) b.src = 'data:image/jpeg;base64,' + r[i.id]; }, function () {});
}
function sortAs(b) {
  var watch = b.dataset.v === 'Watch', type = watch ? 'Accessory' : b.dataset.v, t = S.types[type], c = $('s_color').value, name = watch ? 'watch' : type === BLAZER ? 'blazer' : type === 'T-shirt' ? type : type.toLowerCase();
  document.querySelectorAll('.kinds button').forEach(function (x) { x.disabled = true; });
  run('saveItem', { id: b.dataset.i, type: type, name: c.charAt(0).toUpperCase() + c.slice(1) + ' ' + name, color: c, pattern: $('s_pattern').value, dress: t.dress, warm: t.warm, set: watch ? 'watch' : '' }).then(function (n) {
    S.items = S.items.map(function (x) { return x.id === n.id ? n : x; }); stale = true; if ($('dlg').open) sortSheet(); else refresh();
  }, function (e) { document.querySelectorAll('.kinds button').forEach(function (x) { x.disabled = false; }); shut(); toast(msg(e)); });
}

/* ---------- moving pieces between sections ---------- */
var sel = null; /* ids picked for moving, or null when not picking */
function chosen() { return S.items.filter(function (i) { return sel && sel[i.id]; }); }
function moveSheet() {
  var l = chosen(); if (!l.length) return toast('Tap the pieces you want to move first');
  open_(head(l.length === 1 ? 'Move ' + l[0].name : 'Move ' + l.length + ' pieces') + '<div class="events">' + GROUPS.map(function (g) {
    return '<button data-do="moveto" data-v="' + g[0] + '"' + (l.every(function (i) { return section(i) === g[0]; }) ? ' disabled' : '') + '><span>' + g[1] + '</span></button>';
  }).join('') + '</div>');
}
function suitName(i) { var n = i.name.replace(/\b(suit|tuxedo|blazer|jacket|dress|pants|trousers|slacks|two-piece|tailored)\b/gi, '').replace(/\s+/g, ' ').trim() || i.color; return n.charAt(0).toUpperCase() + n.slice(1) + ' suit'; }
function freshName(n) { var k = n, c = 2; while (S.items.some(function (i) { return i.set.toLowerCase() === k.toLowerCase(); })) k = n + ' ' + c++; return k; }
function moveTo(s) {
  var l = chosen(), pants = l.filter(function (i) { return i.slot === 'bottom'; }), ks = kinds(s);
  if (s === 'suit' && pants.length) {
    /* pants need to know which jacket they go with */
    var here = l.filter(function (i) { return i.slot !== 'bottom'; }), jackets = here.length ? here : S.items.filter(function (i) { return i.type === BLAZER; });
    return open_(head(pants.length === 1 ? 'Which jacket goes with these pants?' : 'Which jacket goes with these ' + pants.length + ' pants?') + (jackets.length ? '<div class="grid">' + jackets.map(function (i) {
      return '<button class="pc" data-do="pair" data-v="' + i.id + '" aria-label="' + esc(i.name) + '">' + tile(i.id) + '<span>' + esc(i.name) + (i.set ? '<small>' + esc(i.set) + '</small>' : '') + '</span></button>';
    }).join('') + '</div>' : '<p>There are no suit jackets in your closet yet.</p>') + '<button class="btn quiet small" style="margin-top:16px" data-do="pair" data-v="">The jacket is not here yet</button>');
  }
  if (ks.length > 1) return open_(head('What kind?') + '<div class="events">' + ks.map(function (t) { return '<button data-do="kind" data-v="' + esc(t) + '"><span>' + esc(t) + '</span></button>'; }).join('') + '</div>');
  moveAll(l.map(function (i) { return change(i, ks[0], s === 'watch' ? 'watch' : s === 'extra' ? 'other' : s === 'suit' && i.slot !== 'extra' ? i.set : ''); }));
}
/* a new kind brings its usual dressiness and warmth; the same kind keeps what you set */
function change(i, type, set) { var d = { id: i.id, type: type, set: set }; if (type !== i.type) { d.dress = S.types[type].dress; d.warm = S.types[type].warm; } return d; }
function pair(id) {
  var j = id && item(id), l = chosen(), out = [], name = j ? j.set || freshName(suitName(j)) : '';
  if (j && (!j.set || j.type !== BLAZER)) out.push(change(j, BLAZER, name));
  l.forEach(function (i) {
    if (j && i.id === j.id) return;
    out.push(i.slot === 'bottom' ? change(i, 'Dress pants', name || freshName(suitName(i))) : change(i, BLAZER, i.slot === 'extra' ? '' : i.set));
  });
  moveAll(out);
}
function moveAll(l) {
  if (up) return toast('Wait until the photos are added');
  var bad_ = '', n = 0; shut(); sel = null;
  work(l, 'Moving', function (d) { return run('saveItem', d).then(function (x) { n++; S.items = S.items.map(function (y) { return y.id === x.id ? x : y; }); }, function (e) { bad_ = msg(e); }); })
    .then(function () { toast(bad_ ? 'Moved ' + n + ' of ' + l.length + '. ' + bad_ : 'Moved ' + n + (n === 1 ? ' piece' : ' pieces')); });
}
function pieceTile(i) {
  return '<button class="pc' + (i.status === 'laundry' ? ' wash' : '') + (sel && sel[i.id] ? ' on' : '') + '" data-do="' + (sel ? 'pick' : 'edit') + '"' + (sel ? ' aria-pressed="' + !!sel[i.id] + '"' : '') + ' data-v="' + i.id + '" aria-label="' + esc(i.name) + '">' + tile(i.id) +
    (bad[i.id] ? '<b>Retake</b>' : i.status === 'laundry' ? '<b>In the wash</b>' : '') + '<span>' + esc(i.status === 'sort' ? 'Not sorted yet' : i.name) + (section(i) === 'suit' && i.set ? '<small>' + esc(i.set) + '</small>' : '') + '</span></button>';
}
function adders() {
  return '<button class="btn" data-do="camera">' + ic('cam') + 'Take photos</button><label class="btn quiet filebtn">' + ic('pics') + 'From gallery<input type="file" id="files" accept="image/*" multiple aria-label="Choose photos from your gallery"></label>';
}
function vCloset() {
  var k = S.settings.hasKey, n = S.items.length, wait = S.items.filter(function (i) { return i.status === 'sort'; });
  var h = (n && !up ? '<div class="ctop">' : '') + '<h1>' + (n ? n + (n === 1 ? ' piece' : ' pieces') + ' in your closet' : 'Let\'s fill your closet') + '</h1>';
  if (up) h += '<div class="panel"><p id="upt">' + up.verb + ' ' + Math.min(up.total, up.done + 1) + ' of ' + up.total + '. Keep the app open.</p><progress max="' + up.total + '" value="' + up.done + '"></progress></div>';
  if (n) h += '<div class="row addmore">' + adders() + '</div></div>';
  else h += '<div class="drop"><div class="rail">' + ic('top') + ic('layer') + ic('bottom') + ic('shoes') + '</div><b>Photograph your clothes</b><div class="soft">Take one photo after another, in any order. One piece per photo. ' + (k ? 'The app sorts them for you.' : 'Then tap what each one is.') + '</div><div class="two">' + adders() + '</div></div>';
  if (drafts.length) h += '<div class="note"><b>' + drafts.length + (drafts.length === 1 ? ' photo is' : ' photos are') + ' not added yet.</b> Choose which ones go in your closet.<button class="btn small" style="margin-top:12px" data-do="review">Look at ' + (drafts.length === 1 ? 'it' : 'them') + '</button></div>';
  if (!up && failed.length) h += '<div class="note bad">' + failed.length + ' photo' + (failed.length > 1 ? 's' : '') + ' did not save. ' + esc(failWhy) + '<br><button class="link" data-do="retry">Try ' + (failed.length > 1 ? 'them' : 'it') + ' again</button> &nbsp; <button class="link" data-do="forget">Forget ' + (failed.length > 1 ? 'them' : 'it') + '</button></div>';
  var torn = S.items.filter(function (i) { return bad[i.id]; });
  if (!up && torn.length) h += '<div class="note"><b>' + torn.length + (torn.length === 1 ? ' photo' : ' photos') + ' did not save completely.</b> The app repairs what it can. The rest need a new photo.<button class="btn small" style="margin-top:12px" data-do="heal">Repair photos</button></div>';
  if (!up && !k && wait.length) h += '<div class="note"><b>' + wait.length + (wait.length === 1 ? ' photo needs' : ' photos need') + ' sorting.</b> Tap what each piece is. The next one comes up by itself.<button class="btn small" style="margin-top:12px" data-do="sorthand">Sort ' + (wait.length === 1 ? 'it' : 'them') + ' now</button><button class="link" data-do="aiguide">Or let AI do the sorting</button></div>';
  if (!up && here && n - (Number(kept(SAVED).split('|')[1]) || 0) >= 15) h += '<div class="note">Your closet is only on this ' + PLACE + '. Save a backup file, so a lost or broken ' + PLACE + ' does not cost you your work.<button class="btn small" style="margin-top:12px" data-do="backup">Save a backup</button></div>';
  if (!n) return h;
  if (!up && k && wait.length) h += '<button class="btn quiet" style="margin-bottom:18px" data-do="sortall">Sort ' + wait.length + (wait.length === 1 ? ' photo' : ' photos') + '</button>';
  var secs = GROUPS.map(function (g) { return [g[0], g[1], S.items.filter(function (i) { return section(i) === g[0]; }).reverse()]; }).filter(function (g) { return g[2].length; });
  if (!secs.some(function (g) { return g[0] === filter; })) filter = 'all';
  /* the two halves of a suit side by side, jacket first */
  secs.forEach(function (g) { if (g[0] === 'suit') g[2].sort(function (a, b) { var x = (a.set || '\uffff').toLowerCase(), y = (b.set || '\uffff').toLowerCase(); return x < y ? -1 : x > y ? 1 : (a.slot === 'bottom') - (b.slot === 'bottom'); }); });
  h += '<div class="closet' + (secs.length > 1 ? '' : ' solo') + '">';
  if (secs.length > 1) h += '<div class="chips"><button data-do="filter" data-v="all" aria-pressed="' + (filter === 'all') + '">All <em>' + secs.reduce(function (a, g) { return a + g[2].length; }, 0) + '</em></button>' + secs.map(function (g) { return '<button data-do="filter" data-v="' + g[0] + '" aria-pressed="' + (filter === g[0]) + '">' + g[1] + ' <em>' + g[2].length + '</em></button>'; }).join('') + '</div>';
  h += '<div class="shelf">';
  if (!up) h += sel ? '<p class="soft">Tap the pieces you want to move.</p>' : '<button class="link mv" data-do="select">Move photos</button>';
  if (torn.length && filter === 'all') secs.unshift(['', 'Incomplete photos', torn]);
  if (wait.length && filter === 'all') secs.unshift(['', 'Waiting to be sorted', wait.slice().reverse()]);
  return h + secs.filter(function (g) { return filter === 'all' || g[0] === filter; }).map(function (g) { return '<section class="sec"><h2>' + g[1] + '</h2><div class="grid">' + g[2].map(pieceTile).join('') + '</div></section>'; }).join('') + '</div></div>';
}
function vWorn() {
  var h = '<h1>What you wore</h1>', m = S.settings.months, t = today();
  if (!S.wears.length) return h + '<div class="note">Nothing here yet. When you tap Wear this on an outfit, it lands here and rests for ' + months(m) + ' before the app suggests it again.</div>';
  return h + '<p class="soft">The tape shows how far each outfit is through its ' + m + '-month rest.</p><div class="cols">' +
    S.wears.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(function (w) {
      var f = freeOn(w.date, m), all = days(w.date, f), gone = days(w.date, t), left = days(t, f), pc = Math.max(0, Math.min(100, gone / all * 100));
      return '<div class="worn"><div class="top"><span>' + esc(w.event || 'Outfit') + '</span><span>' + esc(nice(w.date)) + '</span></div>' + (w.details ? '<div class="soft">' + esc(w.details) + '</div>' : '') +
        '<div class="pics">' + w.pieces.map(function (p) { var x = item(p.id); return x ? '<button data-do="closeup" data-v="' + p.id + '" aria-label="' + esc(x.name) + '">' + (pic(p.id) || '<i></i>') + '</button>' : '<i></i>'; }).join('') + '</div>' +
        '<div class="tapebox"><div class="tape" style="width:' + pc + '%"></div></div><div class="tapecap">' +
        (gone < 0 ? 'Planned. ' : '') + (left <= 0 ? 'Rested. It can come back.' : 'Can come back ' + esc(nice(f)) + (gone >= 0 ? ', ' + left + (left === 1 ? ' day' : ' days') + ' to go' : '')) + '</div>' +
        '<button class="btn quiet small" style="margin-top:12px" data-do="wornsee" data-v="' + w.id + '">See it on me</button><button class="link" data-do="unwear" data-v="' + w.id + '">I did not wear this</button></div>';
    }).join('') + '</div>';
}
/* ---------- getting a Google AI key, one step at a time ---------- */
var AISTEP = 'dress-me-up-aistep';
function out(u, t) { return '<a class="btn" target="_blank" rel="noopener noreferrer" href="' + u + '">' + t + '</a>'; }
function list(a) { return '<ol class="steps">' + a.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>'; }
var AIGUIDE = [
  ['What AI adds', function () { return '<p>Dress Me Up works without AI. With your own Google AI key it can also:</p><ul class="steps"><li><b>Sort your photos</b> by itself, about 1 cent or less each.</li><li><b>Show an outfit on you</b>, about 6 to 8 cents a picture.</li><li><b>Pick outfits as an AI stylist</b>, about 2 to 3 cents each time. This stays off until you turn it on.</li></ul>' +
    '<p>Google charges you directly, from credit you buy up front. The smallest amount is $5. You need to be 18 or older.</p><p class="soft">Your clothing photos, and your own photo if you add one, are then sent to Google AI.</p>'; }],
  ['Get your key', function () { return list(['Tap the button below. Google AI Studio opens.', 'Sign in with your own Gmail. Work and school accounts are often blocked.', 'Accept the terms. Google then makes a key for you. If you see none, tap <b>Create API key</b>.', 'Tap the key and copy it.', 'Come back to this app.']) +
    out('https://aistudio.google.com/apikey', 'Open Google AI Studio') + '<p class="note bad" style="margin-top:14px">Treat the key like a bank card. Never send it to anyone or show it in a screenshot. Whoever has it spends your money.</p>'; }],
  ['Add $5 of credit', function () { return '<p>Pictures of you need a paid key. Paying also means Google does not use your photos to improve its products.</p>' + list(['Tap the button below. Your projects open.', 'Next to your project, tap <b>Set up billing</b>.', 'Choose your country and add a card.', 'Choose <b>Prepay</b> if Google asks, and buy the smallest amount, $5.', 'Leave <b>auto-reload</b> off. Then it stops when the credit is used up.', 'Come back to this app.']) +
    out('https://aistudio.google.com/projects', 'Open billing') + '<p class="soft" style="margin-top:12px">Google usually does not refund credit, and it expires after 12 months. If Google puts you on <b>Postpay</b>, you pay per month instead: set a <b>Monthly spend cap</b> on its Spend page.</p>'; }],
  ['Paste your key', function () { return S.settings.hasKey ? '<p>AI is already on. To use a different key, first tap Remove the key under Me.</p>' : '<label for="g_key">Google AI key</label><input id="g_key" type="password" autocomplete="off"><button class="btn" style="margin-top:14px" data-do="savekey" data-f="g_key">Check and save key</button><p class="note bad" id="g_err" style="margin-top:14px" hidden></p>' +
    '<p class="soft" style="margin-top:12px">The app asks Google if the key works, then saves it ' + (here ? 'on this ' + PLACE + ' only' : 'in your own Google account') + '. You can remove it any time under Me.</p>'; }]
];
/* the step is remembered: phones often restart the app while you are over at Google */
function aiGuide(n) {
  n = Math.max(0, Math.min(AIGUIDE.length - 1, n)); keep(AISTEP, n ? String(n) : '');
  open_(head(AIGUIDE[n][0]) + '<p class="soft" style="margin-top:0">Step ' + (n + 1) + ' of ' + AIGUIDE.length + '</p>' + AIGUIDE[n][1]() +
    '<div class="row" style="margin-top:20px">' + (n ? '<button class="btn quiet small" data-do="aistep" data-v="' + (n - 1) + '">Back</button>' : '') + (n < AIGUIDE.length - 1 ? '<button class="btn ' + (n ? 'quiet ' : '') + 'small" data-do="aistep" data-v="' + (n + 1) + '">' + (n ? 'Done, next step' : 'Start') + '</button>' : '') + '</div>');
}

/* A worn outfit on you. A picture made before is shown for free; a new one is only made after a tap on the button that says what it costs. */
var wornPic = {}, wornMaking = {};
function wornIds(w) { return w.pieces.map(function (p) { return p.id; }); }
function wornSheet(id, look) {
  var w = S.wears.filter(function (x) { return x.id === id; })[0]; if (!w) return;
  var s = S.settings, l = wornIds(w).map(item).filter(Boolean), gone = w.pieces.length - l.length, whole_ = l.some(function (p) { return p.slot === 'top'; }) && l.some(function (p) { return p.slot === 'bottom'; });
  open_(head((w.event || 'Outfit') + ', ' + nice(w.date)) + '<div id="wornsheet" data-v="' + id + '">' +
    (wornPic[id] ? '<img class="onme" alt="You wearing this outfit" src="' + wornPic[id] + '"><button class="link" data-do="wornmake" data-again="1" data-v="' + id + '">New picture, about 6 to 8 cents</button>'
      : wornMaking[id] ? '<div class="note">Dressing you. This takes up to a minute. You can close this and come back.</div>'
      : look ? '<div class="note">Looking for your picture</div>'
      : !whole_ ? '<div class="note">The shirt or pants of this outfit are no longer in your closet, so it cannot be shown on you.</div>'
      : !s.hasMe || !s.hasKey ? '<div class="note">' + (!s.hasMe ? 'To see it on you, first add your photo under Me.' : 'To see it on you, first turn on AI.') + '<button class="btn small" style="margin-top:12px" data-do="' + (!s.hasMe ? 'tome">Go to Me' : 'aiguide">Set up AI') + '</button></div>'
      : '<div class="note">There is no picture of you in this outfit yet.<button class="btn small" style="margin-top:12px" data-do="wornmake" data-v="' + id + '">Make the picture</button><p class="soft" style="margin:8px 0 0">Costs about 6 to 8 cents with Google AI.</p></div>') +
    '<div class="grid" style="margin-top:14px">' + l.map(function (p) { return '<button class="pc" data-do="closeup" data-v="' + p.id + '" data-w="' + id + '" aria-label="' + esc(p.name) + '">' + tile(p.id) + '<span>' + esc(p.name) + '</span></button>'; }).join('') + '</div>' +
    (gone ? '<p class="soft">' + (gone === 1 ? 'One piece is' : gone + ' pieces are') + ' no longer in your closet.</p>' : '') + '</div>', 'view');
}
function wornOpen(id) { var x = $('wornsheet'); return $('dlg').open && x && x.dataset.v === id; }
function wornSee(id) {
  var w = S.wears.filter(function (x) { return x.id === id; })[0]; if (!w) return;
  if (wornPic[id] || wornMaking[id]) return wornSheet(id);
  wornSheet(id, true); var key = 'look:' + wornIds(w).sort().join('+');
  run('getPhotos', [key]).then(function (r) { if (r[key]) wornPic[id] = 'data:image/jpeg;base64,' + r[key]; if (wornOpen(id)) wornSheet(id); }, function (e) { if (wornOpen(id)) shut(); toast(msg(e)); });
}
function wornMake(id, again) {
  var w = S.wears.filter(function (x) { return x.id === id; })[0]; if (!w || wornMaking[id]) return;
  var old = wornPic[id]; delete wornPic[id]; wornMaking[id] = 1; wornSheet(id);
  makeLook(wornIds(w), again).then(function (d) { delete wornMaking[id]; wornPic[id] = 'data:image/jpeg;base64,' + d; if (wornOpen(id)) wornSheet(id); else toast('Your picture is ready under Worn'); },
    function (e) { delete wornMaking[id]; if (old) wornPic[id] = old; if (wornOpen(id)) shut(); toast(msg(e)); });
}
function vMe() {
  var s = S.settings; loadFace();
  return '<h1>Me</h1><div class="cols"><div class="panel"><div class="me">' + (src('me') ? '<img alt="Your photo" src="' + src('me') + '">' : '<i>' + ic('me') + '</i>') + '<div><p>' + (s.hasMe ? 'This is the photo the app dresses.' : 'Add one full-length photo of yourself, facing the camera, head to shoes.') + '</p>' +
    '<label class="btn quiet small filebtn">' + (s.hasMe ? 'Change photo' : 'Add my photo') + '<input type="file" id="mefile" accept="image/*"></label></div></div>' + faceBox() +
    '<label for="look">What suits you</label><textarea id="look" rows="3" maxlength="600" placeholder="Medium skin, dark hair. I like navy, no yellow. Slim fit.">' + esc(s.look) + '</textarea><p class="soft" style="margin-top:6px">Used by the AI stylist.</p><button class="btn small" data-do="savelook">Save</button></div>' +
    '<div class="panel"><h2>No repeats</h2><label for="mon">Rest an outfit for</label><select id="mon">' + [1, 2, 3, 4, 5, 6, 9, 12].map(function (n) { return '<option value="' + n + '"' + (s.months === n ? ' selected' : '') + '>' + months(n) + '</option>'; }).join('') + '</select>' +
    '<label class="check"><input type="checkbox" id="strict"' + (s.strict ? ' checked' : '') + '><span>Also rest every shirt, sweater and jacket on its own. Needs a big closet.</span></label></div>' +
    '<div class="panel"><h2>Weather</h2><label for="city" style="margin-top:0">Your city</label><input id="city" placeholder="Fairfax, Virginia" value="' + esc(s.city) + '"><button class="btn small" style="margin-top:10px" data-do="savecity">Save city</button></div>' +
    '<div class="panel"><h2>AI</h2><p>' + (s.hasKey ? 'On. The AI sorts your photos and shows outfits on you. Outfit picks are free unless you turn on AI stylist under Dress me.' : 'Off. The app picks outfits with built-in style rules. Add a Google AI key to sort your photos, get smarter picks and see outfits on you.') + '</p>' +
    '<p class="soft">With a key, your clothing photos and your own photo are sent to Google AI. Turn on billing for the key first: on the free plan Google may use what you send and people may review it.</p>' +
    (s.hasKey ? '<button class="btn quiet small" data-do="nokey">Remove the key</button>' : '<button class="btn small" data-do="aiguide">' + (kept(AISTEP) ? 'Continue setting up AI' : 'Set up AI, step by step') + '</button><label for="key">Already have a Google AI key?</label><input id="key" type="password" autocomplete="off"><button class="btn quiet small" style="margin-top:10px" data-do="savekey" data-f="key">Check and save key</button>') + (s.hasKey ? '<button class="link" data-do="aiguide">How friends get their own key</button>' : '') + '</div>' +
    '<div class="panel"><h2>' + (here ? 'Your closet' : 'Devices') + '</h2>' + (installer ? '<button class="btn" style="margin-bottom:14px" data-do="install">Install the app</button>' : '') +
    (here ? '<p>Everything is saved on this ' + PLACE + ' only. There is no other copy. If you delete the app or clear its data, it is gone.</p><p class="soft">' + (kept(SAVED) ? 'Last backup: ' + esc(nice(kept(SAVED).split('|')[0])) + '.' : 'No backup yet.') + ' To move to another device, open the app there and pick the backup file.</p>' +
      '<button class="btn small" data-do="backup">Save a backup</button><label class="btn quiet small filebtn" style="margin-top:10px">Open a backup<input type="file" id="restore" aria-label="Choose a backup file"></label><button class="link" data-do="wipe">Delete everything</button>'
      : '<p>To use the app on another phone or PC, copy your device link and open it there.</p><p class="soft">The link holds your secret code. Send it only to yourself.</p>' +
      '<button class="btn quiet small" data-do="share">Copy device link</button><button class="link" data-do="leave">Disconnect this device</button>') + '</div>' +
    (here ? '' : '<div class="panel"><h2>Share the app</h2><p>Only you can invite people. Each invitation works once, on one phone or computer. They start with their own empty closet.</p><button class="btn quiet small" data-do="invites">Invite a friend</button></div>') + '</div>';
}

/* ---------- sheets ---------- */
function editSheet(id) {
  var i = item(id);
  open_(head(i.name) + '<img class="photo" id="bigpic" alt="' + esc(i.name) + '" src="' + src(id) + '">' + history_(id) +
    newPhoto(id, !!bad[id]) +
    (bad[id] ? '<button class="link" data-do="fine" data-v="' + id + '">This photo is fine</button>' : '') +
    (i.status === 'sort' ? '' : '<button class="btn quiet small" data-do="wash" data-v="' + id + '">' + (i.status === 'laundry' ? 'Back from the wash' : 'Put in the wash') + '</button>') +
    '<label for="e_type">What is it?</label><select id="e_type">' + opts(Object.keys(S.types), i.type, i.type ? undefined : 'Choose') + '</select>' +
    '<label for="e_name">Name</label><input id="e_name" maxlength="80" value="' + esc(i.name) + '">' +
    '<div class="row"><div><label for="e_color">Main color</label><select id="e_color">' + opts(S.colors, i.color) + '</select></div><div><label for="e_color2">Second color</label><select id="e_color2">' + opts(S.colors, i.color2, 'None') + '</select></div></div>' +
    '<label for="e_pattern">Pattern</label><select id="e_pattern">' + opts(S.patterns, i.pattern) + '</select>' +
    '<div class="row"><div><label for="e_dress">Dressiness</label><select id="e_dress">' + ['Lounge or gym', 'Casual', 'Smart casual', 'Dressy', 'Formal'].map(function (t, k) { return '<option value="' + (k + 1) + '"' + (i.dress === k + 1 ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
    '<div><label for="e_warm">Warmth</label><select id="e_warm">' + ['Light', 'Medium', 'Warm'].map(function (t, k) { return '<option value="' + (k + 1) + '"' + (i.warm === k + 1 ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div></div>' +
    '<button class="btn quiet small" style="margin-top:10px" data-do="moveone" data-v="' + id + '">Move to another section</button>' +
    '<div' + (['layer', 'bottom'].indexOf(i.slot) < 0 ? ' hidden' : '') + '><label for="e_set">Suit name</label><input id="e_set" maxlength="80" placeholder="Navy suit" value="' + esc(i.set) + '"><p class="soft" style="margin-top:6px">Give the jacket and pants of one suit the same name, so they are worn together.</p></div>' +
    '<button class="btn" data-do="saveitem" data-v="' + id + '">Save changes</button><button class="link" style="display:block;margin:8px auto 0" data-do="del" data-v="' + id + '">Delete this piece</button>');
  run('getPhotos', [id]).then(function (r) { var p = $('bigpic'), b = r[id]; if (b && p && p.alt === i.name) p.src = 'data:image/jpeg;base64,' + b; }, function () {});
}
/* A piece of a look, as big as the screen allows. Replace leads to the whole wardrobe. */
var full = {}; /* large photos already loaded */
function bigPhoto(i, id) {
  var o = D.res.outfits[i], p = item(id); if (!p) return;
  bigView(p, o.done ? '' : (['top', 'bottom'].indexOf(p.slot) < 0 ? '<button data-do="doswap" data-i="' + i + '" data-old="' + id + '" data-v="">Leave it out</button>' : '') +
    '<button class="main" data-do="wardrobe" data-i="' + i + '" data-v="' + id + '">Replace</button>');
}
function bigView(p, buttons) {
  var id = p.id;
  open_(head(p.name) + '<div class="bigwrap"><img id="big" alt="' + esc(p.name) + '" src="' + (full[id] || src(id)) + '">' + (buttons ? '<div class="onpic">' + buttons + '</div>' : '') + '</div>' + history_(id), 'view');
  if (!full[id]) run('getPhotos', [id]).then(function (r) { if (!r[id]) return; full[id] = 'data:image/jpeg;base64,' + r[id]; var b = $('big'); if (b && b.alt === p.name && $('dlg').open) b.src = full[id]; }, function () {});
}
/* everything you own that is ready to wear, the same kind first */
var pk = null;
function wardrobe(i, id, only) {
  var cur = item(id), mineS = section(cur), all = S.items.filter(function (x) { return x.status === 'ready' && x.id !== id; });
  var secs = GROUPS.map(function (g) { return [g[0], g[1], all.filter(function (x) { return section(x) === g[0]; }).reverse()]; }).filter(function (g) { return g[2].length; });
  secs.sort(function (a, b) { return (b[0] === mineS) - (a[0] === mineS); });
  pk = { i: i, id: id };
  open_(head('Replace ' + cur.name) + '<div class="chips"><button data-do="wsec" data-v="" aria-pressed="' + !only + '">All <em>' + all.length + '</em></button>' + secs.map(function (g) { return '<button data-do="wsec" data-v="' + g[0] + '" aria-pressed="' + (only === g[0]) + '">' + g[1] + ' <em>' + g[2].length + '</em></button>'; }).join('') + '</div>' +
    secs.filter(function (g) { return !only || g[0] === only; }).map(function (g) {
      return '<section class="sec"><h2>' + g[1] + '</h2><div class="grid">' + g[2].map(function (x) { return '<button class="pc" data-do="doswap" data-i="' + i + '" data-old="' + id + '" data-v="' + x.id + '" aria-label="' + esc(x.name) + '">' + tile(x.id) + '<span>' + esc(x.name) + wasTag(x.id) + '</span></button>'; }).join('') + '</div></section>';
    }).join(''), 'wide');
}
/* The new piece takes the place of its own kind. A sweater can give way to a coat, but a look always keeps a shirt and pants. */
function swapped(ids, oldId, newId) {
  var l = ids.map(item).filter(Boolean), n = newId && item(newId), kind = function (x) { return x.slot === 'extra' ? section(x) : x.slot; };
  l = l.filter(function (x) { return n ? kind(x) !== kind(n) && (x.id !== oldId || x.slot === 'top' || x.slot === 'bottom') : x.id !== oldId; });
  if (n) l.push(n);
  var order = ['hat', 'coat', 'layer', 'top', 'tie', 'belt', 'bottom', 'socks', 'shoes', 'extra'];
  return l.sort(function (a, b) { return order.indexOf(a.slot) - order.indexOf(b.slot); }).map(function (x) { return x.id; });
}

/* Every look gets a watch from the closet: as dressy as the outfit, its color matched to the shoes and belt, and a different one for each look while there are enough. */
function leather(c) { return ['brown', 'tan', 'beige', 'burgundy'].indexOf(c) >= 0 ? 'brown' : c === 'black' || c === 'charcoal' ? 'black' : ''; }
function addWatches(looks) {
  var all = S.items.filter(function (x) { return x.status === 'ready' && section(x) === 'watch'; }), used = {}, last = {};
  S.wears.forEach(function (w) { w.pieces.forEach(function (p) { if (!last[p.id] || last[p.id] < w.date) last[p.id] = w.date; }); });
  looks.forEach(function (o) { o.ids.forEach(function (id) { var x = item(id); if (x && section(x) === 'watch') used[id] = 1; }); });
  looks.forEach(function (o) {
    var by = {}, best = null, top = -1e9; o.ids.map(item).filter(Boolean).forEach(function (x) { by[section(x) === 'watch' ? 'watch' : x.slot] = x; });
    if (by.watch || !by.top || !by.bottom) return;
    var dressy = (Math.max(by.top.dress, by.layer ? by.layer.dress : 0) + by.bottom.dress) / 2, shoe = by.shoes || by.belt, tone = shoe ? leather(shoe.color) : '';
    all.forEach(function (x) {
      var mine = leather(x.color), gym = /smart ?watch|digital|sport|rubber|silicone|g-?shock|fitness|apple watch|garmin|fitbit/i.test(x.name);
      var v = Math.random() - Math.abs(x.dress - dressy) * 1.5 - (used[x.id] || 0) * 3;
      if (mine && tone) v += mine === tone ? 2 : -2.5; /* brown strap with brown shoes, black with black; metal goes with both */
      if (gym) v += dressy >= 3.5 ? -5 : dressy < 2.5 ? 1.5 : 0;
      if (last[x.id]) v -= .4;
      if (v > top) { top = v; best = x; }
    });
    if (best) { o.ids.push(best.id); used[best.id] = (used[best.id] || 0) + 1; }
  });
}

/* ---------- worn before: when, and for what ---------- */
/* newest first. skip: the outfit just saved from this very look */
function wearsOf(id, skip) { return S.wears.filter(function (w) { return w.id !== skip && w.pieces.some(function (p) { return p.id === id; }); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }); }
function ago(d) {
  var n = days(d, today());
  return n < 0 ? 'Planned' : n === 0 ? 'Today' : n === 1 ? 'Yesterday' : n < 14 ? n + ' days ago' : n < 60 ? Math.floor(n / 7) + ' weeks ago' : n < 365 ? Math.floor(n / 30.4) + ' months ago' : 'Over a year ago';
}
/* the last time it was on you; an outfit planned for later only counts if there is none */
function lastWear(id, skip) { var l = wearsOf(id, skip); return l.filter(function (w) { return w.date <= today(); })[0] || l[l.length - 1]; }
function wasTag(id, skip) { var w = lastWear(id, skip); return w ? '<small class="was' + (freeOn(w.date, S.settings.months) > today() ? ' soon' : '') + '">' + ago(w.date) + '</small>' : ''; }
function wearLine(w) { return ago(w.date) + ', ' + nice(w.date) + (w.event ? ', ' + w.event : ''); }
/* under a look: every piece of clothing in it that you wore before. Shoes, belts and the rest only get the tag on their photo. */
function wornNote(o) {
  var l = o.ids.map(item).filter(function (p) { return p && ['coat', 'layer', 'top', 'bottom', 'tie', 'hat'].indexOf(p.slot) >= 0 && lastWear(p.id, o.wid); });
  if (!l.length) return '';
  return '<div class="before"><b>You wore this before</b><ul>' + l.map(function (p) {
    var w = lastWear(p.id, o.wid), same = wearsOf(p.id, o.wid).filter(function (x) { return x !== w && x.event && x.event === D.rname && x.event !== w.event; })[0];
    return '<li>' + esc(p.name) + ': <span>' + esc(wearLine(w)) + (same ? '. To ' + esc(same.event) + ' on ' + esc(nice(same.date)) : '') + '</span></li>';
  }).join('') + '</ul></div>';
}
function history_(id) {
  var l = wearsOf(id); if (!l.length) return '<p class="soft hist">Not worn yet.</p>';
  return '<div class="before hist"><b>Worn ' + (l.length === 1 ? 'once' : l.length + ' times') + '</b><ul>' + l.slice(0, 5).map(function (w) { return '<li>' + esc(wearLine(w)) + '</li>'; }).join('') + '</ul></div>';
}

/* ---------- weather (Open-Meteo gets only your city) ---------- */
function getJson(url) { return timed(url, {}, 8).then(function (r) { if (r.status !== 200) throw new Error('The weather service did not answer. Try again in a minute.'); return JSON.parse(r.text); }, function () { throw new Error('The weather service could not be reached.'); }); }
var STATES = { va: 'virginia', md: 'maryland', dc: 'district of columbia', pa: 'pennsylvania', ny: 'new york', nj: 'new jersey', nc: 'north carolina', sc: 'south carolina', fl: 'florida', ga: 'georgia', ca: 'california', tx: 'texas', de: 'delaware', wv: 'west virginia' };
function findCity(t) {
  var a = t.split(','), reg = (a[1] || '').trim().toLowerCase().replace(/\./g, ''), want = STATES[reg] || reg;
  return getJson('https://geocoding-api.open-meteo.com/v1/search?count=20&name=' + encodeURIComponent(a[0].trim())).then(function (j) {
    var hit = (j.results || []).filter(function (h) { return !want || [h.admin1, h.country, h.country_code].some(function (x) { return String(x || '').toLowerCase().replace('washington, d.c.', 'district of columbia') === want; }); })[0];
    if (!hit) throw new Error('Could not find that city. Try the city and full state name, like Fairfax, Virginia.');
    return { city: hit.name + (hit.admin1 ? ', ' + hit.admin1 : ''), lat: hit.latitude, lon: hit.longitude };
  });
}
function forecast(date) {
  var s = S.settings; if (!s.lat) return Promise.resolve(null);
  return getJson('https://api.open-meteo.com/v1/forecast?latitude=' + s.lat + '&longitude=' + s.lon + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=fahrenheit&timezone=auto&forecast_days=16').then(function (j) {
    var i = j.daily.time.indexOf(date); if (i < 0 || j.daily.temperature_2m_max[i] === null) return null;
    return { hi: j.daily.temperature_2m_max[i], lo: j.daily.temperature_2m_min[i], rain: j.daily.precipitation_probability_max[i] || 0 };
  }).catch(function () { return null; });
}

/* ---------- Google AI (only with your key) ---------- */
/* If Google retires one of these models, change its name here. */
var TEXT_MODEL = 'gemini-3.8-flash', IMAGE_MODEL = 'gemini-nano-banana-3', OLDER_MODEL = 'gemini-nano-banana-2.1', KEY = '';
function google_(body, key, sec) {
  body.store = false; /* tells Google not to keep the request */
  return (key ? Promise.resolve(key) : KEY ? Promise.resolve(KEY) : run('getKey').then(function (k) { KEY = k; return k; })).then(function (k) {
    return timed('https://generativelanguage.googleapis.com/v1beta/interactions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': k }, body: JSON.stringify(body) }, sec || 60)
      .catch(function (e) { throw new Error(e.message === 'SLOW' ? 'Google AI took too long to answer.' : 'Google AI could not be reached.'); });
  }).then(function (r) {
    return Promise.resolve().then(function () { return JSON.parse(r.text); }).catch(function () { return {}; }).then(function (j) {
      var m = (j.error && j.error.message) || (j.errors && j.errors[0] && j.errors[0].message) || '';
      if (r.status === 401 || r.status === 403 || /api key/i.test(m)) throw new Error('Google did not accept the AI key. Check it under Me.');
      if (r.status === 429) throw new Error('Google AI refused: the limit is reached or billing is off for this key.');
      if (r.status >= 500) throw new Error('Google AI is busy right now.');
      if (r.status !== 200) { var bad_ = new Error('Google AI answered: ' + (m || 'error ' + r.status)); bad_.gone = r.status === 404 || (r.status === 400 && /model/i.test(m) && /not found|not supported|does not exist|unknown/i.test(m)); throw bad_; }
      if (j.status && j.status !== 'completed') throw new Error('Google AI did not finish' + (m ? ': ' + m : '.'));
      return j;
    });
  });
}
function blocks(j, kind) {
  var out = [];
  (j.steps || []).forEach(function (s) { if (s.type === 'model_output') (s.content || []).forEach(function (b) { if (b.type === kind) out.push(b); }); });
  if (!out.length && kind === 'image' && j.output_image) out.push(j.output_image);
  if (!out.length && kind === 'text' && j.output_text) out.push({ text: j.output_text });
  return out;
}
function txt(t) { return { type: 'text', text: t }; }
function img(b) { return { type: 'image', mime_type: 'image/jpeg', data: b }; }
function shape(p) { return { type: 'object', properties: p, required: Object.keys(p), additionalProperties: false }; }
function askAI(text, schema, photo, sec) {
  return google_({ generation_config: { thinking_level: 'low' }, model: TEXT_MODEL, input: (photo ? [img(photo)] : []).concat(txt(text)), response_format: { type: 'text', mime_type: 'application/json', schema: schema } }, null, sec).then(function (j) {
    try { return JSON.parse(blocks(j, 'text').map(function (b) { return b.text; }).join('')); } catch (e) { throw new Error('Google AI sent back an answer the app could not read.'); }
  });
}
function tagPhoto(photo) {
  var str = { type: 'string' };
  return askAI('You catalog a man\'s wardrobe from photos. Describe the one main clothing item, ignoring the background, hanger or floor.\n' + 'type: the closest type. name: 2 to 5 plain words, such as "Navy striped tie". color: main color. color2: second color if clearly visible, else "none". dress: 1 lounge or gym, 2 casual, 3 smart casual, 4 dressy, 5 formal. warm: 1 light, 2 medium, 3 warm.',
    shape({ type: { type: 'string', enum: Object.keys(S.types) }, name: str, color: { type: 'string', enum: S.colors }, color2: { type: 'string', enum: ['none'].concat(S.colors) }, pattern: { type: 'string', enum: S.patterns },
      dress: { type: 'integer', enum: [1, 2, 3, 4, 5] }, warm: { type: 'integer', enum: [1, 2, 3] } }), photo);
}
function readLook(photo) {
  return askAI('This is my own photo. In at most 45 plain words, note my skin tone and undertone, hair and beard color, contrast level and general build, then which clothing colors flatter that. Describe only what matters for choosing clothes. No compliments.', shape({ look: { type: 'string' } }), photo).then(function (j) { return String(j.look).slice(0, 600); });
}
/* How the shirt is worn. Tucked in only for dressy looks: a dress shirt with dress or casual pants, or any collared shirt under a blazer or with a tie. */
function tucked(l) {
  var by = {}; l.forEach(function (o) { by[o.slot] = o; });
  var t = by.top, b = by.bottom, blazer = by.layer && by.layer.type === BLAZER; if (!t || !b || t.type === 'T-shirt') return false;
  return !!(by.tie || blazer || (t.type === 'Dress shirt' && (b.type === 'Dress pants' || b.type === 'Casual pants')));
}
function shirtRule(l) {
  if (!l.some(function (o) { return o.slot === 'top'; })) return '';
  return tucked(l) ? 'The shirt is neatly tucked into the pants. ' : 'The shirt is worn untucked: it hangs loose over the waistband, its full hem is visible, and it covers the top of the pants and any belt. Do not tuck it in, not even partly at the front. ';
}
/* A picture of you in these pieces. One already made is shown again for free. */
/* A close-up of the face, kept beside the pictures of you. null: not looked up yet, '': none */
var FACE = null, faceAsk = false;
function loadFace() {
  if (FACE !== null || faceAsk || !S.settings.hasMe) return; faceAsk = true;
  run('getPhotos', ['look:face']).then(function (r) { faceAsk = false; FACE = r['look:face'] || ''; if (tab === 'me' && S && !$('dlg').open) { var x = $('facebox'); if (x) x.outerHTML = faceBox(); } }, function () { faceAsk = false; });
}
function faceBox() {
  if (!S.settings.hasMe) return '';
  return '<div class="me" id="facebox">' + (FACE ? '<img alt="Your face" src="data:image/jpeg;base64,' + FACE + '">' : '<i>' + ic('me') + '</i>') + '<div><p>' + (FACE ? 'Your face photo. The AI copies your face from this.' : '<b>Add a face photo</b> so pictures look like you. Face the camera in daylight, nothing covering it, with your glasses on if you wear them.') + '</p>' +
    '<label class="btn quiet small filebtn">Take a photo<input type="file" data-face accept="image/*" capture="user"></label><label class="btn quiet small filebtn" style="margin-top:8px">' + 'Choose a photo<input type="file" data-face accept="image/*"></label></div></div>';
}
function picture(input) {
  function ask(m) { return google_({ model: m, input: input, response_format: { type: 'image', aspect_ratio: '3:4', image_size: '2K' } }, null, 180); }
  return ask(IMAGE_MODEL).catch(function (e) { if (e.gone) return ask(OLDER_MODEL); throw e; }); /* only if Google does not offer the newer model to this key: nothing was charged */
}
function makeLook(ids, again) {
  var key = ids.slice().sort().join('+'), list = ids.map(item).filter(function (o) { return o && (o.slot !== 'extra' || section(o) === 'watch'); });
  return (again ? Promise.resolve({}) : run('getPhotos', ['look:' + key])).then(function (r) {
    if (r['look:' + key]) return r['look:' + key];
    return run('getPhotos', ['me', 'look:face'].concat(list.map(function (o) { return o.id; }))).then(function (ph) {
      if (!ph.me) throw new Error('Add your photo under Me first.');
      var face = FACE = ph['look:face'] || '';
      var input = [txt('Photo A, the person to dress, for body and height:'), img(ph.me)]; if (face) input.push(txt('Photo B, a close-up of the same person. This is how the face really looks:'), img(face));
      list.forEach(function (o, i) { if (ph[o.id]) input.push(txt('Piece ' + (i + 1) + ', ' + (o.slot === 'extra' ? 'Watch' : o.type) + ' (' + o.name + '):'), img(ph[o.id])); });
      input.push(txt('Make one realistic full-length photo of this same person, standing and facing the camera, fully dressed in exactly these ' + list.length + ' pieces instead of the clothes in the photos. ' +
        'Most important: it must be recognizably the same person. ' + (face ? 'Copy the face from photo B exactly' : 'Copy the face from photo A exactly') + ': the shape of the face, eyes, eyebrows, nose, mouth, ears, hairline, hair length and color, beard or stubble, wrinkles, skin tone, and the same glasses if there are any. ' +
        'Do not beautify, slim, retouch, age or make younger, and do not replace it with a similar-looking face. Keep a relaxed, natural expression. ' + (face ? 'Take body shape and height from photo A. ' : 'Keep the body shape and height. ') + 'Leave out phones and anything else in the hands. Copy each piece faithfully: its color, pattern, fabric, buttons and logos. Normal, natural fit. ' +
        (list.some(function (o) { return o.slot === 'coat' || o.slot === 'layer'; }) ? 'Wear jackets and coats open so the shirt shows. ' : '') +
        shirtRule(list) +
        (list.some(function (o) { return o.slot === 'extra'; }) ? 'The watch goes on the left wrist, at its real, small size. A long sleeve may cover part of it. ' : '') +
        'If no shoes are listed, use plain dark shoes. Add no other clothing or accessories. Plain light gray studio background, soft daylight, head to shoes in the frame.'));
      return picture(input);
    }).then(function (j) {
      var p = blocks(j, 'image').pop();
      if (!p || !p.data) throw new Error('Google AI did not make a picture this time. Try again, or use a clearer full-length photo of yourself.');
      return load('data:' + (p.mime_type || 'image/png') + ';base64,' + p.data).then(function (im) { return paint(im, 1600).then(function (c) { return fit(c, 1600).d; }); });
    }).then(function (d) { run('saveLook', key, d).catch(function () {}); return d; });
  });
}

/* ---------- photos ---------- */
function load(u) { return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { no(new Error('One file was not a photo this phone can open.')); }; im.src = u; }); }
/* Draws a photo and checks that all of it arrived. Phones sometimes hand over a big photo before it is fully opened: the missing part stays see-through. */
function whole(x, w, h) {
  var d = x.getImageData(0, 0, w, h).data;
  for (var r = 0; r < 24; r++) for (var c = 0; c < 12; c++) if (d[(Math.floor((r + .5) / 24 * h) * w + Math.floor((c + .5) / 12 * w)) * 4 + 3] < 250) return false;
  return true;
}
/* which way the camera was held: 90, 180, 270 or 0, from the notes inside a JPEG */
function turned(b) {
  var v = new DataView(b), p = 2; if (b.byteLength < 64 || v.getUint16(0) !== 0xFFD8) return 0;
  while (p + 12 < Math.min(b.byteLength, 200000)) {
    var m = v.getUint16(p), n = v.getUint16(p + 2); if ((m & 0xFF00) !== 0xFF00) return 0;
    if (m === 0xFFE1 && v.getUint32(p + 4) === 0x45786966) {
      var t = p + 10, le = v.getUint16(t) === 0x4949, d = t + v.getUint32(t + 4, le), c = v.getUint16(d, le);
      for (var k = 0; k < c; k++) if (v.getUint16(d + 2 + k * 12, le) === 0x0112) return { 3: 180, 6: 90, 8: 270 }[v.getUint16(d + 10 + k * 12, le)] || 0;
      return 0;
    }
    p += 2 + n;
  }
  return 0;
}
/* Opens a photo in up to five different ways until every part of it is there. What each way brings is kept, so two halves can make a whole. */
function paint(im, max, file, buf) {
  var iw = im.naturalWidth, ih = im.naturalHeight, k = Math.min(1, max / Math.max(iw, ih)), w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
  var clear = file && /png|webp|gif|svg|avif/i.test(file.type || ''); /* these may be see-through on purpose */
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  var x = c.getContext('2d', { willReadFrequently: true });
  function bitmap(o) { return file && window.createImageBitmap ? createImageBitmap(file, o).then(function (b) { x.drawImage(b, 0, 0, w, h); b.close(); }) : null; }
  var ways = [
    function () { x.drawImage(im, 0, 0, w, h); },
    function () { return bitmap({ imageOrientation: 'from-image' }); },
    function () { return bitmap({ imageOrientation: 'from-image', resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }); },
    function () { for (var y = 0; y < ih; y += 512) { var n = Math.min(512, ih - y); x.drawImage(im, 0, y, iw, n, 0, y * k, w, n * k + .5); } }, /* full size, strip by strip */
    function () {
      if (!buf || !window.ImageDecoder || !file.type) return null;
      return new ImageDecoder({ data: buf.slice(0), type: file.type }).decode().then(function (r) {
        var f = r.image, a = (f.displayWidth > f.displayHeight) !== (iw > ih) ? turned(buf) : 0;
        x.save(); x.translate(w / 2, h / 2); x.rotate(a * Math.PI / 180); if (a === 90 || a === 270) x.drawImage(f, -h / 2, -w / 2, h, w); else x.drawImage(f, -w / 2, -h / 2, w, h); x.restore(); f.close();
      });
    },
    function () { return new Promise(function (ok) { setTimeout(ok, 1500); }).then(function () { x.drawImage(im, 0, 0, w, h); }); }
  ], n = 0;
  function done() { x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); return c; }
  function go() {
    if (n >= ways.length) throw new Error('This photo did not open completely.' + (buf ? ' (' + about(file, buf, iw, ih) + ')' : ''));
    var f = ways[n++];
    return (im.decode ? im.decode().catch(function () {}) : Promise.resolve()).then(f).catch(function () {}).then(function () { return clear || whole(x, w, h) ? done() : go(); });
  }
  return go();
}
/* a few facts for finding the cause: size, dimensions, and whether the file has its proper ending */
function about(file, buf, iw, ih) {
  var b = new Uint8Array(buf), e = b.length - 1; while (e > 1 && b[e] === 0) e--;
  return (file.type || 'unknown type').replace('image/', '') + ', ' + (b.length / 1e6).toFixed(1) + ' MB, ' + iw + '\u00D7' + ih + (/jpe?g/i.test(file.type || '') ? (b[e] === 0xD9 && b[e - 1] === 0xFF ? ', file complete' : ', file cut short') : '');
}
function jpeg(c, max, q) {
  var k = Math.min(1, max / Math.max(c.width, c.height)), o = c;
  if (k < 1) { o = document.createElement('canvas'); o.width = Math.max(1, Math.round(c.width * k)); o.height = Math.max(1, Math.round(c.height * k)); var x = o.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); }
  return { c: o, d: o.toDataURL('image/jpeg', q).split(',')[1] };
}
/* shrinks until it fits the 8 cells a photo gets */
function fit(c, max) { var q = .82, r = jpeg(c, max, q); while (r.d.length > 350000) { max = max * .85; q = Math.max(.6, q - .05); r = jpeg(c, max, q); } return r; }
var opening = Promise.resolve(); /* big photos are opened one at a time, so the phone does not run out of memory */
function shrink(file) {
  var u = '';
  /* read all of the file first, instead of letting the picture load it bit by bit from the gallery */
  var job = opening.then(function () { return file.arrayBuffer().catch(function () { throw new Error('The gallery did not hand over this photo. If it is only in the cloud, open it once in Google Photos first.'); }); }).then(function (buf) {
    var f = new Blob([buf], { type: file.type }); u = URL.createObjectURL(f);
    return load(u).catch(function (e) { e.dead = true; throw e; }).then(function (im) { return paint(im, 1000, f, buf); });
  }).then(function (c) {
    var t = jpeg(c, 300, .72); if (t.d.length > 45000) t.d = jpeg(c, 240, .5).d;
    return { photo: fit(c, 1000).d, thumb: t.d, color: mainColor(t.c), today: today() };
  });
  opening = job.catch(function () {}).then(function () { if (u) URL.revokeObjectURL(u); });
  return job;
}

/* ---------- finding and fixing photos that were saved only partly ---------- */
var FINE = 'dress-me-up-fine', bad = {}, seen = {};
/* true when the photo ends in a pure white band from edge to edge */
function cut(b64) {
  return load('data:image/jpeg;base64,' + b64).then(function (im) { return paint(im, 100); }).then(function (c) {
    var w = c.width, h = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, n = 0;
    for (var y = h - 1; y >= 0; y--, n++) for (var x = 0; x < w; x++) { var i = (y * w + x) * 4; if (d[i] < 252 || d[i + 1] < 252 || d[i + 2] < 252) return n / h > .12; }
    return true;
  }, function () { return false; });
}
function inspect() {
  var fine = kept(FINE).split(','), l = S.items.filter(function (i) { return thumbs[i.id] && !seen[i.id] && fine.indexOf(i.id) < 0; }), found = 0;
  (function next() {
    var i = l.shift(); if (!i) { if (found) refresh(); return; }
    seen[i.id] = 1; cut(thumbs[i.id]).then(function (c) { if (c) { bad[i.id] = 1; found++; } next(); });
  })();
}
function swapIn(id, f, retag) {
  var o = item(id); if (!o) return null;
  return { id: id, f: f, again: false, old: { retag: retag, set: o.set, wash: o.status === 'laundry', tags: { type: o.type, name: o.name, color: o.color, color2: o.color2, pattern: o.pattern, dress: o.dress, warm: o.warm } } };
}
/* three ways to give a piece a new photo. "Files" goes around the Google Photos picker and takes the file straight from the phone. */
function newPhoto(id, all) {
  return '<div class="row" style="margin-bottom:10px"><button class="btn small" data-do="retake" data-v="' + id + '">' + ic('cam') + 'Take photo</button><label class="btn small quiet filebtn">' + ic('pics') + 'From gallery<input type="file" class="newphoto" data-v="' + id + '" accept="image/*" aria-label="Choose a photo from your gallery"></label></div>' +
    (all ? '<label class="btn small quiet filebtn" style="margin-bottom:10px">From phone files<input type="file" class="newphoto" data-v="' + id + '" accept="image/*,application/pdf" aria-label="Choose a photo from the files on this phone"></label>' : '');
}
function stuck(x) {
  var o = item(x.id); if (!o) return;
  open_(head(o.name) + '<div class="note bad" style="background:var(--well)">' + esc(failWhy) + '</div><p>Nothing was changed. Taking a new photo here is the surest way. You can also try the same picture from your phone files.</p>' + newPhoto(x.id, true));
}
function replace(id, f) {
  var nx = swapIn(id, f, !!bad[id]); shut(); if (!nx) return;
  failed.forEach(function (x) { if (x.id === id) store('readwrite', function (s) { return s.delete(id); }); });
  failed = failed.filter(function (x) { return x.id !== id; }); toast('Saving the new photo'); enqueue([nx], true);
}
function heal() {
  if (up) return toast('Wait until the photos are added');
  var l = S.items.filter(function (i) { return bad[i.id]; }), good = [], left = 0;
  work(l, 'Checking', function (i) {
    return run('getPhotos', [i.id]).then(function (r) { return r[i.id] ? cut(r[i.id]).then(function (c) { if (c) left++; else good.push(swapIn(i.id, new Blob([Uint8Array.from(atob(r[i.id]), function (ch) { return ch.charCodeAt(0); })], { type: 'image/jpeg' }), false)); }) : void left++; }).catch(function () { left++; });
  }).then(function () {
    enqueue(good.filter(Boolean), true);
    toast((good.length ? 'Fixing ' + good.length + '. ' : '') + (left ? left + (left === 1 ? ' needs' : ' need') + ' a new photo. Tap ' + (left === 1 ? 'it' : 'each one') + ' to replace it' : ''));
  });
}
var RGB = { black: [25, 25, 27], charcoal: [62, 64, 69], gray: [140, 142, 146], white: [240, 240, 238], cream: [238, 228, 202], beige: [214, 196, 165], tan: [190, 150, 104], brown: [98, 64, 42], navy: [32, 42, 78], blue: [44, 92, 178], 'light blue': [158, 194, 226],
  teal: [30, 125, 125], green: [44, 122, 66], olive: [104, 106, 62], yellow: [236, 200, 60], orange: [226, 122, 40], red: [194, 38, 40], burgundy: [108, 28, 44], pink: [232, 160, 178], purple: [104, 62, 140] };
/* The main color: count the center of the photo, ignoring whatever color the edges (the background) have. */
function mainColor(c) {
  var w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, edge = [0, 0, 0], n = 0, x, y, k, i;
  for (y = 0; y < h; y += 4) for (x = 0; x < w; x += 4) if (x < w * .06 || x > w * .94 || y < h * .06 || y > h * .94) { i = (y * w + x) * 4; for (k = 0; k < 3; k++) edge[k] += d[i + k]; n++; }
  edge = edge.map(function (v) { return v / n; });
  var cnt = {}, all = {};
  for (y = Math.floor(h * .2); y < h * .8; y += 3) for (x = Math.floor(w * .2); x < w * .8; x += 3) {
    i = (y * w + x) * 4; var best = '', bd = 1e9;
    for (var name in RGB) { var q = RGB[name], v = 2 * Math.pow(d[i] - q[0], 2) + 4 * Math.pow(d[i + 1] - q[1], 2) + 3 * Math.pow(d[i + 2] - q[2], 2); if (v < bd) { bd = v; best = name; } }
    all[best] = (all[best] || 0) + 1;
    if (Math.abs(d[i] - edge[0]) + Math.abs(d[i + 1] - edge[1]) + Math.abs(d[i + 2] - edge[2]) > 45) cnt[best] = (cnt[best] || 0) + 1;
  }
  function sum(o) { return Object.keys(o).reduce(function (a, b) { return a + o[b]; }, 0); }
  var use = sum(cnt) > sum(all) * .12 ? cnt : all;
  return Object.keys(use).sort(function (a, b) { return use[b] - use[a]; })[0] || 'gray';
}
var failed = [], failWhy = '';
/* works through a list two at a time, showing progress */
function work(list, verb, each) {
  var q = list.slice(); up = { total: q.length, done: 0, verb: verb }; draw();
  function one() {
    if (!q.length) return Promise.resolve();
    return each(q.shift()).then(function () { up.done++; if (tab === 'closet' && !$('dlg').open) draw(); return one(); });
  }
  return Promise.all([one(), one()]).then(function () { up = null; if (!$('dlg').open) draw(); });
}

/* Photos waiting to upload are also kept on this device, so closing the app or losing signal does not lose them. */
var box = null;
function store(mode, fn) {
  box = box || new Promise(function (ok, no) {
    var r = indexedDB.open('dress-me-up', 1);
    r.onupgradeneeded = function () { r.result.createObjectStore('photos', { keyPath: 'id' }); };
    r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); };
  });
  return box.then(function (db) { return new Promise(function (ok, no) { var t = db.transaction('photos', mode), r = fn(t.objectStore('photos')); t.oncomplete = function () { ok(r && r.result); }; t.onerror = t.onabort = function () { no(t.error); }; }); }).catch(function () { return null; });
}
function newId() { return Array.from(crypto.getRandomValues(new Uint8Array(7))).map(function (b) { return (b + 256).toString(16).slice(1); }).join('').slice(0, 13); }
var line = [], going = 0, tally = { ok: 0, warn: '', fixed: 0 };
function addFiles(files) { enqueue([].slice.call(files).map(function (f) { return { id: newId(), f: f, again: false }; }), true); }
function enqueue(list, save) {
  if (!list.length) return;
  if (!up) { up = { total: 0, done: 0, verb: 'Adding' }; tally = { ok: 0, warn: '', fixed: 0 }; }
  up.total += list.length;
  list.forEach(function (x) { if (save) store('readwrite', function (s) { return s.put({ id: x.id, f: x.f, again: false, old: x.old, go: true }); }); line.push(x); });
  refresh(); pump();
}
function refresh() { if (S && tab === 'closet' && !$('dlg').open && !shot) draw(); }
function pump() {
  if (up && up.verb !== 'Adding') return setTimeout(pump, 800);
  while (going < 2 && line.length) { going++; upload(line.shift()).then(function () { going--; if (up) up.done++; refresh(); pump(); }); }
  if (!going && !line.length && up) {
    up = null; if (S && !$('dlg').open && !shot && tab !== 'me') draw();
    if (!tally.ok && failed.length) { if (failed.length === 1 && failed[0].old && S && !shot) stuck(failed[0]); else toast('Not added. ' + failWhy); return; }
    toast(tally.fixed && tally.fixed === tally.ok ? 'Photo replaced' + (tally.ok > 1 ? ' on ' + tally.ok + ' pieces' : '') : tally.warn ? 'Added ' + tally.ok + ', but not all are sorted. ' + tally.warn : 'Added ' + tally.ok + (tally.ok === 1 ? ' piece' : ' pieces') + (S && S.settings.hasKey && tally.ok ? ' and sorted' : ''));
    if (S && !S.settings.hasKey && tally.ok > tally.fixed && tab === 'closet' && !shot && !$('dlg').open) sortSheet();
  }
}
function upload(x) {
  var o = x.old;
  return shrink(x.f).catch(function (e) { x.dead = !!e.dead; throw e; }).then(function (p) {
    p.id = x.id; p.again = x.again && !o; if (o) p.tags = o.tags;
    return (S.settings.hasKey && (!o || o.retag) ? tagPhoto(p.photo).then(function (t) { p.tags = t; }, function (e) { tally.warn = msg(e); }) : Promise.resolve()).then(function () {
      x.again = true; return store('readwrite', function (s) { return s.put({ id: x.id, f: x.f, again: true, old: o, go: true }); });
    }).then(function () {
      /* a replacement keeps the same id, so what you wore stays linked to it. The new photo is safe on this device before the old one goes. */
      return o ? run('deleteItem', x.id).catch(function (e) { if (!/no longer there/.test(e.message)) throw e; }) : null;
    }).then(function () { return run('addItem', p); }).then(function (r) {
      return o && (o.set || o.wash) ? run('saveItem', { id: x.id, set: o.set, status: o.wash ? 'laundry' : 'ready' }) : r.item;
    }).then(function (n) {
      if (item(n.id)) S.items = S.items.map(function (y) { return y.id === n.id ? n : y; }); else S.items.push(n);
      thumbs[n.id] = p.thumb; delete full[n.id]; seen[n.id] = 1; delete bad[n.id]; tally.ok++; if (o) tally.fixed++;
      return store('readwrite', function (s) { return s.delete(x.id); });
    });
  }).catch(function (e) { failed.push(x); failWhy = msg(e); if (x.dead) return store('readwrite', function (s) { return s.delete(x.id); }); });
}
/* after a restart: what you asked to add goes on by itself, camera photos you have not looked at yet wait for you */
function resume() {
  store('readonly', function (s) { return s.getAll(); }).then(function (l) {
    l = l || []; var go = l.filter(function (x) { return x.go || x.again || x.old; }), have = {}; drafts.forEach(function (d) { have[d.id] = 1; });
    drafts = l.filter(function (x) { return go.indexOf(x) < 0 && !have[x.id]; }).concat(drafts); enqueue(go, false); if (drafts.length) { refresh(); toast(drafts.length + (drafts.length === 1 ? ' photo is' : ' photos are') + ' waiting for you under Closet'); }
  });
}

/* ---------- camera photos wait here until you add them ---------- */
var drafts = []; /* {id, f: photo, t: small picture, off: left out} */
function dropDrafts(l) { drafts = drafts.filter(function (d) { return l.indexOf(d) < 0; }); l.forEach(function (d) { store('readwrite', function (s) { return s.delete(d.id); }); }); }
function reviewSheet() {
  var on = drafts.filter(function (d) { return !d.off; }).length, off = drafts.length - on;
  if (!drafts.length) { shut(); return refresh(); }
  open_(head(drafts.length === 1 ? 'Add this photo?' : 'Which photos do you want to add?') + '<div class="revbar"><button class="btn" data-do="adddrafts"' + (on ? '' : ' disabled') + '>' + (on ? 'Add ' + on + (on === 1 ? ' photo' : ' photos') + ' to my closet' : 'No photos chosen') + '</button></div>' +
    '<p class="soft">Tap a photo to leave it out. Nothing is added until you tap Add.</p><div class="grid">' + drafts.map(function (d, i) {
      return '<button class="pc rev" data-do="pickdraft" data-v="' + d.id + '" aria-pressed="' + !d.off + '" aria-label="Photo ' + (i + 1) + '"><i class="ph"><img alt=""' + (d.t ? ' src="' + d.t + '"' : '') + '></i></button>'; }).join('') + '</div>' +
    '<button class="link" data-do="camera">Take more</button>' + (off ? ' &nbsp; <button class="link" data-do="deldrafts">Delete the ' + off + ' left out</button>' : '') + ' &nbsp; <button class="link" data-do="close">Decide later</button>', 'wide');
  smallOnes();
}
/* small pictures are made one at a time, so many big photos do not fill the phone's memory */
var shrinking = false;
function smallOnes() {
  var d = drafts.filter(function (x) { return !x.t && !x.bad; })[0]; if (!d || shrinking) return; shrinking = true;
  var u = URL.createObjectURL(d.f), im = new Image();
  function next() { URL.revokeObjectURL(u); shrinking = false; smallOnes(); }
  im.onload = function () {
    var k = 320 / Math.max(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    d.t = c.toDataURL('image/jpeg', .8); var b = document.querySelector('.rev[data-v="' + d.id + '"] img'); if (b) b.src = d.t; next();
  };
  im.onerror = function () { d.bad = 1; next(); }; im.src = u;
}
addEventListener('beforeunload', function (e) { if (up || shot) e.preventDefault(); });

/* ---------- camera: one tap, one photo, as many as you like ---------- */
var shot = null;
var LENS = 'dress-me-up-lens';
/* The full, uncropped picture of the lens: without resizeMode none, Chrome may cut the edges off to fit a size, which looks zoomed in. */
function openLens(id) {
  var v = { width: { ideal: 1920 }, height: { ideal: 1440 }, aspectRatio: { ideal: 4 / 3 }, resizeMode: { ideal: 'none' } };
  if (id) v.deviceId = { exact: id }; else v.facingMode = { ideal: 'environment' };
  return navigator.mediaDevices.getUserMedia({ audio: false, video: v });
}
function camera(one) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast('This browser has no camera access. Use From gallery');
  var id = kept(LENS);
  openLens(id).catch(function (e) { if (!id || e.name === 'NotAllowedError') throw e; keep(LENS, ''); return openLens(''); }).then(function (st) {
    var el = document.createElement('div'); el.className = 'cam'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Camera');
    el.innerHTML = '<video autoplay playsinline muted></video><div class="flash"></div><div class="camtop"><b id="cn">' + (one && item(one) ? esc(item(one).name) : 'One piece per photo') + '</b><button data-do="camdone">' + (one ? 'Cancel' : 'Done') + '</button></div>' +
      '<div class="camzoom"><div class="zoom" hidden><button data-do="zoomout" aria-label="Zoom out">\u2212</button><output id="zv" aria-live="polite"></output><button data-do="zoomin" aria-label="Zoom in">+</button></div><button class="lens" data-do="lens" hidden></button></div>' +
      '<div class="cambot"><button class="last" data-do="camundo" aria-label="Remove the last photo" hidden></button><button class="shutter" data-do="snap" aria-label="Take photo"></button><i></i></div>';
    $('toast').hidden = true; document.body.appendChild(el);
    shot = { one: one, st: null, el: el, v: el.querySelector('video'), n: 0, hold: null, awake: null, wait: false, lenses: [], zoom: null };
    show(st);
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { if (shot) shot.awake = w; else w.release(); }, function () {});
    /* the back lenses, once the camera is allowed. The widest one is only named on some phones, so the button goes through all of them. */
    return navigator.mediaDevices.enumerateDevices().then(function (d) {
      if (!shot || shot.el !== el) return;
      shot.lenses = d.filter(function (x) { return x.kind === 'videoinput' && x.deviceId && /back|rear|environment/i.test(x.label); });
      var wide = shot.lenses.filter(function (x) { return /ultra/i.test(x.label); })[0];
      lensButton();
      if (!kept(LENS) && wide && wide.deviceId !== lensNow()) return useLens(wide.deviceId);
    });
  }).catch(function (e) { toast(e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it in the browser settings for this app, or use From gallery' : 'The camera did not start. Close other apps that use it, or use From gallery'); });
}
/* puts a lens on screen, zoomed out as far as it goes */
function show(st) {
  var b = shot.el.querySelector('.shutter'); b.disabled = true; shot.v.onloadeddata = function () { b.disabled = false; b.focus({ preventScroll: true }); };
  shot.st = st; shot.v.srcObject = st; shot.v.play().catch(function () {});
  var t = st.getVideoTracks()[0], c = t.getCapabilities ? t.getCapabilities().zoom : null;
  /* phones count zoom as 1, 2, 3; many webcams as 100, 200, 300 */
  shot.zoom = c && c.max > c.min ? { t: t, min: c.min, max: c.max, one: c.min >= 50 ? 100 : 1, now: c.min } : null;
  shot.el.querySelector('.zoom').hidden = !shot.zoom;
  if (shot.zoom) zoomTo(shot.zoom.min);
}
function zoomTo(z) {
  var o = shot.zoom; if (!o) return;
  o.now = Math.min(o.max, Math.max(o.min, z));
  o.t.applyConstraints({ advanced: [{ zoom: o.now }] }).catch(function () {});
  $('zv').textContent = (Math.round(o.now / o.one * 10) / 10) + '\u00D7';
  shot.el.querySelector('[data-do=zoomout]').disabled = o.now <= o.min; shot.el.querySelector('[data-do=zoomin]').disabled = o.now >= o.max;
}
function lensNow() { var s = shot.st.getVideoTracks()[0].getSettings(); return s.deviceId || ''; }
function lensButton() {
  var b = shot.el.querySelector('.lens'), n = shot.lenses.map(function (x) { return x.deviceId; }).indexOf(lensNow());
  b.hidden = shot.lenses.length < 2; b.textContent = 'Lens ' + (n < 0 ? 1 : n + 1) + ' of ' + shot.lenses.length; b.setAttribute('aria-label', 'Change lens, now ' + b.textContent);
}
function useLens(id) {
  var c = shot, old = lensNow(); if (c.wait) return; c.wait = true; c.el.querySelector('.shutter').disabled = true;
  c.st.getTracks().forEach(function (t) { t.stop(); }); /* phones allow one lens at a time */
  return openLens(id).then(function (st) { return [st, true]; }, function () { return openLens(old).then(function (st) { return [st, false]; }); }).then(function (r) {
    if (shot !== c) return r[0].getTracks().forEach(function (t) { t.stop(); });
    c.wait = false; show(r[0]); lensButton();
    if (r[1]) keep(LENS, id); else { c.lenses = c.lenses.filter(function (x) { return x.deviceId !== id; }); lensButton(); toast('That lens is not available here'); }
  }, function () { if (shot === c) { camDone(); toast('The camera stopped. Open it again'); } });
}
/* every photo is kept on this device at once, but not added. Remove takes back the newest one. */
function draft(b) { var d = { id: newId(), f: b }; drafts.push(d); store('readwrite', function (s) { return s.put({ id: d.id, f: b }); }); return d; }
function commit() { if (shot && shot.hold) { URL.revokeObjectURL(shot.hold.url); shot.hold = null; } }
function snap() {
  var c = shot, v = c.v; if (!v.videoWidth || c.wait) return;
  c.wait = true;
  var k = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight)), cv = document.createElement('canvas');
  cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k); cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
  var fl = c.el.querySelector('.flash'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on'); if (navigator.vibrate) navigator.vibrate(25);
  cv.toBlob(function (b) {
    c.wait = false; if (!b) return; if (c.one) { if (shot === c) camDone(); return replace(c.one, b); } var d = draft(b); if (shot !== c) return refresh();
    commit(); c.n++; c.hold = { d: d, url: URL.createObjectURL(b) }; count();
  }, 'image/jpeg', .88);
}
function count() {
  var l = shot.el.querySelector('.last'); $('cn').textContent = shot.n ? shot.n + (shot.n === 1 ? ' photo' : ' photos') : 'One piece per photo';
  l.hidden = !shot.hold; l.innerHTML = shot.hold ? '<img alt="" src="' + shot.hold.url + '"><span>Remove</span>' : '';
}
function camDone() {
  if (!shot) return; commit(); var c = shot; shot = null;
  c.st.getTracks().forEach(function (t) { t.stop(); }); if (c.awake) c.awake.release().catch(function () {}); c.el.remove();
  if (S) { tab = 'closet'; draw(); if (!c.one && c.n && drafts.length) reviewSheet(); }
}
document.addEventListener('visibilitychange', function () { if (document.hidden) camDone(); });

/* sorts the photos that came in before the AI was on, or that it missed */
function sortAll() {
  var list = S.items.filter(function (i) { return i.status === 'sort'; }), bad = '', good = 0;
  if (!list.length || up) return;
  tab = 'closet'; scrollTo(0, 0);
  work(list, 'Sorting', function (i) {
    if (bad) return Promise.resolve();
    return run('getPhotos', [i.id]).then(function (r) { return tagPhoto(r[i.id]); }).then(function (t) { t.id = i.id; return run('saveItem', t); }).then(function (n) { good++; S.items = S.items.map(function (x) { return x.id === n.id ? n : x; }); }).catch(function (e) { bad = msg(e); });
  }).then(function () { toast(bad ? 'Sorted ' + good + '. ' + bad : 'Sorted ' + good + (good === 1 ? ' piece' : ' pieces')); });
}

/* ---------- actions ---------- */
function ask(fresh) {
  var e = events().filter(function (x) { return x.id === D.event; })[0];
  if (!e) return toast('Pick an event first');
  if (!D.date) return toast('Pick a date first');
  if (fresh) { D.shown = []; D.seen = {}; }
  var turn = D.turn = (D.turn || 0) + 1, date = D.date; /* after Stop, a late answer is ignored */
  function mine_(f) { return function (x) { if (turn === D.turn) return f(x); throw new Error('STOPPED'); }; }
  function step(t) { D.step = t; var b = document.querySelector('[data-do=go]'); if (b && D.busy) b.textContent = t; }
  D.busy = true; D.step = 'Checking the weather'; draw();
  var req = { event: e.base || e.id, date: date, details: e.base ? 'The event is ' + e.name + '. ' + D.details : D.details, shown: D.shown.slice(), seen: Object.keys(D.seen || {}) };
  forecast(date).then(mine_(function (w) { step('Going through your closet'); req.weather = w; req.ask = stylist(); return run('suggest', req); })).then(mine_(function (r) {
    if (!r.ask) return r;
    req.ask = false; req.order = r.ask.order; step('AI stylist is choosing');
    return askAI(r.ask.system + '\n\n' + r.ask.text, r.ask.schema, null, 45).then(function (a) { req.ai = a; }, function (x) { req.aiError = msg(x); }).then(mine_(function () { step('Putting the looks together'); return run('suggest', req); }));
  })).then(mine_(function (r) {
    D.busy = false; addWatches(r.outfits); D.res = r; D.rdate = date; D.rname = e.name; D.rdetails = D.details; D.seen = D.seen || {}; r.outfits.forEach(function (o) { D.shown.push(o.key); o.ids.forEach(function (id) { D.seen[id] = 1; }); });
    if (tab === 'dress') { draw(); $('res').scrollIntoView({ block: 'start' }); }
  })).catch(function (x) { if (turn !== D.turn) return; D.busy = false; if (tab === 'dress') draw(); toast(msg(x)); });
}
function redo() { if (tab === 'dress' && $('res')) $('res').innerHTML = vRes(); }
function dressMe(i, again) {
  var s = S.settings, o = D.res.outfits[i];
  if (!s.hasKey) return ACT.aiguide();
  if (!s.hasMe) { toast('First add your photo here'); tab = 'me'; draw(); scrollTo(0, 0); return; }
  var ids = o.ids.join(); o.making = true; redo();
  makeLook(o.ids.slice(), again).then(function (r) { o.making = false; if (o.ids.join() === ids) { o.image = 'data:image/jpeg;base64,' + r; o.flat = false; } redo(); }, function (e) { o.making = false; redo(); toast(msg(e)); });
}
function save(d, ok) { return run('saveSettings', d).then(function (s) { S.settings = s; if (tab === 'me') draw(); toast(ok); }, function (e) { if (tab === 'me') draw(); toast(msg(e)); }); }
function sure(b, t) { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = t; return false; }

var ready_ = null, readyN = 0, opened = null;
var fresh_ = null;
function copy(t) { return navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject(); }
function inviteSay(t) { var e = $('i_err'); if (e) { e.textContent = t; e.hidden = false; } else toast(t); }
function inviteErr(e) { return /Unknown request/.test(e.message) ? 'Your Google script does not know invitations yet. Put the new Code.gs in first.' : msg(e); }
function inviteSheet() {
  var f = fresh_, phone = navigator.share && PLACE !== 'computer';
  open_(head('Invite a friend') + (f ? '<div class="note"><b>Invitation for ' + esc(f.name) + '</b><br>Send it only to them. It works once, within 7 days.' +
      (phone ? '<button class="btn small" style="margin-top:12px" data-do="sendinvite">Send it</button>' : '') + '<button class="btn small' + (phone ? ' quiet' : '') + '" style="margin-top:10px" data-do="copyinvite">Copy the link</button></div>' : '') +
    '<label for="i_name">Who is it for?</label><input id="i_name" maxlength="40" autocomplete="off" placeholder="Name"><button class="btn' + (f ? ' quiet' : '') + ' small" style="margin-top:12px" data-do="makeinvite">Make an invitation</button><p class="note bad" id="i_err" style="margin-top:12px" hidden></p>' +
    '<div id="i_list"><p class="soft" style="margin-top:20px">Looking up your invitations</p></div>');
  run('invites').then(function (l) {
    if (!$('i_list')) return;
    $('i_list').innerHTML = l.length ? '<h3 style="margin:26px 0 4px">Your invitations</h3>' + l.map(function (x) {
      return '<div class="inv"><div><b>' + esc(x.name) + '</b><span class="soft">' + (x.used ? 'Started ' + esc(nice(ymd(new Date(x.used)))) : x.old ? 'Too old, never used' : 'Waiting, sent ' + esc(nice(ymd(new Date(x.made))))) + '</span></div>' + '<button class="link" data-do="dropinvite" data-v="' + x.id + '">' + (x.used ? 'Remove from list' : 'Cancel') + '</button></div>';
    }).join('') : '';
  }, function (e) { if ($('i_list')) { $('i_list').innerHTML = ''; inviteSay(inviteErr(e)); } });
}
function backedUp() { keep(SAVED, today() + '|' + readyN); draw(); toast('Backup saved. Keep a copy somewhere else, like your email or a cloud drive'); }

var ACT = {
  close: shut,
  connect: function () {
    var t = $('c_link').value.trim(), c = $('c_code').value.trim(), a = readDevice(t) || readDevice(c) || [t.split(/[?#]/)[0], c];
    if (!goodLink(a[0])) return toast('The app link should start with script.google.com and end in /exec');
    if (!goodCode(a[1])) return toast('The secret code is 64 letters and numbers. Copy all of it');
    if (!adopt(a)) toast('This browser cannot remember the code, so it will ask again next time');
    start();
  },
  again_: start,
  relink: function () { lock(''); },
  install: function () { var i = installer; installer = null; i.prompt(); i.userChoice.then(function () { if (S) draw(); else welcome(true); }); },
  share: function () {
    var u = deviceLink();
    (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { toast('Copied. Open it on your other device, then delete the message'); }, function () {
      open_(head('Link for your other device') + '<label for="dl">Copy this</label><textarea id="dl" rows="6" readonly>' + esc(u) + '</textarea>');
    });
  },
  here_: function (b) {
    b.disabled = true;
    keepSafe(); closetDb().then(redeem).then(function () { if (location.hash) history.replaceState(null, '', location.pathname); here = true; if (!keep(HOME, 'device')) toast('This browser may forget your closet. Use a normal window, not a private one'); start(); }, function (e) { b.disabled = false; toast(msg(e)); });
  },
  google: function () { connect(''); }, back_: function () { welcome(true); }, anyway: function () { welcome(true); },
  invites: function () { inviteSheet(); },
  makeinvite: function (b) {
    var n = $('i_name').value.trim(); if (!n) return inviteSay('Type a name first, so you know who has it');
    b.disabled = true; b.textContent = 'Making the invitation';
    run('newInvite', n).then(function (t) { fresh_ = { name: n, url: inviteLink(t) }; inviteSheet(); }, function (e) { b.disabled = false; b.textContent = 'Make an invitation'; inviteSay(inviteErr(e)); });
  },
  sendinvite: function () { navigator.share({ title: 'Dress Me Up', text: 'Your invitation to Dress Me Up. It works once, within 7 days.', url: fresh_.url }).catch(function () {}); },
  copyinvite: function (b) { copy(fresh_ ? fresh_.url : invited).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Copying is blocked here'; }); },
  dropinvite: function (b) { if (!sure(b, 'Tap again')) return; b.disabled = true; run('dropInvite', b.dataset.v).then(function () { inviteSheet(); }, function (e) { inviteSay(msg(e)); }); },
  useinvite: function () { var t = $('w_inv').value.trim(); if (!readInvite(t)) return toast('That is not an invitation. Copy the whole link you got'); invited = t; welcome(true); },
  backup: function (b) {
    if (up) return toast('Wait until the photos are added');
    b.disabled = true; b.textContent = 'Making the file'; var n = S.items.length;
    makeBackup(mine()).then(function (f) {
      ready_ = new File([f], 'dress-me-up-backup-' + today() + '.json', { type: 'application/json' }); readyN = n;
      /* iPhones save a file through the share menu, which only opens right after a tap */
      if (APPLE && navigator.canShare && navigator.canShare({ files: [ready_] })) return open_(head('Your backup is ready') + '<p>Tap the button, then choose Save to Files.</p><button class="btn" data-do="savefile">Save the file</button>');
      var a = document.createElement('a'); a.href = URL.createObjectURL(ready_); a.download = ready_.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); backedUp();
    }).catch(function (e) { toast(msg(e)); draw(); });
  },
  savefile: function () { navigator.share({ files: [ready_] }).then(function () { shut(); backedUp(); }, function () {}); },
  putback: function (b) {
    b.disabled = true; b.textContent = 'Opening the backup'; var k = opened;
    (here ? Promise.resolve() : redeem()).then(function () { return putBackup(k); }).then(function () { if (location.hash) history.replaceState(null, '', location.pathname); keepSafe(); here = true; keep(HOME, 'device'); keep(MINE, JSON.stringify(k.events)); keep(SAVED, k.date ? k.date + '|' + k.count : ''); keep(FINE, ''); thumbs = {}; full = {}; wornPic = {}; FACE = null; bad = {}; seen = {}; D.res = null; D.shown = []; opened = null; shut(); start(); toast('Your closet is back'); },
      function (e) { b.disabled = false; b.textContent = 'Try again'; toast(msg(e)); shut(); });
  },
  wipe: function (b) { if (up) return toast('Wait until the photos are added'); if (!sure(b, 'Tap again to delete your whole closet')) return; store('readwrite', function (s) { return s.clear(); }); failed = []; drafts = []; wipeCloset().then(function () { [HOME, SAVED, MINE, HIDDEN, FINE, STYLIST, AISTEP].forEach(function (k) { keep(k, ''); }); here = false; KEY = ''; thumbs = {}; full = {}; wornPic = {}; FACE = null; D.res = null; D.event = ''; lock(''); toast('Everything is deleted'); }, function (e) { toast(msg(e)); }); },
  sorthand: function () { later = {}; sortSheet(); }, sortas: sortAs, sortskip: function (b) { later[b.dataset.v] = 1; sortSheet(); },
  sortdel: function (b) { if (!sure(b, 'Tap again to delete')) return; b.disabled = true; run('deleteItem', b.dataset.v).then(function () { S.items = S.items.filter(function (x) { return x.id !== b.dataset.v; }); stale = true; sortSheet(); }, function (e) { shut(); toast(msg(e)); }); },
  leave: function (b) { if (sure(b, 'Tap again to disconnect')) { code = ''; KEY = ''; FACE = null; thumbs = {}; keep(CODE, ''); D.res = null; lock(''); } },
  event: function (b) { D.event = b.dataset.v; draw(); },
  newevent: eventSheet,
  addevent: function () {
    var n = $('v_name').value.trim().replace(/\s+/g, ' '), l = mine(); if (!n) return toast('Type a name first');
    var old = S.events.concat(l).filter(function (e) { return e.name.toLowerCase() === n.toLowerCase(); })[0]; if (old) bringBack(old.id);
    if (!old) { old = { id: 'my-' + newId(), name: n, base: $('v_base').value }; if (!keep(MINE, JSON.stringify(l.concat(old)))) return toast('This browser cannot save your event'); }
    D.event = old.id; shut(); draw();
  },
  dropevent: function () {
    var id = D.event, e = events().filter(function (x) { return x.id === id; })[0]; if (!e) return;
    var own = mine().some(function (x) { return x.id === id; });
    if (!(own ? keep(MINE, JSON.stringify(mine().filter(function (x) { return x.id !== id; }))) : keep(HIDDEN, hidden().concat(id).join(',')))) return toast('This browser cannot save that');
    D.event = ''; draw(); toast(e.name + ' is removed.' + (own ? '' : ' To bring it back, tap Something else'));
  },
  unhide: function (b) { bringBack(b.dataset.v); D.event = b.dataset.v; shut(); draw(); },
  go: function () { ask(true); },
  more: function () { ask(false); },
  swap: function (b) { bigPhoto(+b.dataset.i, b.dataset.v); }, wardrobe: function (b) { wardrobe(+b.dataset.i, b.dataset.v, ''); },
  wsec: function (b) { var c = document.querySelector('#sheet .chips').scrollLeft; wardrobe(pk.i, pk.id, b.dataset.v); document.querySelector('#sheet .chips').scrollLeft = c; },
  doswap: function (b) {
    var o = D.res.outfits[+b.dataset.i]; o.ids = swapped(o.ids, b.dataset.old, b.dataset.v);
    o.image = ''; o.why = 'Your own mix.';
    var t = o.ids.map(item), g = function (s) { return t.filter(function (x) { return x.slot === s; })[0].id; }; o.key = 'T:' + g('top') + '+' + g('bottom');
    shut(); redo();
  },
  wear: function (b) {
    var o = D.res.outfits[+b.dataset.i], date = D.rdate; b.disabled = true;
    run('wearOutfit', { ids: o.ids, date: date, event: D.rname, details: D.rdetails }).then(function (w) { S.wears.push(w); o.done = date; o.wid = w.id; redo(); toast('Saved. It will not come back until ' + nice(freeOn(date, S.settings.months))); }, function (e) { b.disabled = false; toast(msg(e)); });
  },
  onme: function (b) { dressMe(+b.dataset.i); },
  again: function (b) { dressMe(+b.dataset.i, true); },
  flip: function (b) { var o = D.res.outfits[+b.dataset.i]; o.flat = !o.flat; redo(); },
  nope: function (b) {
    var o = D.res.outfits[+b.dataset.i]; b.disabled = true;
    run('notForMe', o.key, today()).then(function () { D.res.outfits.splice(D.res.outfits.indexOf(o), 1); redo(); toast('Got it. That top and pants will not be paired again'); }, function (e) { b.disabled = false; toast(msg(e)); });
  },
  select: function () { sel = {}; draw(); }, unselect: function () { sel = null; draw(); },
  pick: function (b) { var id = b.dataset.v; if (sel[id]) delete sel[id]; else sel[id] = 1; var y = scrollY, c = document.querySelector('.chips'), x = c ? c.scrollLeft : 0; draw(); scrollTo(0, y); c = document.querySelector('.chips'); if (c) c.scrollLeft = x; },
  movesheet: moveSheet, moveone: function (b) { sel = {}; sel[b.dataset.v] = 1; moveSheet(); },
  moveto: function (b) { moveTo(b.dataset.v); }, pair: function (b) { pair(b.dataset.v); },
  kind: function (b) { var t = b.dataset.v; moveAll(chosen().map(function (i) { return change(i, t, ''); })); },
  filter: function (b) { filter = b.dataset.v; var x = document.querySelector('.chips').scrollLeft; draw(); document.querySelector('.chips').scrollLeft = x; },
  retry: function () { var l = failed; failed = []; failWhy = ''; enqueue(l, false); },
  forget: function () { failed.forEach(function (x) { store('readwrite', function (s) { return s.delete(x.id); }); }); failed = []; draw(); },
  camera: function () { shut(); camera(''); }, review: reviewSheet,
  pickdraft: function (b) { var d = drafts.filter(function (x) { return x.id === b.dataset.v; })[0], y = $('dlg').scrollTop; if (d) { d.off = !d.off; reviewSheet(); $('dlg').scrollTop = y; } },
  adddrafts: function () { var l = drafts.filter(function (d) { return !d.off; }); drafts = drafts.filter(function (d) { return d.off; }); shut(); tab = 'closet'; enqueue(l.map(function (d) { return { id: d.id, f: d.f, again: false }; }), true); },
  deldrafts: function (b) { if (!sure(b, 'Tap again to delete them')) return; dropDrafts(drafts.filter(function (d) { return d.off; })); reviewSheet(); }, retake: function (b) { shut(); camera(b.dataset.v); }, snap: snap, camdone: camDone,
  zoomout: function () { zoomTo(shot.zoom.now / 1.25); }, zoomin: function () { zoomTo(shot.zoom.now * 1.25); },
  lens: function () { var l = shot.lenses.map(function (x) { return x.deviceId; }); useLens(l[(l.indexOf(lensNow()) + 1) % l.length]); },
  camundo: function () { dropDrafts([shot.hold.d]); URL.revokeObjectURL(shot.hold.url); shot.hold = null; shot.n--; count(); },
  sortall: sortAll, heal: heal,
  fine: function (b) { delete bad[b.dataset.v]; keep(FINE, kept(FINE).split(',').filter(Boolean).concat(b.dataset.v).join(',')); shut(); draw(); },
  edit: function (b) { editSheet(b.dataset.v); },
  wash: function (b) { var i = item(b.dataset.v); b.disabled = true; put({ id: i.id, status: i.status === 'laundry' ? 'ready' : 'laundry' }, i.status === 'laundry' ? 'Back in your closet' : 'In the wash. The app will skip it', b); },
  saveitem: function (b) {
    var d = { id: b.dataset.v }; ['type', 'name', 'color', 'color2', 'pattern', 'dress', 'warm', 'set'].forEach(function (k) { d[k] = $('e_' + k).value; });
    b.disabled = true; put(d, 'Changes saved', b);
  },
  del: function (b) {
    if (!sure(b, 'Tap again to delete for good')) return; b.disabled = true;
    run('deleteItem', b.dataset.v).then(function () { S.items = S.items.filter(function (x) { return x.id !== b.dataset.v; }); D.res = null; shut(); draw(); toast('Deleted'); }, function (e) { b.disabled = false; toast(msg(e)); });
  },
  closeup: function (b) { var p = item(b.dataset.v); if (p) bigView(p, b.dataset.w ? '<button data-do="wornsee" data-v="' + b.dataset.w + '">Back to the outfit</button>' : ''); },
  wornsee: function (b) { wornSee(b.dataset.v); }, wornmake: function (b) { wornMake(b.dataset.v, !!b.dataset.again); }, tome: function () { shut(); tab = 'me'; draw(); scrollTo(0, 0); },
  halt: function () { D.turn++; D.busy = false; draw(); },
  unwear: function (b) {
    if (!sure(b, 'Tap again to remove it')) return; b.disabled = true;
    run('removeWear', b.dataset.v).then(function () { S.wears = S.wears.filter(function (w) { return w.id !== b.dataset.v; }); draw(); toast('Removed. That outfit is free again'); }, function (e) { b.disabled = false; toast(msg(e)); });
  },
  savelook: function (b) { b.disabled = true; save({ look: $('look').value }, 'Saved'); },
  savecity: function (b) { b.disabled = true; var c = $('city').value.trim();
    (c ? findCity(c) : Promise.resolve({ city: '' })).then(function (x) { save(x, c ? 'City saved' : 'City removed'); }, function (e) { b.disabled = false; toast(msg(e)); }); },
  aiguide: function () { aiGuide(S.settings.hasKey ? 0 : Number(kept(AISTEP)) || 0); }, aistep: function (b) { aiGuide(+b.dataset.v); },
  savekey: function (b) {
    var k = $(b.dataset.f).value.trim(), err = b.dataset.f === 'g_key' ? $('g_err') : null;
    function say(t) { if (err) { err.textContent = t; err.hidden = false; } else toast(t); } /* a message at the bottom would be behind the guide */
    if (!k) return say('Paste the key first'); if (err) err.hidden = true;
    b.disabled = true; b.textContent = 'Checking the key';
    google_({ model: TEXT_MODEL, input: 'Reply with ok.' }, k).then(function () { KEY = k; keep(AISTEP, ''); shut(); save({ key: k }, 'The key works. AI is on').then(sortAll); }, function (e) { b.disabled = false; b.textContent = 'Check and save key'; say(msg(e)); });
  },
  nokey: function (b) { if (sure(b, 'Tap again to remove it')) { b.disabled = true; KEY = ''; save({ key: '' }, 'Key removed. AI is off'); } }
};
function put(d, ok, b) {
  run('saveItem', d).then(function (n) { S.items = S.items.map(function (x) { return x.id === n.id ? n : x; }); shut(); if (tab === 'closet') draw(); toast(ok); }, function (e) { b.disabled = false; toast(msg(e)); });
}

document.addEventListener('click', function (ev) {
  var b = ev.target.closest('button'); if (!b) { if (ev.target === $('dlg')) shut(); return; }
  if (b.dataset.tab) { tab = b.dataset.tab; draw(); scrollTo(0, 0); return; }
  if (b.dataset.do) ACT[b.dataset.do](b);
});
document.addEventListener('input', function (ev) { if (ev.target.id === 'd1') D.date = ev.target.value; if (ev.target.id === 'd2') D.details = ev.target.value; });
document.addEventListener('change', function (ev) {
  var t = ev.target;
  if (t.classList.contains('newphoto') && t.files[0]) replace(t.dataset.v, t.files[0]);
  if (t.id === 'files') { addFiles(t.files); t.value = ''; }
  if (t.id === 'restore' && t.files[0]) {
    readBackup(t.files[0]).then(function (b) {
      var n = S && here ? S.items.length : 0; opened = b;
      open_(head('Open this backup?') + '<p>It holds ' + b.count + (b.count === 1 ? ' piece' : ' pieces') + (b.date ? ' from ' + esc(nice(b.date)) : '') + '.' + (n ? ' It replaces the ' + n + (n === 1 ? ' piece' : ' pieces') + ' you have here now.' : '') + '</p><button class="btn" data-do="putback">' + (n ? 'Replace my closet' : 'Open my closet') + '</button>');
    }, function (e) { toast(msg(e)); });
    t.value = '';
  }
  if (t.id === 'mon') {
    var want = Number(t.value);
    save({ months: want }, 'Outfits now rest ' + months(want)).then(function () { if (S && S.settings.months > want) toast('Your Google script still has the old 3-month minimum. Put the new Code.gs in first'); });
  }
  if (t.id === 'ai') { if (!keep(STYLIST, t.checked ? 'on' : '')) { t.checked = false; toast('This browser cannot save that choice'); } $('aisay').textContent = aiSay(); }
  if (t.id === 'strict') save({ strict: t.checked }, t.checked ? 'Shirts and jackets rest too' : 'Only full outfits rest');
  if (t.id === 'e_type' && S.types[t.value]) { $('e_dress').value = S.types[t.value].dress; $('e_warm').value = S.types[t.value].warm; }
  if (t.dataset.face !== undefined && t.files[0]) {
    toast('Saving your face photo');
    shrink(t.files[0]).then(function (p) { return run('saveLook', 'face', p.photo).then(function (ok) { if (!ok) throw new Error('That photo could not be saved. Try another one.'); FACE = p.photo; if (tab === 'me') draw(); toast('Saved. New pictures use it. For an old one, tap New picture'); }); }).catch(function (e) { toast(msg(e)); });
    t.value = '';
  }
  if (t.id === 'mefile' && t.files[0]) {
    toast('Saving your photo');
    var warn = '';
    shrink(t.files[0]).then(function (p) {
      return (S.settings.hasKey ? readLook(p.photo).then(function (l) { p.look = l; }, function (e) { warn = msg(e); }) : Promise.resolve()).then(function () { return run('getPhotos', ['look:face']); }).then(function (f) {
        return run('saveMe', p).then(function (s) { return !f['look:face'] ? s : run('saveLook', 'face', f['look:face']).then(function () { FACE = f['look:face']; return s; }, function () { FACE = null; warn = 'Your photo is saved. Add your face photo again'; return s; }); });
      }).then(function (s) {
        S.settings = s; thumbs.me = p.thumb; wornPic = {}; if (D.res) D.res.outfits.forEach(function (o) { o.image = ''; }); if (tab === 'me') draw(); toast(warn || 'Your photo is saved');
      });
    }).catch(function (e) { toast(msg(e)); });
  }
});

$('dlg').addEventListener('close', function () { fresh_ = null; if (stale) { stale = false; refresh(); } });
function loadThumbs(from) {
  run('getThumbs', from).then(function (r) {
    for (var k in r.thumbs) thumbs[k] = r.thumbs[k];
    if (!$('dlg').open && document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].indexOf(document.activeElement.tagName) < 0) draw();
    if (r.next) loadThumbs(r.next); else inspect();
  }, function () { toast('Some pictures did not load. Close and reopen the app.'); });
}
function lock(why) {
  S = null; sel = null; shut(); $('nav').hidden = true; $('movebar').hidden = true; $('face').hidden = true;
  if (why || (link && !invited)) connect(why); else welcome();
}
function connect(why) {
  $('main').innerHTML = '<div class="lock"><h1>Connect this device</h1>' + (why ? '<div class="note bad">' + esc(why) + '</div>' : '') + '<div class="panel"><p class="soft">Only for a closet that is already set up with Google Apps Script.</p>' +
    '<label for="c_link">App link</label><input id="c_link" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Ends in /exec" value="' + esc(link) + '">' +
    '<label for="c_code">Secret code</label><input id="c_code" type="password" autocomplete="off" placeholder="From the setup log">' +
    '<button class="btn" style="margin-top:18px" data-do="connect">Connect</button><p class="soft" style="margin:14px 0 0">Both stay on this device only.</p></div><button class="link" data-do="back_">Keep a closet on this ' + PLACE + ' instead</button></div>';
}
/* The first screen for someone new. On an iPhone the installed app and the browser each have their own storage, so there the app is installed first. */
function welcome(go) {
  var inside = /FBAN|FBAV|Instagram|Line\/|; wv\)/.test(UA), pass = !!kept(PASS), ok = pass || !!readInvite(invited), first = APPLE && !installed() && !go && ok;
  var note = inside ? '<div class="note"><b>Open this in ' + (APPLE ? 'Safari' : 'Chrome') + ' first.</b> You are inside another app, which may not keep your closet. Use its menu and choose to open in the browser.</div>' : '';
  $('main').innerHTML = '<div class="lock" id="hello"><h1>Outfits from the clothes you own</h1><p class="lead">Photograph your clothes once. Say where you are going, and the app dresses you for the event and the weather, without repeating an outfit for months.</p><div class="panel">' + (ok ? note : '') +
    (first ? '<h2>Install it first</h2><ol class="steps">' + (pass ? '' : '<li>Copy your invitation.<button class="btn quiet small" style="margin-top:8px" data-do="copyinvite">Copy my invitation</button></li>') + '<li>Tap the Share button in the browser.</li><li>Choose Add to Home Screen, then Add.</li><li>Open Dress Me Up from your Home Screen' + (pass ? '.' : ' and paste the invitation.') + '</li></ol><button class="link" data-do="anyway">Use it in the browser instead</button>'
      : ok ? '<button class="btn" data-do="here_">Start on this ' + PLACE + '</button>' + (installer ? '<button class="btn quiet" style="margin-top:10px" data-do="install">Install the app</button>' : '') +
        '<p class="soft" style="margin:14px 0 0">' + (pass ? '' : 'Your invitation works once, on one device. Start on the one you want to use. ') + 'Your clothes and photos are saved on this ' + PLACE + ' only.</p>'
      : '<h2>By invitation only</h2><p>Open the invitation link you got, or paste it here. No invitation? Ask the person who told you about the app.</p><label for="w_inv">Invitation link</label><input id="w_inv" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn" style="margin-top:14px" data-do="useinvite">Continue</button>') + '</div>' +
    (first || !ok ? '' : '<label class="link filelink">Open a backup file<input type="file" id="restore" aria-label="Choose a backup file"></label>') + '<button class="link" data-do="google">Connect to my Google closet</button></div>';
}
function start() {
  if (here) keep(PASS, '1'); /* closets started before invitations existed stay open */
  if (!here && (!goodLink(link) || !goodCode(code))) return lock('');
  $('main').innerHTML = '<p class="busy">Opening your closet</p>';
  run('boot').then(function (r) { S = r; tab = S.items.length ? 'dress' : 'closet'; draw(); loadThumbs(2); resume(); }, function (e) {
    if (!code && !here) return;
    $('main').innerHTML = '<h1>The app did not open</h1><div class="note bad">' + esc(msg(e)) + '</div><button class="btn" data-do="again_">Try again</button>' + (here ? '' : '<button class="link" data-do="relink">Change the app link</button>');
  });
}
function adopt(a) { here = false; keep(HOME, ''); link = a[0]; code = a[1]; return keep(LINK, link) && keep(CODE, code); }
function fromAddress() {
  var a = readDevice(location.hash), v = readInvite(location.hash);
  /* an invitation stays in the address until it is used, so "open in browser" from a chat app takes it along */
  if (v && !here && !(link && code)) { invited = location.href; return; }
  if (location.hash) history.replaceState(null, '', location.pathname);
  if (a) adopt(a);
}
addEventListener('hashchange', function () { fromAddress(); start(); });
addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installer = e; if (S && tab === 'me') draw(); else if ($('hello')) welcome(true); });
addEventListener('appinstalled', function () { installer = null; if (S && tab === 'me') draw(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
fromAddress();
start();
