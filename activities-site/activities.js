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
  // This is the MedSoc event form. Same questions, same order, on the website.
  var FUNDING = [['SAO Grant', 'SAO Grant'], ['Subscription Fees', 'Subscription Fee'], ['MedSoc Fund', 'LKC MedSoc Funds'], ['SAG', 'Student Activities Grant']];
  var TRI = [['A', 'Category A: Aim for TriMedSoc involvement in this AY'], ['B', 'Category B: Potential TriMedSoc involvement in the future (Not necessary yet)'],
             ['C', 'Category C: Should not be TriMedSoc']];

  function radios(name, options, value) {
    var boxes = options.map(function (o) {
      var i = h('input', { type: 'radio', name: name, value: o[0], checked: o[0] === value });
      return { value: o[0], el: i, row: h('label', { class: 'chk' }, i, h('span', null, o[1])) };
    });
    return { rows: h('div', null, boxes.map(function (b) { return b.row; })), boxes: boxes,
             get value() { var on = boxes.filter(function (b) { return b.el.checked; })[0]; return on ? on.value : ''; } };
  }

  // Builds the form. a: current values (or {} for new).
  // opts: { bodies, ays, ayHint, funding: {category: planned}, activityId, saveLabel, save(values, extra) }
  // values go into the activities row; extra = { status, takes_rsvp, rsvp_open, guest_rsvp_open, funding: {category: amount} }.
  P.activityForm = function (a, opts) {
    a = a || {};
    var el = {}, isNew = !opts.activityId;
    function inp(id, props) { el[id] = h('input', Object.assign({ id: 'a-' + id, class: 'grow' }, props)); return el[id]; }
    var kind = P.select(KINDS, a.kind || 'Event', { id: 'a-kind' });
    var body = opts.bodies ? P.select(opts.bodies.map(function (b) { return [b.id, b.name + ' (' + b.level + ')']; }), a.body_id || (opts.bodies[0] || {}).id, { id: 'a-body', class: 'grow' }) : null;
    var ay = opts.ays ? P.select(opts.ays.map(function (y) { return [y.ay, y.ay + (y.is_open ? '' : ' (closed)')]; }), a.ay || P.defaultAy(opts.ays), { id: 'a-ay' }) : null;
    var title = inp('title', { value: a.title || '', placeholder: 'Event name' });
    var desc = h('textarea', { id: 'a-description', placeholder: 'What is it, who is it for?' }, a.description || '');

    var start = inp('start_date', { type: 'date', value: a.start_date || '' });
    var startT = inp('start_time', { type: 'time', value: a.start_time ? a.start_time.slice(0, 5) : '' });
    var end = inp('end_date', { type: 'date', value: a.end_date || '' });
    var endT = inp('end_time', { type: 'time', value: a.end_time ? a.end_time.slice(0, 5) : '' });
    var rough = inp('when_text', { value: a.when_text || '', placeholder: 'e.g. Jan to Mar 2027' });
    var more = isNew ? null : P.link('#/a/' + opts.activityId + '/page', 'Add another date (sessions)');

    var venue = inp('venue', { value: a.venue || '', placeholder: 'Venue' });
    var canPick = isNew || a.status === 'Draft' || a.status === 'Approved';
    var confirmed = P.select([['Draft', 'Planned: date not confirmed yet (rooms not booked, proposal not approved)'], ['Approved', 'Confirmed']],
      a.status === 'Approved' ? 'Approved' : 'Draft', { id: 'a-status' });
    var pax = inp('expected_pax', { type: 'number', min: 0, step: 1, value: a.expected_pax === null || a.expected_pax === undefined ? '' : a.expected_pax, placeholder: 'Estimated number' });
    var guests = inp('guests_text', { value: a.guests_text || '', placeholder: 'Guests or guest of honour, if any' });

    var route = radios('a-route', L.ROUTES.map(function (r) { return [r.value, r.label + ' (' + r.notice + ')']; }), a.sao_type || '');
    var tri = radios('a-tri', TRI, a.trimedsoc || '');
    var dueBox = h('div', { class: 'sub', id: 'a-deadline' });
    function drawDue() {
      var d = L.proposalDeadline(start.value, route.value);
      dueBox.textContent = d ? 'Submit the proposal by ' + L.fmtDate(d.sls, true) + '. The committee head should have it by ' + L.fmtDate(d.head, true) + '.'
        : (route.value ? 'Add a start date to see when the proposal is due.' : 'Pick a route to see when the proposal is due.');
    }
    start.addEventListener('input', drawDue);
    route.boxes.forEach(function (b) { b.el.addEventListener('change', drawDue); });

    var money = {};
    FUNDING.forEach(function (f) {
      var v = (opts.funding || {})[f[0]];
      money[f[0]] = h('input', { type: 'number', min: 0, step: '0.01', placeholder: '0', value: v ? v : '', 'data-cat': f[0], 'aria-label': f[1] });
    });

    var takes = h('input', { type: 'radio', name: 'a-join', value: 'rsvp', checked: !!(a.takes_rsvp || a.rsvp_open) });
    var noRsvp = h('input', { type: 'radio', name: 'a-join', value: 'none', checked: !(a.takes_rsvp || a.rsvp_open) });
    var rsvpOpen = h('input', { type: 'checkbox', id: 'a-rsvp-open', checked: !!a.rsvp_open });
    var guestBox = h('input', { type: 'checkbox', id: 'a-guest-open', checked: !!a.guest_rsvp_open });
    var rsvpBox = h('div', { class: 'stack', id: 'a-rsvp-box' },
      h('label', { class: 'chk' }, rsvpOpen, h('span', null, 'RSVP is open now (needs Confirmed and a start date). Leave it off for a fixed group: the page then says RSVP closed.')),
      h('label', { class: 'chk' }, guestBox, h('span', null, 'Allow guests from outside NTU. Without this, only signed-in NTU students can RSVP.')),
      h('div', { class: 'sub' }, 'Places and the RSVP deadline are on the Event page tab.'));
    function drawJoin() { rsvpBox.hidden = !takes.checked; }
    takes.addEventListener('change', drawJoin); noRsvp.addEventListener('change', drawJoin); drawJoin();
    guestBox.addEventListener('change', function () { if (guestBox.checked) rsvpOpen.checked = true; });
    var remarks = h('textarea', { id: 'a-remarks', placeholder: 'Anything else the committee should know (leave empty if nothing)' }, a.remarks || '');

    var btn = h('button', { class: 'btn', id: 'a-save', onclick: function () { submit(null); } }, opts.saveLabel || 'Save');
    var btnMore = isNew ? h('button', { class: 'ghost', id: 'a-save-more', onclick: function () { submit('page'); } }, 'Save and add another date') : null;
    async function submit(next) {
      if (!title.value.trim()) { P.toast('Give the event a name', true); return; }
      if (start.value && end.value && end.value < start.value) { P.toast('The end date is before the start date', true); return; }
      var funding = {};
      for (var k in money) {
        var raw = money[k].value, n = raw === '' ? 0 : Number(raw);
        if (!(n >= 0)) { P.toast('Funding amounts must be zero or more', true); return; }
        funding[k] = n;
      }
      var status = canPick ? confirmed.value : undefined;
      var wantsOpen = takes.checked && rsvpOpen.checked;
      if (wantsOpen && (status || a.status) !== 'Approved') { P.toast('RSVP can open once the date is Confirmed', true); return; }
      if (wantsOpen && !start.value) { P.toast('Add a start date before opening RSVP', true); return; }
      var v = {
        kind: kind.value, title: title.value.trim(), description: P.blank(desc.value), start_date: P.blank(start.value), end_date: P.blank(end.value),
        start_time: P.blank(startT.value), end_time: P.blank(endT.value), when_text: P.blank(rough.value), venue: P.blank(venue.value),
        expected_pax: P.num(pax.value), guests_text: P.blank(guests.value), sao_type: P.blank(route.value), trimedsoc: P.blank(tri.value), remarks: P.blank(remarks.value)
      };
      if (body) v.body_id = body.value;
      if (ay) v.ay = ay.value;
      var extra = { status: status, takes_rsvp: takes.checked, rsvp_open: wantsOpen, guest_rsvp_open: takes.checked && guestBox.checked, funding: funding, next: next };
      btn.disabled = true; if (btnMore) btnMore.disabled = true;
      try { await opts.save(v, extra); } finally { btn.disabled = false; if (btnMore) btnMore.disabled = false; }
    }
    drawDue();
    return h('div', { class: 'stack' },
      body ? P.field('Group or committee', body) : null,
      ay ? P.field('Academic year (MedSoc term)', ay, opts.ayHint) : null,
      h('div', { class: 'row' }, P.field('Kind', kind)),
      P.field('Event name', title), P.field('Event description', desc),
      h('h3', { style: 'margin:8px 0 0' }, 'When'),
      h('div', { class: 'row' }, P.field('Start date', start), P.field('Start time', startT), P.field('End date', end), P.field('End time', endT)),
      P.field('Rough dates, if the exact dates are not known yet', rough, 'Shown until you add dates, e.g. "Jan to Mar 2027".'),
      more ? h('div', null, more) : h('div', { class: 'sub' }, 'More than one date? Use Save and add another date.'),
      h('h3', { style: 'margin:8px 0 0' }, 'Details'),
      P.field('Venue', venue),
      canPick ? P.field('Date confirmed?', confirmed, 'Confirmed events appear on the public calendar. Planned ones stay inside Activities.') : null,
      h('div', { class: 'row' }, P.field('Estimated number of participants', pax), P.field('Intended guests / guest of honour (if any)', guests)),
      h('h3', { style: 'margin:8px 0 0' }, 'Approval'),
      P.field('To be submitted to', route.rows, 'See Guideline G2 in the MedSoc Documentation Drive.'), dueBox,
      P.field('TriMedSoc event category', tri.rows, 'Whether this event will be extended to NUS Medicine or Duke-NUS.'),
      h('h3', { style: 'margin:8px 0 0' }, 'Funding (planned income, in dollars)'),
      h('div', { class: 'row' }, FUNDING.map(function (f) { return P.field(f[1], money[f[0]]); })),
      h('h3', { style: 'margin:8px 0 0' }, 'How do people join?'),
      h('label', { class: 'chk' }, noRsvp, h('span', null, 'No RSVP: the page says "No sign-up needed"')),
      h('label', { class: 'chk' }, takes, h('span', null, 'RSVP')),
      rsvpBox,
      P.field('Remarks', remarks),
      h('div', { class: 'sticky' }, h('div', { class: 'row' }, btn, btnMore)));
  };

  // Everything after the activities row is saved: status, the RSVP switches, and the planned income rows.
  // a: the row as it was before ({} for a new one); wasFunding: planned income already saved, by category.
  P.afterActivitySave = async function (id, a, extra, wasFunding) {
    if (extra.status && extra.status !== a.status && (!a.status || a.status === 'Draft' || a.status === 'Approved')) {
      if (extra.status !== (a.status || 'Draft')) P.must(await P.act.rpc('set_activity_status', { aid: id, new_status: extra.status }));
    }
    var s = { takes_rsvp: extra.takes_rsvp, rsvp_open: extra.rsvp_open, guest_rsvp_open: extra.guest_rsvp_open };
    if (!extra.takes_rsvp) { s.rsvp_open = false; s.guest_rsvp_open = false; }
    // until the old visibility rule is retired, guests need a public page
    if (extra.guest_rsvp_open && 'visibility' in a && a.visibility !== 'Public') s.visibility = 'Public';
    if (isNewJoin(a, s)) P.must(await P.act.rpc('set_event_page', { aid: id, s: s }));
    var rows = Object.keys(extra.funding || {}).filter(function (k) { return extra.funding[k] > 0 || (wasFunding || {})[k]; })
      .map(function (k) { return { activity_id: id, category: k, planned: extra.funding[k] }; });
    if (rows.length) P.must(await P.act.from('budget').upsert(rows, { onConflict: 'activity_id,category' }).select('category'));
  };
  function isNewJoin(a, s) {   // skip the call when nothing about joining changed
    return !!s.takes_rsvp !== !!(a.takes_rsvp || a.rsvp_open) || !!s.rsvp_open !== !!a.rsvp_open || !!s.guest_rsvp_open !== !!a.guest_rsvp_open;
  }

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
      save: async function (v, extra) {
        var row = await P.run(async function () { return P.must(await P.act.from('activities').insert(v).select('id')); });
        if (!row || !row[0]) return;
        var id = row[0].id;
        var err = await P.run(async function () { await P.afterActivitySave(id, {}, extra); });
        if (err === undefined) { location.hash = '#/a/' + id + '/overview'; return; }   // created, but a setting failed: it is on the page to fix
        P.toast('Created. Setting up the Drive folder…');
        await P.driveSync(id, { quiet: true });
        location.hash = '#/a/' + id + '/' + (extra.next === 'page' ? 'page' : 'overview');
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
