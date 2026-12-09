// Documents: every activity's paperwork in one list, with links to the Drive copies. Filter and search instead of digging through Drive.
// What you see follows the usual rules: ExCo see every activity, event teams see their own.
(function () {
  'use strict';
  var P = window.P, h = P.h, L = P.L;
  var STATUSES = ['Not started', 'Drafting', 'Submitted', 'Done'];
  var filt = { ay: null, committee: '', body: '', doc: '', status: '', q: '', overdue: false, nofile: false };

  async function view() {
    P.loading();
    var ays = await P.years();
    if (!filt.ay) filt.ay = P.prefs.get('ay') || P.defaultAy(ays);
    var acts = await P.fetchAll(function () { return P.act.from('activity_list').select('id,title,status,body,body_level,parent_committee,start_date').eq('ay', filt.ay).order('id'); });
    var items = acts.length ? await P.fetchAll(function () {
      return P.act.from('checklist_items').select('activity_id,doc_code,status,due_date,doc_url,drive_file_id,activities!inner(ay,drive_folder_url)')
        .eq('activities.ay', filt.ay).order('activity_id').order('doc_code');
    }) : [];
    var types = P.must(await P.act.from('doc_types').select('code,title,ord').order('ord'));
    var edits = await P.driveEdits(items.map(function (it) { return it.drive_file_id; }).filter(Boolean));
    var byCode = {}; types.forEach(function (t) { byCode[t.code] = t; });
    var byAct = {}; acts.forEach(function (a) {
      a.committee = a.parent_committee && a.parent_committee !== 'N/A' ? a.parent_committee : a.body;
      byAct[a.id] = a;
    });
    var today = L.sgToday();
    var rows = items.filter(function (it) { return byAct[it.activity_id] && byAct[it.activity_id].status !== 'Cancelled'; }).map(function (it) {
      var a = byAct[it.activity_id];
      return { it: it, a: a, t: byCode[it.doc_code] || { title: it.doc_code, ord: 99 }, folder: it.activities && it.activities.drive_folder_url,
               late: !!(it.due_date && it.due_date < today && (it.status === 'Not started' || it.status === 'Drafting')) };
    });
    rows.sort(function (x, y) {
      return (x.a.committee + x.a.body + x.a.title).localeCompare(y.a.committee + y.a.body + y.a.title) || x.t.ord - y.t.ord;
    });
    function uniq(f) { return Array.from(new Set(rows.map(f).filter(Boolean))).sort(); }

    var holder = h('div'), count = h('div', { class: 'muted' });
    function draw() {
      var q = filt.q.trim().toLowerCase();
      var vis = rows.filter(function (r) {
        return (!filt.committee || r.a.committee === filt.committee) && (!filt.body || r.a.body === filt.body) &&
          (!filt.doc || r.it.doc_code === filt.doc) && (!filt.status || r.it.status === filt.status) &&
          (!filt.overdue || r.late) && (!filt.nofile || !r.it.doc_url) &&
          (!q || (r.a.title + ' ' + r.a.body + ' ' + r.a.committee + ' ' + r.it.doc_code + ' ' + r.t.title).toLowerCase().indexOf(q) >= 0);
      });
      count.textContent = vis.length + ' of ' + rows.length + ' documents · ' + new Set(vis.map(function (r) { return r.a.id; })).size + ' activities';
      holder.replaceChildren(vis.length ? P.table(['Activity', 'Document', 'Status', 'Due', 'In Drive', ''], vis.map(function (r) {
        return [
          h('div', null, h('a', { href: '#/a/' + r.a.id + '/paperwork' }, r.a.title),
            h('div', { class: 'sub' }, r.a.body + (r.a.committee !== r.a.body ? ' · ' + r.a.committee : '')),
            r.folder ? h('a', { class: 'sub', href: r.folder, target: '_blank', rel: 'noopener' }, 'Folder') : null),
          r.it.doc_code.replace(/_/g, ' ') + ' · ' + r.t.title.replace(/^[A-C]\d\s+/, ''),
          h('span', null, P.pill(r.it.status, r.it.status === 'Done' ? 'ok' : r.it.status === 'Submitted' ? 'dark' : null), r.late ? P.pill('Overdue', 'bad') : null),
          r.it.due_date ? L.fmtDate(r.it.due_date) : '',
          h('span', { class: 'sub' }, P.editedText(edits[r.it.drive_file_id])),
          r.it.doc_url ? h('a', { href: r.it.doc_url, target: '_blank', rel: 'noopener' }, 'Open') : h('span', { class: 'sub' }, 'No file')
        ];
      })) : h('p', { class: 'muted' }, rows.length ? 'Nothing matches those filters.' : 'No paperwork in ' + filt.ay + ' yet.'));
    }

    function sel(options, key, all, cls) {
      var s = P.select([['', all]].concat(options), filt[key], { class: cls || '', onchange: function () { filt[key] = s.value; draw(); } });
      return s;
    }
    var aySel = P.select(ays.map(function (y) { return [y.ay, y.ay + (y.is_open ? '' : ' (closed)')]; }), filt.ay,
      { onchange: function () { filt.ay = aySel.value; P.prefs.set('ay', filt.ay); view(); } });
    var search = h('input', { class: 'grow', placeholder: 'Search activity, body or document', value: filt.q, oninput: function () { filt.q = search.value; draw(); } });
    function chk(key, label) {
      var c = h('input', { type: 'checkbox', checked: filt[key], onchange: function () { filt[key] = c.checked; draw(); } });
      return h('label', { class: 'chk' }, c, label);
    }
    draw();
    P.show(h('div', { class: 'stack' },
      h('h2', { style: 'margin:0' }, 'Documents'),
      h('p', { class: 'muted', style: 'margin:0' }, 'Every activity\'s paperwork and its Drive copy. Files live in the MedSoc shared drive under Activities / committee / group / year.'),
      h('div', { class: 'row' }, aySel, sel(uniq(function (r) { return r.a.committee; }), 'committee', 'All committees', 'grow'),
        sel(uniq(function (r) { return r.a.body; }), 'body', 'All bodies', 'grow')),
      h('div', { class: 'row' }, sel(types.map(function (t) { return [t.code, t.title]; }), 'doc', 'All documents'), sel(STATUSES, 'status', 'Any status'), search),
      h('div', { class: 'row' }, chk('overdue', 'Overdue only'), chk('nofile', 'No file yet')),
      count, holder));
  }

  P.route('/docs', { public: false, nav: 'docs', fn: view });
})();
