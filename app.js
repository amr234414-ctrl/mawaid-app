/* مواعيد — Mawaid appointment booking. Static app, data in localStorage. */
(function () {
  'use strict';

  var KEY = 'mawaid.v1';
  var SLOT = 30;
  var AHEAD = 14;

  /* ---------- helpers ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseISO(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function todayISO() { return iso(new Date()); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function t(k) {
    var d = I18N[state.lang] || I18N.ar;
    return (d && d[k]) || I18N.ar[k] || k;
  }
  function svcName(s) { return state.lang === 'ar' ? s.ar : s.en; }
  function money(n) { return Number(n || 0).toLocaleString(state.lang === 'ar' ? 'en-US' : 'en-US') + ' ' + t('unit.currency'); }
  function dayLabel(d) {
    return new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB',
      { weekday: 'short', day: 'numeric', month: 'short' }).format(d);
  }
  function weekdayShort(d) {
    return new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'short' }).format(d);
  }
  function monthShort(d) {
    return new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'short' }).format(d);
  }

  /* ---------- data ---------- */
  var DEFAULT = {
    lang: 'ar',
    services: [
      { id: 's1', ar: 'قص شعر', en: 'Haircut', minutes: 30, price: 150 },
      { id: 's2', ar: 'قص وتصفيف', en: 'Cut and style', minutes: 45, price: 220 },
      { id: 's3', ar: 'صبغة شعر', en: 'Hair colour', minutes: 90, price: 650 },
      { id: 's4', ar: 'تنظيف بشرة', en: 'Facial', minutes: 60, price: 400 },
      { id: 's5', ar: 'مكياج مناسبات', en: 'Event makeup', minutes: 75, price: 800 }
    ],
    hours: { open: '10:00', close: '19:00', closed: [5] },
    bookings: []
  };

  function seedBookings() {
    var now = new Date();
    var d0 = iso(now), d1 = iso(addDays(now, 1)), d2 = iso(addDays(now, 2));
    return [
      { id: 'b1', code: 'MW-7K2A', serviceId: 's2', date: d0, time: '11:00', name: 'سارة أحمد', phone: '01001234567', note: '', status: 'confirmed', created: Date.now() },
      { id: 'b2', code: 'MW-9P4M', serviceId: 's1', date: d0, time: '13:30', name: 'محمود علي', phone: '01122334455', note: '', status: 'done', created: Date.now() },
      { id: 'b3', code: 'MW-3X8R', serviceId: 's3', date: d0, time: '16:00', name: 'نورهان سمير', phone: '01233445566', note: 'تحب لون فاتح', status: 'confirmed', created: Date.now() },
      { id: 'b4', code: 'MW-5C1Q', serviceId: 's4', date: d1, time: '12:00', name: 'هبة مصطفى', phone: '01555667788', note: '', status: 'confirmed', created: Date.now() },
      { id: 'b5', code: 'MW-2B6N', serviceId: 's5', date: d2, time: '17:30', name: 'ريم خالد', phone: '01099887766', note: '', status: 'confirmed', created: Date.now() }
    ];
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var d = JSON.parse(raw);
        if (d && d.services && d.hours && d.bookings) return d;
      }
    } catch (e) { /* ignore */ }
    var fresh = JSON.parse(JSON.stringify(DEFAULT));
    fresh.bookings = seedBookings();
    try { localStorage.setItem(KEY, JSON.stringify(fresh)); } catch (e) {}
    return fresh;
  }

  var state = load();
  var ui = { mode: 'book', step: 1, draft: {}, done: null, ownerDate: todayISO(), errors: {} };

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  /* ---------- scheduling ---------- */
  function toMin(hhmm) { var p = String(hhmm).split(':'); return (+p[0]) * 60 + (+p[1]); }
  function toHHMM(m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  function slotsFor() {
    var out = [], h = state.hours;
    for (var m = toMin(h.open); m + SLOT <= toMin(h.close); m += SLOT) out.push(toHHMM(m));
    return out;
  }
  function takenMap(dateISO) {
    var map = {};
    state.bookings.forEach(function (b) {
      if (b.date === dateISO && b.status !== 'cancelled') map[b.time] = b;
    });
    return map;
  }
  function isClosed(dateISO) { return state.hours.closed.indexOf(parseISO(dateISO).getDay()) !== -1; }
  function isPast(dateISO, time) {
    var d = parseISO(dateISO), p = String(time).split(':');
    var dt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), +p[0], +p[1]);
    return dt.getTime() <= Date.now();
  }
  function serviceById(id) {
    for (var i = 0; i < state.services.length; i++) if (state.services[i].id === id) return state.services[i];
    return null;
  }
  function newCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '';
    for (var i = 0; i < 4; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return 'MW-' + out;
  }
  function uid() { return 'b' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }

  /* ---------- booking flow ---------- */
  function firstOpenDate() {
    for (var i = 0; i < AHEAD; i++) {
      var d = iso(addDays(new Date(), i));
      if (!isClosed(d)) return d;
    }
    return todayISO();
  }

  function renderBook() {
    if (ui.done) return renderDone();
    var draft = ui.draft;
    var svc = draft.serviceId ? serviceById(draft.serviceId) : null;
    var html = '';
    html += '<div class="hero"><h1>' + esc(t('book.title')) + '</h1><p>' + esc(t('book.sub')) + '</p></div>';
    html += '<div class="steps">' + stepPill(1, t('step.service')) + '<span class="step-sep"></span>' +
      stepPill(2, t('step.time')) + '<span class="step-sep"></span>' + stepPill(3, t('step.details')) + '</div>';

    if (ui.step === 1) {
      html += '<div class="card card-pad"><div class="section-label">' + esc(t('label.service')) + '</div><div class="grid grid-services">';
      state.services.forEach(function (s) {
        html += '<button type="button" class="service" data-action="pick-service" data-id="' + esc(s.id) + '" aria-pressed="' + (draft.serviceId === s.id) + '">' +
          '<span class="service-name">' + esc(svcName(s)) + '</span>' +
          '<span class="service-meta"><span>' + s.minutes + ' ' + esc(t('unit.min')) + '</span>' +
          '<span class="service-price">' + esc(money(s.price)) + '</span></span>' +
          '</button>';
      });
      html += '</div><div class="actions actions-end"><button class="btn btn-primary" type="button" data-action="to-step" data-step="2"' +
        (draft.serviceId ? '' : ' disabled') + '>' + esc(t('btn.continue')) + '</button></div></div>';
      return html;
    }

    if (ui.step === 2) {
      var date = draft.date || firstOpenDate();
      html += '<div class="two-col"><div class="card card-pad">';
      html += '<div class="section-label">' + esc(t('label.day')) + '</div>';
      html += '<div class="daystrip">';
      for (var i = 0; i < AHEAD; i++) {
        var d = addDays(new Date(), i), ds = iso(d), closed = isClosed(ds);
        html += '<button type="button" class="day" data-action="pick-date" data-date="' + ds + '" aria-pressed="' + (date === ds) + '"' +
          (closed ? ' disabled' : '') + '>' +
          '<span class="dw">' + esc(weekdayShort(d)) + '</span>' +
          '<span class="dn">' + d.getDate() + '</span>' +
          '<span class="dm">' + (closed ? esc(t('day.closed')) : esc(monthShort(d))) + '</span>' +
          '</button>';
      }
      html += '</div>';
      html += '<div class="section-label" style="margin-top:14px">' + esc(t('label.time')) + '</div>';
      if (isClosed(date)) {
        html += '<div class="empty">' + esc(t('empty.day')) + '</div>';
      } else {
        var taken = takenMap(date), any = false;
        html += '<div class="slots">';
        slotsFor().forEach(function (tm) {
          var busy = !!taken[tm] || isPast(date, tm);
          if (!busy) any = true;
          html += '<button type="button" class="slot" data-action="pick-slot" data-time="' + tm + '" aria-pressed="' + (draft.time === tm) + '"' +
            (busy ? ' disabled' : '') + '>' + tm + '</button>';
        });
        html += '</div>';
        if (!any) html += '<div class="slot-note">' + esc(t('empty.slots')) + '</div>';
      }
      html += '<div class="actions"><button class="btn btn-ghost" type="button" data-action="to-step" data-step="1">' + esc(t('btn.back')) + '</button>' +
        '<button class="btn btn-primary" type="button" data-action="to-step" data-step="3"' + (draft.time ? '' : ' disabled') + '>' + esc(t('btn.continue')) + '</button></div>';
      html += '</div>';
      html += summaryCard(svc, draft, false);
      html += '</div>';
      return html;
    }

    /* step 3 — details */
    html += '<div class="two-col"><div class="card card-pad">';
    html += '<div class="section-label">' + esc(t('step.details')) + '</div>';
    html += '<form id="detailsForm" novalidate>';
    html += '<div class="field"><label for="fName">' + esc(t('label.name')) + '</label>' +
      '<input class="input' + (ui.errors.name ? ' is-bad' : '') + '" id="fName" name="name" autocomplete="name" placeholder="' + esc(t('ph.name')) + '" value="' + esc(draft.name || '') + '">' +
      (ui.errors.name ? '<div class="err">' + esc(t('err.name')) + '</div>' : '') + '</div>';
    html += '<div class="field"><label for="fPhone">' + esc(t('label.phone')) + '</label>' +
      '<input class="input' + (ui.errors.phone ? ' is-bad' : '') + '" id="fPhone" name="phone" inputmode="tel" autocomplete="tel" placeholder="' + esc(t('ph.phone')) + '" value="' + esc(draft.phone || '') + '">' +
      (ui.errors.phone ? '<div class="err">' + esc(t('err.phone')) + '</div>' : '') + '</div>';
    html += '<div class="field"><label for="fNote">' + esc(t('label.note')) + '</label>' +
      '<textarea class="input" id="fNote" name="note" placeholder="' + esc(t('ph.note')) + '">' + esc(draft.note || '') + '</textarea></div>';
    if (ui.errors.taken) html += '<div class="err">' + esc(t('err.taken')) + '</div>';
    html += '<div class="actions"><button class="btn btn-ghost" type="button" data-action="to-step" data-step="2">' + esc(t('btn.back')) + '</button>' +
      '<button class="btn btn-primary" type="submit">' + esc(t('btn.confirm')) + '</button></div>';
    html += '</form></div>';
    html += summaryCard(svc, draft, true);
    html += '</div>';
    return html;
  }

  function stepPill(n, label) {
    var cls = 'step-pill' + (ui.step === n ? ' is-active' : (ui.step > n ? ' is-done' : ''));
    return '<span class="' + cls + '"><span class="num">' + n + '</span>' + esc(label) + '</span>';
  }

  function summaryCard(svc, draft, showPrice) {
    var h = '<aside class="card card-pad summary"><div class="section-label">' + esc(t('summary.title')) + '</div>';
    if (svc) {
      h += row(t('summary.service'), esc(svcName(svc)));
      h += row(t('summary.duration'), svc.minutes + ' ' + esc(t('unit.min')));
    } else {
      h += row(t('summary.service'), '—');
    }
    h += row(t('summary.date'), draft.date ? esc(dayLabel(parseISO(draft.date))) : '—');
    h += row(t('summary.time'), draft.time ? esc(draft.time) : '—');
    if (svc && showPrice) {
      h += '<div class="summary-total"><span class="k">' + esc(t('summary.price')) + '</span><span class="v">' + esc(money(svc.price)) + '</span></div>';
    }
    h += '</aside>';
    return h;
  }
  function row(k, v) { return '<div class="summary-row"><span class="k">' + k + '</span><span class="v">' + v + '</span></div>'; }

  function renderDone() {
    var b = ui.done, svc = serviceById(b.serviceId);
    var h = '<div class="card done-card">';
    h += '<div class="done-icon"><svg viewBox="0 0 24 24"><path d="m4 12.5 5 5L20 6.5"/></svg></div>';
    h += '<h2>' + esc(t('confirm.title')) + '</h2><p>' + esc(t('confirm.sub')) + '</p>';
    h += '<div class="code-box"><div class="k">' + esc(t('confirm.code')) + '</div><div class="v">' + esc(b.code) + '</div></div>';
    h += '<div class="done-details">';
    h += row(t('summary.service'), esc(svc ? svcName(svc) : ''));
    h += row(t('summary.date'), esc(dayLabel(parseISO(b.date))));
    h += row(t('summary.time'), esc(b.time));
    h += row(t('label.name'), esc(b.name));
    h += row(t('label.phone'), esc(b.phone));
    h += '</div>';
    h += '<div class="actions" style="justify-content:center"><button class="btn btn-primary" type="button" data-action="new-booking">' + esc(t('btn.new')) + '</button>' +
      '<button class="btn" type="button" data-action="goto-owner" data-date="' + esc(b.date) + '">' + esc(t('btn.openOwner')) + '</button></div>';
    h += '</div>';
    return h;
  }

  /* ---------- owner ---------- */
  function bookingsFor(dateISO) {
    return state.bookings.filter(function (b) { return b.date === dateISO; })
      .sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; });
  }

  function renderOwner() {
    var date = ui.ownerDate, list = bookingsFor(date);
    var active = list.filter(function (b) { return b.status !== 'cancelled'; });
    var revenue = active.reduce(function (sum, b) { var s = serviceById(b.serviceId); return sum + (s ? s.price : 0); }, 0);
    var confirmed = list.filter(function (b) { return b.status === 'confirmed'; }).length;

    var h = '<div class="hero"><h1>' + esc(t('owner.title')) + '</h1><p>' + esc(t('brand.tag')) + '</p></div>';
    h += '<div class="owner-head"><div class="datenav">' +
      '<button class="icon-btn" type="button" data-action="owner-day" data-delta="-1" aria-label="' + esc(t('owner.prev')) + '"><svg viewBox="0 0 24 24">' + (state.lang === 'ar' ? '<path d="M15 5l-7 7 7 7"/>' : '<path d="M9 5l7 7-7 7"/>') + '</svg></button>' +
      '<span class="label">' + esc(dayLabel(parseISO(date))) + '</span>' +
      '<button class="icon-btn" type="button" data-action="owner-day" data-delta="1" aria-label="' + esc(t('owner.next')) + '"><svg viewBox="0 0 24 24">' + (state.lang === 'ar' ? '<path d="M9 5l7 7-7 7"/>' : '<path d="M15 5l-7 7 7 7"/>') + '</svg></button>' +
      '<button class="btn btn-sm" type="button" data-action="owner-today">' + esc(t('owner.today')) + '</button>' +
      '</div></div>';

    h += '<div class="stats">';
    h += '<div class="card stat"><div class="k">' + esc(t('stat.bookings')) + '</div><div class="v">' + active.length + '</div></div>';
    h += '<div class="card stat"><div class="k">' + esc(t('stat.confirmed')) + '</div><div class="v">' + confirmed + '</div></div>';
    h += '<div class="card stat"><div class="k">' + esc(t('stat.revenue')) + '</div><div class="v">' + esc(money(revenue)) + '</div></div>';
    h += '</div>';

    h += '<div class="card"><div class="booklist">';
    if (!list.length) {
      h += '<div class="empty">' + esc(t('owner.empty')) + '</div>';
    } else {
      list.forEach(function (b) {
        var s = serviceById(b.serviceId);
        var badge = b.status === 'done' ? 'ok' : b.status === 'cancelled' ? 'bad' : '';
        h += '<div class="brow' + (b.status === 'cancelled' ? ' is-cancelled' : '') + '">' +
          '<div class="time">' + esc(b.time) + '<small>' + (s ? s.minutes + ' ' + esc(t('unit.min')) : '') + '</small></div>' +
          '<div class="who"><div class="name">' + esc(b.name) + '</div><div class="meta">' +
            '<span>' + esc(s ? svcName(s) : '') + '</span>' +
            '<a href="tel:' + esc(b.phone) + '">' + esc(b.phone) + '</a>' +
            '<span>' + esc(b.code) + '</span>' +
            (b.note ? '<span>' + esc(b.note) + '</span>' : '') +
          '</div></div>' +
          '<div class="right"><span class="badge ' + badge + '">' + esc(t('status.' + b.status)) + '</span>' +
            '<span class="price-tag">' + esc(money(s ? s.price : 0)) + '</span>' +
            (b.status === 'confirmed'
              ? '<button class="btn btn-sm btn-ok" type="button" data-action="set-status" data-id="' + esc(b.id) + '" data-status="done">' + esc(t('action.done')) + '</button>' +
                '<button class="btn btn-sm btn-danger" type="button" data-action="set-status" data-id="' + esc(b.id) + '" data-status="cancelled">' + esc(t('action.cancel')) + '</button>'
              : b.status === 'cancelled'
                ? '<button class="btn btn-sm" type="button" data-action="set-status" data-id="' + esc(b.id) + '" data-status="confirmed">' + esc(t('action.restore')) + '</button>'
                : '') +
          '</div></div>';
      });
    }
    h += '</div></div>';

    h += '<div class="card card-pad" style="margin-top:18px"><div class="section-label">' + esc(t('owner.services')) + '</div><div class="svc-table">';
    state.services.forEach(function (s) {
      h += '<div class="svc-row"><span>' + esc(svcName(s)) + '</span><span class="m">' + s.minutes + ' ' + esc(t('unit.min')) + ' · ' + esc(money(s.price)) + '</span></div>';
    });
    h += '</div></div>';
    return h;
  }

  /* ---------- render ---------- */
  function render() {
    document.documentElement.lang = state.lang;
    document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
    var view = document.getElementById('view');
    if (ui.mode === 'owner') view.innerHTML = renderOwner();
    else view.innerHTML = renderBook();

    document.getElementById('brandName').textContent = t('brand.name');
    document.getElementById('brandTag').textContent = t('brand.tag');
    document.getElementById('langLabel').textContent = t('lang.toggle');
    document.getElementById('footNote').textContent = t('foot.note');
    document.getElementById('segBook').textContent = t('mode.book');
    document.getElementById('segOwner').textContent = t('mode.owner');
    document.getElementById('segBook').setAttribute('aria-selected', String(ui.mode === 'book'));
    document.getElementById('segOwner').setAttribute('aria-selected', String(ui.mode === 'owner'));
    document.title = t('brand.name') + ' — ' + t('brand.tag');
  }

  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2400);
  }

  /* ---------- actions ---------- */
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-action]');
    if (!el) return;
    var action = el.getAttribute('data-action');

    if (action === 'mode') {
      ev.preventDefault();
      ui.mode = el.getAttribute('data-mode') === 'owner' ? 'owner' : 'book';
      if (ui.mode === 'owner') ui.ownerDate = ui.ownerDate || todayISO();
      render();
      return;
    }

    if (action === 'lang') {
      state.lang = state.lang === 'ar' ? 'en' : 'ar';
      save();
      render();
      return;
    }

    if (action === 'pick-service') {
      ui.draft.serviceId = el.getAttribute('data-id');
      render();
      return;
    }

    if (action === 'pick-date') {
      ui.draft.date = el.getAttribute('data-date');
      ui.draft.time = null;
      render();
      return;
    }

    if (action === 'pick-slot') {
      ui.draft.time = el.getAttribute('data-time');
      render();
      return;
    }

    if (action === 'to-step') {
      var next = parseInt(el.getAttribute('data-step'), 10);
      if (next === 2 && !ui.draft.date) ui.draft.date = firstOpenDate();
      ui.step = next;
      ui.errors = {};
      render();
      return;
    }

    if (action === 'new-booking') {
      ui.done = null; ui.step = 1; ui.draft = {}; ui.errors = {};
      render();
      return;
    }

    if (action === 'goto-owner') {
      ui.mode = 'owner';
      ui.ownerDate = el.getAttribute('data-date') || todayISO();
      ui.done = null; ui.step = 1; ui.draft = {};
      render();
      return;
    }

    if (action === 'owner-day') {
      var delta = parseInt(el.getAttribute('data-delta'), 10) || 0;
      ui.ownerDate = iso(addDays(parseISO(ui.ownerDate), delta));
      render();
      return;
    }

    if (action === 'owner-today') {
      ui.ownerDate = todayISO();
      render();
      return;
    }

    if (action === 'set-status') {
      var id = el.getAttribute('data-id'), status = el.getAttribute('data-status');
      state.bookings.forEach(function (b) { if (b.id === id) b.status = status; });
      save();
      render();
      toast(t('toast.saved'));
      return;
    }
  });

  document.addEventListener('submit', function (ev) {
    var form = ev.target;
    if (!form || form.id !== 'detailsForm') return;
    ev.preventDefault();
    var name = form.querySelector('[name="name"]').value.trim();
    var phoneRaw = form.querySelector('[name="phone"]').value.trim();
    var note = form.querySelector('[name="note"]').value.trim();
    var digits = phoneRaw.replace(/[^\d]/g, '');
    ui.errors = {};
    if (name.length < 2) ui.errors.name = true;
    if (digits.length < 8 || digits.length > 15) ui.errors.phone = true;
    if (!ui.errors.name && !ui.errors.phone) {
      var date = ui.draft.date, time = ui.draft.time;
      var clash = state.bookings.some(function (b) {
        return b.date === date && b.time === time && b.status !== 'cancelled';
      });
      if (clash) ui.errors.taken = true;
    }
    ui.draft.name = name;
    ui.draft.phone = phoneRaw;
    ui.draft.note = note;
    if (ui.errors.name || ui.errors.phone || ui.errors.taken) { render(); return; }

    var booking = {
      id: uid(), code: newCode(), serviceId: ui.draft.serviceId,
      date: ui.draft.date, time: ui.draft.time,
      name: name, phone: phoneRaw, note: note,
      status: 'confirmed', created: Date.now()
    };
    state.bookings.push(booking);
    save();
    ui.done = booking;
    ui.step = 1;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  render();
})();
