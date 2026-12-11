// Organiser screens: the activities list and the new-activity form (also used for editing).
(function () {
  'use strict';
  var P = window.P, h = P.h, L = P.L;

  var STATUSES = ['Draft', 'Approved', 'Completed', 'Cancelled'];
  var KINDS = ['Event', 'Project', 'Programme', 'Publication', 'Merchandise'];
  var filt = { ay: null, status: 'All', kind: '', body: '', q: '' };

  async function years() {
    if (!P._ays) P._ays = P.must(await P.rec.from('academic_years').select('*').order('ay', { ascending: false }));
    return P._ays;
  }
  P.years = years;
  P.defaultAy = function (ays) { var o = ays.filter(function (y) { return y.is_open; })[0]; return (o || ays[0] || {}).ay; };

  // ---------- list ----------
  async function list() {
    P.loading();
    var ays = await years();
    if (!filt.ay) filt.ay = P.prefs.get('ay') || P.defaultAy(ays);
    var rows = await P.fetchAll(function () { return P.act.from('activity_list').select('*').eq('ay', filt.ay).order('start_date', { ascending: true, nullsFirst: false }).order('title'); });
    var money = {};   // activity id -> planned and spent totals from the budget
    try { (await P.fetchAll(function () { return P.act.from('budget_overview').select('activity_id,planned_spend,spent_spend').eq('ay', filt.ay); })).forEach(function (m) { money[m.activity_id] = m; }); } catch (e) { /* the budget is not set up yet */ }
    var bodies = Array.from(new Set(rows.map(function (r) { return r.body; }))).sort();
    var holder = h('div', { class: 'list' });
    var stats = h('div', { class: 'cols' });

    function draw() {
      var q = filt.q.trim().toLowerCase();
      var vis = rows.filter(function (r) {
        return (filt.status === 'All' || r.status === filt.status) && (!filt.kind || r.kind === filt.kind) &&
          (!filt.body || r.body === filt.body) &&
          (!q || (r.title + ' ' + r.body).toLowerCase().indexOf(q) >= 0);
      });
      var inScope = rows.filter(function (r) { return r.status !== 'Cancelled' && r.status !== 'Rejected'; });
      function tot(k) { return inScope.reduce(function (a, r) { return a + Number((money[r.id] || {})[k] || 0); }, 0); }
      stats.replaceChildren(
        stat(rows.length, 'activities'),
        stat(rows.filter(function (r) { return r.status === 'Draft'; }).length, 'drafts'),
        stat(L.money(tot('planned_spend')), 'planned spend'),
        stat(L.money(tot('spent_spend')), 'spent'));
      holder.replaceChildren(vis.length ? vis.map(card) : h('p', { class: 'muted' }, rows.length ? 'Nothing matches those filters.' : 'No activities in ' + filt.ay + ' yet. Start with “New activity”.'));
    }
    function stat(v, label) { return h('div', { class: 'stat' }, h('b', null, v), h('span', null, label)); }
    function card(r) {
      var m = money[r.id] || {};
      return h('a', { class: 'item', href: '#/a/' + r.id },
        h('div', { class: 't' }, r.title),
        h('div', { class: 's' }, r.body + (r.parent_committee ? ' · ' + r.parent_committee : '') + ' · ' + (r.start_date ? L.fmtDate(r.start_date) : 'No date yet')),
        h('div', { class: 'meta' }, P.statusPill(r.status), P.pill(r.kind),
          Number(m.planned_spend) ? h('span', { class: 'sub' }, L.money(m.planned_spend) + ' planned' + (Number(m.spent_spend) ? ', ' + L.money(m.spent_spend) + ' spent' : '')) : null));
    }
    function chip(label, on, fn) { return h('button', { class: 'chip' + (on ? ' on' : ''), onclick: fn }, label); }
    var chips = h('div', { class: 'chips' });
    function drawChips() {
      var present = Array.from(new Set(rows.map(function (r) { return r.status; })));
      var all = STATUSES.concat(present.filter(function (s) { return STATUSES.indexOf(s) < 0; }));   // older statuses still show if any activity has one
      chips.replaceChildren(['All'].concat(all).map(function (s) {
        return chip(s, filt.status === s, function () { filt.status = s; drawChips(); draw(); });
      }));
    }
    var aySel = P.select(ays.map(function (y) { return [y.ay, y.ay + (y.is_open ? '' : ' (closed)')]; }), filt.ay,
      { onchange: function () { filt.ay = aySel.value; P.prefs.set('ay', filt.ay); list(); } });
    var kindSel = P.select([['', 'All kinds']].concat(KINDS), filt.kind, { onchange: function () { filt.kind = kindSel.value; draw(); } });
    var bodySel = P.select([['', 'All bodies']].concat(bodies), filt.body, { class: 'grow', onchange: function () { filt.body = bodySel.value; draw(); } });
    var search = h('input', { class: 'grow', placeholder: 'Search title or body', value: filt.q, oninput: function () { filt.q = search.value; draw(); } });
    drawChips(); draw();
    P.show(h('div', { class: 'stack' },
      h('div', { class: 'row' }, h('h2', { style: 'margin:0;flex:1' }, 'Activities'), P.link('#/new', 'New activity', 'btn-link solid')),
      stats, h('div', { class: 'row' }, aySel, kindSel, bodySel), h('div', { class: 'row' }, search), chips, holder));
  }

  // ---------- the activity form (new and edit) ----------
  // Builds the form. a: current values (or {} for new). opts: { bodies, ays, save(values) }
  P.activityForm = function (a, opts) {
    a = a || {};
    var el = {};
    function inp(id, props) { el[id] = h('input', Object.assign({ id: 'a-' + id, class: 'grow' }, props)); return el[id]; }
    var kind = P.select(KINDS, a.kind || 'Event', { id: 'a-kind' });
    var body = opts.bodies ? P.select(opts.bodies.map(function (b) { return [b.id, b.name + ' (' + b.level + ')']; }), a.body_id || (opts.bodies[0] || {}).id, { id: 'a-body', class: 'grow' }) : null;
    var ay = opts.ays ? P.select(opts.ays.map(function (y) { return [y.ay, y.ay + (y.is_open ? '' : ' (closed)')]; }), a.ay || P.defaultAy(opts.ays), { id: 'a-ay' }) : null;
    var title = inp('title', { value: a.title || '', placeholder: 'Activity name' });
    var desc = h('textarea', { id: 'a-description', placeholder: 'What is it, who is it for?' }, a.description || '');
    var start = inp('start_date', { type: 'date', value: a.start_date || '' });
    var end = inp('end_date', { type: 'date', value: a.end_date || '' });
    var venue = inp('venue', { value: a.venue || '', placeholder: 'Venue' });
    var btn = h('button', { class: 'btn', id: 'a-save', onclick: async function () {
      if (!title.value.trim()) { P.toast('Give the activity a name', true); return; }
      if (start.value && end.value && end.value < start.value) { P.toast('The end date is before the start date', true); return; }
      var v = {
        kind: kind.value, title: title.value.trim(), description: P.blank(desc.value), start_date: P.blank(start.value), end_date: P.blank(end.value),
        venue: P.blank(venue.value)
      };
      if (body) v.body_id = body.value;
      if (ay) v.ay = ay.value;
      btn.disabled = true;
      await opts.save(v);
      btn.disabled = false;
    } }, opts.saveLabel || 'Save');
    return h('div', { class: 'stack' },
      body ? P.field('Body', body) : null,
      ay ? P.field('Academic year (MedSoc term)', ay, opts.ayHint) : null,
      h('div', { class: 'row' }, P.field('Kind', kind)),
      P.field('Name', title), P.field('Description', desc),
      h('div', { class: 'row' }, P.field('Starts', start), P.field('Ends', end)),
      P.field('Venue', venue),
      h('div', { class: 'sticky' }, btn));
  };

  // Event team access: members of a body can file for it. Falls back to leaders only if the database update is not installed yet.
  async function myBodies() {
    var r = await P.act.rpc('my_event_bodies');
    if (!r.error) return r.data;
    return P.must(await P.rec.rpc('my_bodies'));
  }

  async function newActivity() {
    P.loading();
    var data = {
      bodies: await myBodies(), ays: (await years()).filter(function (y) { return y.is_open || P.me.is_admin; })
    };
    if (!data.bodies.length) { P.show(h('p', { class: 'muted' }, 'You are not set up to manage any body yet.')); return; }
    if (!data.ays.length) { P.show(h('p', { class: 'muted' }, 'No academic year is open for new activities.')); return; }
    P.show(h('div', null, h('h2', null, 'New activity'), P.activityForm({}, {
      bodies: data.bodies, ays: data.ays, saveLabel: 'Create activity',
      save: async function (v) {
        var row = await P.run(async function () { return P.must(await P.act.from('activities').insert(v).select('id')); });
        if (row && row[0]) {
          P.toast('Created. Setting up the Drive folder…');
          await P.driveSync(row[0].id, { quiet: true });
          location.hash = '#/a/' + row[0].id + '/overview';
        }
      }
    })));
  }

  P.route('/', { public: true, nav: 'activities', fn: function () {
    if (P.me && (P.me.can_manage || P.me.is_admin || P.exco || P.filer)) return list();
    location.replace('#/events');
  } });
  P.route('/activities', { public: false, nav: 'activities', fn: list });
  P.route('/new', { public: false, nav: 'activities', fn: newActivity });
})();
