// The mix transpiled and bundled page code has: modules in closures, short names shared by every scope,
// `void 0`, typeof tests, options with absent properties, strings read by character, small arrays.
(function (modules) {
  var cache = {};
  function load(id) {
    if (cache[id]) return cache[id].exports;
    var m = cache[id] = { exports: {}, id: id, loaded: !1 };
    modules[id].call(m.exports, m, m.exports, load);
    m.loaded = !0;
    return m.exports;
  }
  var total = 0;
  for (var round = 0; round < 400; round++) total = (total + load('app').run(round)) | 0;
  return total;
})({
  util: function (e, t, n) {
    var r = Object.prototype.hasOwnProperty, o = 'k';
    function i(e) { return e && 'object' === typeof e && !Array.isArray(e); }
    function a(e, t) { for (var n in t) r.call(t, n) && '__proto__' !== n && 'constructor' !== n && 'prototype' !== n && (e[n] = i(t[n]) && i(e[n]) ? a(e[n], t[n]) : t[n]); return e; }
    function s(e) { var t = 5381; for (var n = 0; n < e.length; n++) t = (t * 33 ^ e.charCodeAt(n)) >>> 0; return t; }
    t.assign = a; t.hash = s; t.key = function (e) { return o + e; };
    t.each = function (e, t) { for (var n = 0, r = e.length; n < r; n++) if (!1 === t(e[n], n)) break; };
  },
  store: function (e, t, n) {
    var r = n('util'), o = 0;
    t.create = function (e) {
      var t = [], n = r.assign({}, e), i = void 0;
      return {
        id: o++,
        get: function (e) { return void 0 === e ? n : n[e]; },
        set: function (e, o) { if (n[e] !== o) { n[e] = o; i = e; r.each(t, function (t) { t(e, o); }); } },
        on: function (e) { t.push(e); return function () { t.splice(t.indexOf(e), 1); }; },
        last: function () { return i; }
      };
    };
  },
  view: function (e, t, n) {
    var r = n('util');
    function o(e, t) {
      var n = t || {}, o = n.className ? n.className.split(' ') : [];
      n.active && o.push('active'); n.hidden && o.push('hidden'); null != n.size && o.push('size-' + n.size);
      return { type: e, props: n, key: void 0 !== n.key ? '' + n.key : null, ref: n.ref || null, cls: o.join(' '), kids: [] };
    }
    function i(e) { var t = [e.type, e.key, e.cls].join('|'); for (var n = 0; n < e.kids.length; n++) t += i(e.kids[n]); return t; }
    t.h = function (e, t) { var n = o(e, t); for (var r = 2; r < arguments.length; r++) { var i = arguments[r]; null != i && !1 !== i && n.kids.push(i); } return n; };
    t.text = i; t.hash = function (e) { return r.hash(i(e)); };
  },
  app: function (e, t, n) {
    var r = n('store'), o = n('view'), i = n('util');
    t.run = function (e) {
      var t = r.create({ list: [1, 2, 3], user: { name: 'a' + e, admin: !1 } }), n = 0, a = t.on(function (e, t) { n += typeof t === 'number' ? t : 1; });
      t.set('page', e % 7); t.set('user', { name: 'b' }); t.set('page', e % 5);
      var s = o.h('div', { className: 'card wide', active: e % 2 === 0, key: e }, o.h('span', { size: e % 3 }), t.get('missing'), !1, o.h('p', null));
      a(); t.set(i.key(e), -1);
      return n + o.hash(s) + (t.last() || '').length;
    };
  }
});
