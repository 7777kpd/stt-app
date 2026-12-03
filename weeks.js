/* weeks.js — «Итоги»: переключатель Неделя | Месяц для агента, СВ и ТМ (03.12.2026).
   Один общий файл для index.html, sv-app.html и tm-app.html: страница отдаёт ему свой экран «Итоги месяца»
   (wrap — для HTML-строки, decorate — для готового блока), а он добавляет сверху «Неделя | Месяц» и сам
   рисует неделю. Данные — один запрос /api/{agent|sv|tm}/{id}/week (недели из weekly_stats, текущая — из кэша
   руководителя). Проценты уже посчитаны сервером; здесь только показ и среднее за 4 прошлые недели.
   Подключение: STTWeeks.cfg(API, 'sv', () => telegramId);  */
(function () {
  var S = { mode: 'week', wi: null, data: null, gw: null, mon: {}, monBusy: {}, my: 0, mm: 0, state: 'idle', api: '', role: 'agent', getId: function () { return null; } };
  var MONTHS_G = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var DOW = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

  var css = '.wk-seg{display:flex;background:var(--bg,#F0EADC);border-radius:11px;padding:3px;margin:2px 0 12px}' +
    '.wk-seg button{flex:1;border:0;background:transparent;font-family:inherit;font-size:12.5px;font-weight:700;color:var(--ink-soft,#8B8578);padding:8px 0;border-radius:8px;cursor:pointer}' +
    '.wk-seg button.on{background:var(--card,#fff);color:var(--ink,#2C2A26)}' +
    '.wk-nav{display:flex;align-items:center;justify-content:space-between;margin:0 0 14px;position:sticky;top:6px;z-index:5;background:var(--card,#fff);border:1.5px solid #B9AE8F;border-radius:100px;padding:3px;box-shadow:0 0 0 6px var(--bg,#F0EADC),0 4px 10px rgba(0,0,0,.15)}' +
    '.wk-nav button{border:0;background:#CBBE95;border-radius:100px;width:36px;height:36px;font-size:15px;font-weight:800;color:var(--ink-soft,#8B8578);cursor:pointer}' +
    '.wk-nav button:disabled{opacity:.35}.wk-nav span{font-size:13.5px;font-weight:800;color:var(--ink,#2C2A26)}' +
    '.wk-card{background:var(--card,#fff);border-radius:16px;padding:16px;margin-bottom:12px}' +
    '.wk-lbl{font-size:11px;font-weight:800;letter-spacing:.06em;color:var(--ink-soft,#8B8578);text-transform:uppercase}' +
    '.wk-big{font-size:44px;font-weight:800;line-height:1.1}.wk-d{font-size:14px;font-weight:800;margin-left:8px}' +
    '.wk-track{height:8px;border-radius:5px;background:var(--line,#ECE6D8);margin:10px 0 4px;position:relative}' +
    '.wk-track i{display:block;height:100%;border-radius:5px}.wk-track b{position:absolute;top:-3px;width:2px;height:14px;background:var(--ink,#2C2A26);left:75%}' +
    '.wk-cap{font-size:11px;color:var(--ink-soft,#8B8578);text-align:right}' +
    '.wk-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}' +
    '.wk-tile{background:var(--bg,#F0EADC);border-radius:12px;padding:10px 4px;text-align:center}' +
    '.wk-tile b{display:block;font-size:17px}.wk-tile small{display:block;font-size:10.5px;color:var(--ink-soft,#8B8578);margin-top:2px}.wk-tile em{display:block;font-size:11px;font-style:normal;font-weight:700;min-height:14px;margin-top:2px}' +
    '.wk-note{font-size:12px;color:var(--ink-soft,#8B8578);margin:10px 2px 0;line-height:1.4}' +
    '.wk-formula{font-size:12px;color:var(--ink-soft,#8B8578);text-align:center;margin-top:10px}.wk-formula b{color:var(--ink,#2C2A26)}' +
    '.wk-row{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line,#ECE6D8);font-size:13.5px}' +
    '.wk-row span{flex:1;min-width:0;font-weight:700}.wk-row b{width:46px;text-align:right}.wk-row em{width:40px;text-align:right;font-style:normal;font-weight:700;font-size:12px}' +
    '.wk-bars{display:flex;align-items:flex-end;gap:6px;height:96px;margin:10px 0 4px}.wk-bars div{flex:1;text-align:center;font-size:10px;color:var(--ink-soft,#8B8578);cursor:pointer}' +
    '.wk-bars i{display:block;border-radius:5px 5px 0 0;background:#8B8578;margin-bottom:3px}.wk-bars .on i{background:var(--ink,#2C2A26)}.wk-bars .now i{background:#BDB6A6}.wk-bars b{display:block;font-size:10.5px;color:var(--ink,#2C2A26)}' +
    '.wk-empty{text-align:center;color:var(--ink-soft,#8B8578);padding:30px 10px;font-size:14px}';
  function injectCss() {
    if (document.getElementById('wk-css')) return;
    var st = document.createElement('style'); st.id = 'wk-css'; st.textContent = css; document.head.appendChild(st);
  }

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var ddmm = function (iso) { return iso.slice(8, 10) + '.' + iso.slice(5, 7); };
  var dif = function (a, b) { return a == null || b == null ? null : Math.round((a - b) * 10) / 10; };
  var sysColor = function (v) { return v == null ? 'var(--ink-soft,#8B8578)' : v >= 75 ? '#3B9B5A' : v >= 50 ? '#D98A2B' : '#B5392B'; };
  var hiColor = function (v) { return v == null ? 'var(--ink-soft,#8B8578)' : v >= 90 ? '#3B9B5A' : v >= 80 ? '#D98A2B' : '#B5392B'; };
  var COMP = [['sys', 'системная', sysColor], ['clean', 'чистая', sysColor], ['stt', 'СТТ точек', sysColor],
    ['cats', 'категории', hiColor], ['tasks', 'удержание базы', hiColor], ['top5', 'ТОП-5', sysColor]];
  function delta(d) {
    if (d == null || d === 0) return '<em style="color:var(--ink-soft,#8B8578)">' + (d === 0 ? '0' : '') + '</em>';
    return '<em style="color:' + (d > 0 ? '#3B9B5A' : '#B5392B') + '">' + (d > 0 ? '▲ +' : '▼ ') + d + '</em>';
  }

  function avgPart(parts) {
    parts = parts.filter(Boolean);
    if (!parts.length) return null;
    var pct = {};
    ['sys', 'clean', 'stt', 'cats', 'tasks', 'load', 'load_full', 'top5', 'avg', 'gold', 'prio'].forEach(function (k) {
      var v = parts.map(function (p) { return p.pct[k]; }).filter(function (x) { return x != null; });
      pct[k] = v.length ? Math.round(v.reduce(function (a, b) { return a + b; }, 0) / v.length * 10) / 10 : null;
    });
    pct.top5_in_avg = parts[0].pct.top5_in_avg; pct.load_in_avg = parts[0].pct.load_in_avg;
    return { pct: pct };
  }
  function avgGroups(gs) {
    gs = gs.filter(Boolean);
    if (!gs.length) return null;
    var names = {}; gs.forEach(function (g) { Object.keys(g.children).forEach(function (n) { names[n] = 1; }); });
    var ch = {}; Object.keys(names).forEach(function (n) { ch[n] = avgPart(gs.map(function (g) { return g.children[n]; })); });
    return { total: avgPart(gs.map(function (g) { return g.total; })), children: ch, n: gs.length };
  }

  // Золотые зоны: среднее — из шести показателей (система, чистая, СТТ, удержание, золото, приоритет); категории, ТОП-5 и нагрузка не входят.
  function mean6(p) {
    var v = [p.sys, p.clean, p.stt, p.tasks, p.gold, p.prio].filter(function (x) { return x != null; });
    return v.length ? Math.round(v.reduce(function (a, b) { return a + b; }, 0) / v.length * 10) / 10 : null;
  }
  function gv(e, prev) {
    if (!e) return null;
    var gold = e.o ? e.g / e.o * 100 : e.gold;
    if (!prev) return { gold: gold, prio: e.prio };
    return { gold: e.d_gold != null ? gold - e.d_gold : null, prio: e.d_prio != null ? e.prio - e.d_prio : null };
  }
  function gpart(c, v, ownAvg) {
    if (!c) return c;
    var pc = {}; for (var k in c.pct) pc[k] = c.pct[k];
    pc.g6 = true; pc.gold = v ? v.gold : null; pc.prio = v ? v.prio : null;
    pc.avg = ownAvg === false ? null : mean6(pc);
    return { pct: pc };
  }
  function gentry(w, name) {           // золото и приоритет подчинённого: по уровню (lv) или по агенту (rows)
    if (!w) return null;
    var lvl = (w.lv || {})[S.data.child_level] || {};
    return lvl[name] || (w.rows || {})[name] || null;
  }
  function goldGroup(g, w, prev) {
    if (!g || !w) return g;
    var out = { total: gpart(g.total, gv(w.total, prev), prev && (w.total.d_gold == null || w.total.d_prio == null) ? false : true), children: {} };
    Object.keys(g.children || {}).forEach(function (n) {
      var e = gentry(w, n);
      out.children[n] = gpart(g.children[n], gv(e, prev), prev && e && (e.d_gold == null || e.d_prio == null) ? false : true);
    });
    if (g.n) out.n = g.n;
    return out;
  }
  function isGold() { return !!(S.gw && Object.keys(S.gw).length); }
  function list() {
    var d = S.data, a = (d.weeks || []).map(function (w) { return { g: w, start: w.start, end: w.end, cur: false }; });
    if (d.current) a.push({ g: d.current.now, start: d.current.start, end: d.current.end, cur: true, days: d.current.days, base: d.current.base });
    if (isGold()) a.forEach(function (x) {
      var w = S.gw[x.start];
      if (!w) { x.g = null; return; }
      x.g = goldGroup(x.g, w, false);
      if (x.cur && x.base) x.base = goldGroup(x.base, w, true);
    });
    return a.filter(function (x) { return x.g; });
  }

  // Итоговая цифра, плитки показателей, формула и список подчинённых — общие для недели и месяца
  function panel(g, prior, label, note) {
    var t = g.total, pc = t.pct, pp = (prior && prior.total && prior.total.pct) || {};
    var d = dif(pc.avg, pp.avg);
    var used = [], g6 = !!pc.g6;
    var comps = g6 ? [['sys', 'системная', sysColor], ['clean', 'чистая', sysColor], ['stt', 'СТТ точек', sysColor], ['tasks', 'удержание базы', hiColor],
      ['gold', 'золото', function () { return '#C99A2E'; }], ['prio', 'приоритет', function () { return '#8B8578'; }]] : COMP;
    var fmt = function (k, v) { return (k === 'gold' || k === 'prio') ? (Math.abs(v) < 10 ? String(Math.round(v * 10) / 10).replace('.', ',') : Math.round(v)) + '%' : v + '%'; };
    var tiles = comps.filter(function (c) { return pc[c[0]] != null && (c[0] !== 'top5' || pc.top5_in_avg !== false); }).map(function (c) {
      used.push(Math.round(pc[c[0]] * 10) / 10);
      return '<div class="wk-tile"><b style="color:' + c[2](pc[c[0]]) + '">' + fmt(c[0], pc[c[0]]) + '</b><small>' + c[1] + '</small>' + delta(dif(pc[c[0]], pp[c[0]])) + '</div>';
    }).join('');
    var loadIn = !g6 && pc.load_in_avg !== false && pc.load != null;
    var formula = used.concat(loadIn ? ['нагрузка ' + pc.load] : []);
    var hero = '<div class="wk-card"><div class="wk-lbl">' + label + '</div>' +
      '<div style="margin-top:4px"><span class="wk-big" style="color:' + sysColor(pc.avg) + '">' + (pc.avg == null ? '—' : pc.avg + '%') + '</span>' +
      (d == null ? '' : '<span class="wk-d" style="color:' + (d > 0 ? '#3B9B5A' : d < 0 ? '#B5392B' : 'var(--ink-soft)') + '">' + (d > 0 ? '▲ +' : d < 0 ? '▼ ' : '') + d + '</span>') + '</div>' +
      '<div class="wk-track"><i style="width:' + Math.min(100, pc.avg || 0) + '%;background:' + sysColor(pc.avg) + '"></i><b></b></div><div class="wk-cap">цель 75%</div>' +
      '<div class="wk-tiles">' + tiles + '</div>' +
      (formula.length ? '<div class="wk-formula">(' + formula.join(' + ') + ') ÷ ' + formula.length + ' = <b>' + (pc.avg == null ? '—' : pc.avg + '%') + '</b></div>' : '') +
      '<div class="wk-note">' + note + '</div></div>';
    var kids = '', names = Object.keys(g.children || {});
    if (!(S.role === 'agent' && S.data.child_level === 'agent') && names.length) {
      names.sort(function (a, b) { return (g.children[b].pct.avg == null ? -1 : g.children[b].pct.avg) - (g.children[a].pct.avg == null ? -1 : g.children[a].pct.avg); });
      kids = '<div class="wk-card"><div class="wk-lbl">' + esc(S.data.child_level_name || 'Состав') + '</div>' + names.map(function (nm) {
        var c = g.children[nm], p = prior && prior.children[nm];
        return '<div class="wk-row"><span>' + esc(nm) + '</span>' + delta(dif(c.pct.avg, p && p.pct.avg)) + '<b style="color:' + sysColor(c.pct.avg) + '">' + (c.pct.avg == null ? '—' : Math.round(c.pct.avg) + '%') + '</b></div>';
      }).join('') + '</div>';
    }
    return hero + kids;
  }

  function weekHtml() {
    if (S.state === 'loading' || S.state === 'idle') return '<div class="wk-empty">Загрузка недель…</div>';
    if (S.state === 'error') return '<div class="wk-empty">Не удалось загрузить недели. Попробуйте позже.</div>';
    var L = list();
    if (!L.length) return '<div class="wk-empty">Недельные итоги появятся после первой полной недели.</div>';
    if (S.wi == null || S.wi < 0 || S.wi >= L.length) S.wi = L.length - 1;
    var i = S.wi, w = L[i];
    var prior = w.cur ? w.base : avgGroups(L.slice(Math.max(0, i - 4), i).filter(function (x) { return !x.cur; }).map(function (x) { return x.g; }));
    var n = prior ? prior.n : 0;
    var e = new Date(w.end + 'T00:00:00');
    var span = w.cur ? (w.days > 1 ? 'пн–' + DOW[e.getDay()] : 'пн') : ddmm(w.start) + '–' + ddmm(w.end);
    var vs = n ? 'к среднему за ' + (n === 1 ? 'прошлую неделю' : n + ' прошлые недели') : 'сравнить пока не с чем';
    var nav = '<div class="wk-nav"><button onclick="STTWeeks.shift(-1)"' + (i === 0 ? ' disabled' : '') + '>‹</button><span>' +
      (w.cur ? 'Идёт · ' : '') + span + (w.cur ? '' : ' · закрыта') + '</span><button onclick="STTWeeks.shift(1)"' + (i === L.length - 1 ? ' disabled' : '') + '>›</button></div>';
    var vals = L.map(function (x) { return x.g.total.pct.avg; }), mx = Math.max.apply(null, vals.filter(function (v) { return v != null; }).concat([1]));
    var trend = '<div class="wk-card"><div class="wk-lbl">Тренд по неделям</div><div class="wk-bars">' + L.map(function (x, k) {
      var v = vals[k];
      return '<div class="' + (k === i ? 'on ' : '') + (x.cur ? 'now' : '') + '" onclick="STTWeeks.pick(' + k + ')"><b>' + (v == null ? '—' : Math.round(v)) + '</b><i style="height:' + (v == null ? 2 : Math.max(4, Math.round(v / mx * 62))) + 'px"></i>' + (x.cur ? 'идёт' : ddmm(x.start)) + '</div>';
    }).join('') + '</div><div class="wk-note" style="margin-top:0">Балл (среднее) по неделям. Серая — неделя ещё идёт.</div></div>';
    return nav + trend + panel(w.g, prior, w.cur ? 'Неделя идёт · ' + span : 'Результат недели ' + span,
      w.cur ? 'Неделя идёт, считаем ' + span + '. Изменение — ' + vs + ' за те же дни. Итог недели зафиксируется в понедельник.'
            : 'Итог недели зафиксирован. Изменение — ' + vs + '.');
  }

  // ---------- Месяц (золотые зоны) ----------
  var MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
  function curYM() { var t = S.data && S.data.today ? new Date(S.data.today + 'T00:00:00') : new Date(); return [t.getFullYear(), t.getMonth() + 1]; }
  function monthHtml() {
    var c = curYM();
    if (!S.my) { S.my = c[0]; S.mm = c[1]; }
    var y = S.my, m = S.mm, isCur = y === c[0] && m === c[1], key = y + '-' + m, rec = S.mon[key];
    var nav = '<div class="wk-nav"><button onclick="STTWeeks.shiftM(-1)"' + (y * 12 + m <= c[0] * 12 + c[1] - 4 ? ' disabled' : '') + '>‹</button><span>' + MONTHS[m - 1] + ' ' + y + (isCur ? ' · идёт' : ' · закрыт') +
      '</span><button onclick="STTWeeks.shiftM(1)"' + (isCur ? ' disabled' : '') + '>›</button></div>';
    if (!rec) { loadMonth(y, m); return nav + '<div class="wk-empty">Загрузка…</div>'; }
    if (rec.error) return nav + '<div class="wk-empty">Не удалось загрузить месяц. Попробуйте позже.</div>';
    var d = rec.d;
    if (d.empty || !d.now) return nav + '<div class="wk-empty">' + (isCur ? 'Месяц начался сегодня — первые цифры появятся завтра.' : 'За этот месяц данных нет.') + '</div>';
    var w = rec.gs && rec.gs.total ? rec.gs : null;
    if (!w) return nav + '<div class="wk-empty">Нет данных по золотому заказу за этот период.</div>';
    var now = goldGroup(d.now, w, false), prior = d.prev ? goldGroup(d.prev, w, true) : null;
    var e = d.to ? ddmm(d.to) : '';
    var note = isCur ? 'Месяц идёт: с 1-го по ' + e + '. Изменение — к тем же дням прошлого месяца.' : 'Итоги закрытого месяца. Изменение — к среднему за предыдущие месяцы (до 3, сколько есть в архиве).';
    return nav + panel(now, prior, (isCur ? 'Среднее за ' + MONTHS[m - 1] + ' · по ' + e : 'Среднее за ' + MONTHS[m - 1]), note);
  }
  function loadMonth(y, m) {
    var key = y + '-' + m, id = S.getId(), c = curYM();
    if (S.monBusy[key] || !id) return;
    S.monBusy[key] = 1;
    var q = (y === c[0] && m === c[1]) ? 'p=cur' : 'p=month&y=' + y + '&m=' + m;
    var f = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    Promise.all([f(S.api + '/api/' + S.role + '/' + id + '/month6?month=' + m + '&year=' + y), f(S.api + '/api/gold/' + id + '/summary?' + q).catch(function () { return null; })])
      .then(function (r) { S.mon[key] = { d: r[0], gs: r[1] }; })
      .catch(function () { S.mon[key] = { error: true }; })
      .then(function () { delete S.monBusy[key]; apply(); });
  }

  function seg() {
    return '<div class="wk-seg"><button class="' + (S.mode === 'week' ? 'on' : '') + '" onclick="STTWeeks.set(\'week\')">Неделя</button><button class="' + (S.mode === 'month' ? 'on' : '') + '" onclick="STTWeeks.set(\'month\')">Месяц</button></div>';
  }
  function apply() {
    var goldMonth = S.mode === 'month' && S.state === 'ok' && isGold();    // золотые зоны: месяц рисуем сами (шесть показателей)
    document.querySelectorAll('.wk-host').forEach(function (h) {
      var m = h.querySelector('.wk-m'), w = h.querySelector('.wk-w'), sg = h.querySelector('.wk-segwrap');
      if (sg) sg.innerHTML = seg();
      var showW = S.mode === 'week' || goldMonth;
      if (m) m.hidden = showW;
      if (w) { w.hidden = !showW; if (showW) w.innerHTML = S.mode === 'week' ? weekHtml() : monthHtml(); }
    });
  }
  function load() {
    if (S.state === 'loading' || S.state === 'ok') return;
    var id = S.getId();
    if (!id) return;
    S.state = 'loading';
    var gp = fetch(S.api + '/api/gold/' + id + '/weeks').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    fetch(S.api + '/api/' + S.role + '/' + id + '/week').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { return gp.then(function (gw) { S.gw = gw; S.data = j; S.state = 'ok'; apply(); }); })
      .catch(function () { S.state = 'error'; apply(); });
  }

  window.STTWeeks = {
    cfg: function (api, role, getId) { S.api = api; S.role = role; S.getId = getId; injectCss(); },
    // HTML-строка экрана «Итоги месяца» → строка с переключателем (sv-app, tm-app)
    wrap: function (html) {
      injectCss();
      setTimeout(function () { apply(); load(); }, 0);
      return '<div class="wk-host"><div class="wk-segwrap">' + seg() + '</div><div class="wk-m"' + (S.mode === 'month' ? '' : ' hidden') + '>' + html + '</div><div class="wk-w"' + (S.mode === 'week' ? '' : ' hidden') + '></div></div>';
    },
    // готовый блок экрана (index.html): оборачиваем его содержимое
    decorate: function (el) {
      if (!el || el.querySelector(':scope > .wk-host')) return;
      injectCss();
      var host = document.createElement('div'); host.className = 'wk-host';
      host.innerHTML = '<div class="wk-segwrap"></div><div class="wk-m"></div><div class="wk-w"></div>';
      var m = host.querySelector('.wk-m');
      while (el.firstChild) m.appendChild(el.firstChild);
      el.appendChild(host);
      apply(); load();
    },
    set: function (mode) { S.mode = mode; apply(); load(); },
    shiftM: function (step) { var m = S.mm + step, y = S.my; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } S.my = y; S.mm = m; apply(); },
    shift: function (step) { S.wi = (S.wi == null ? list().length - 1 : S.wi) + step; apply(); },
    pick: function (k) { S.wi = k; apply(); },
    reload: function () { S.state = 'idle'; S.data = null; load(); }
  };
})();
