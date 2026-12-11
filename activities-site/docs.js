// Documents: one row per activity with its Drive folder and when it was last edited. ExCo see every activity, event teams see their own.
// The folder is the record: open it for the documents. ExCo also get "Re-link templates" after the Templates folder is copied (see DRIVE.md).
(function () {
  'use strict';
  var P = window.P, h = P.h, L = P.L;
  var filt = { ay: null, committee: '', body: '', q: '', nofolder: false };

  async function view() {
    P.loading();
    var ays = await P.years();
    if (!filt.ay) filt.ay = P.prefs.get('ay') || P.defaultAy(ays);
    var acts = await P.fetchAll(function () { return P.act.from('activities').select('id,title,status,ay,drive_folder_url,body_id').eq('ay', filt.ay).neq('status', 'Cancelled').order('id'); });
    var lists = acts.length ? await P.fetchAll(function () { return P.act.from('activity_list').select('id,body,parent_committee').eq('ay', filt.ay).order('id'); }) : [];
    var meta = {}; lists.forEach(function (l) { meta[l.id] = l; });
    var edits = await P.driveEdits(acts.filter(function (a) { return a.drive_folder_url; }).map(function (a) { return a.id; }));
    var rows = acts.map(function (a) {
      var m = meta[a.id] || {};
      a.body = m.body || '';
      a.committee = m.parent_committee && m.parent_committee !== 'N/A' ? m.parent_committee : a.body;
      return a;
    });
    rows.sort(function (x, y) { return (x.committee + x.body + x.title).localeCompare(y.committee + y.body + y.title); });
    function uniq(f) { return Array.from(new Set(rows.map(f).filter(Boolean))).sort(); }

    var holder = h('div'), count = h('div', { class: 'muted' });
    function draw() {
      var q = filt.q.trim().toLowerCase();
      var vis = rows.filter(function (r) {
        return (!filt.committee || r.committee === filt.committee) && (!filt.body || r.body === filt.body) &&
          (!filt.nofolder || !r.drive_folder_url) &&
          (!q || (r.title + ' ' + r.body + ' ' + r.committee).toLowerCase().indexOf(q) >= 0);
      });
      count.textContent = vis.length + ' of ' + rows.length + ' activities';
      holder.replaceChildren(vis.length ? P.table(['Group', 'Activity', 'Status', 'Drive folder', 'Last edited'], vis.map(function (r) {
        var e = edits[r.id];
        return [
          h('div', null, r.body, r.committee !== r.body ? h('div', { class: 'sub' }, r.committee) : null),
          h('a', { href: '#/a/' + r.id + '/paperwork' }, r.title),
          P.statusPill(r.status),
          r.drive_folder_url ? h('a', { href: r.drive_folder_url, target: '_blank', rel: 'noopener' }, 'Open folder') : h('span', { class: 'sub' }, 'Not set up'),
          h('span', { class: 'sub' }, e ? P.editedText(e) : '')
        ];
      })) : h('p', { class: 'muted' }, rows.length ? 'Nothing matches those filters.' : 'No activities in ' + filt.ay + ' yet.'));
    }

    function sel(options, key, all, cls) {
      var s = P.select([['', all]].concat(options), filt[key], { class: cls || '', onchange: function () { filt[key] = s.value; draw(); } });
      return s;
    }
    var aySel = P.select(ays.map(function (y) { return [y.ay, y.ay + (y.is_open ? '' : ' (closed)')]; }), filt.ay,
      { onchange: function () { filt.ay = aySel.value; P.prefs.set('ay', filt.ay); view(); } });
    var search = h('input', { class: 'grow', placeholder: 'Search activity or group', value: filt.q, oninput: function () { filt.q = search.value; draw(); } });
    var c = h('input', { type: 'checkbox', checked: filt.nofolder, onchange: function () { filt.nofolder = c.checked; draw(); } });

    // ExCo: point the document templates at the copies in our Drive. It changes template settings only, and does nothing until pressed.
    var relink = null;
    if (P.exco) {
      var report = h('div', { id: 'relink-report' });
      var btn = h('button', { class: 'ghost', id: 'relink', onclick: async function () {
        btn.disabled = true; btn.textContent = 'Working…';
        var r = await P.driveCall({ action: 'remap_templates' });
        btn.disabled = false; btn.textContent = 'Re-link templates';
        if (r.error) { report.replaceChildren(h('p', { class: 'pill warn' }, /not connected/i.test(r.error) ? 'Drive is not connected yet.' : r.error)); return; }
        var d = r.data || {};
        report.replaceChildren(h('div', { class: 'stack' },
          h('p', null, 'Linked ' + (d.updated || []).length + ' templates (' + (d.files_seen || 0) + ' files seen in the Templates folder).'),
          (d.updated || []).length ? h('ul', null, d.updated.map(function (u) { return h('li', null, u.doc_code + ' → ' + u.file); })) : null,
          (d.unmatched || []).length ? h('div', null, h('b', null, 'No match, left as they were: '), d.unmatched.map(function (u) { return u.doc_code + ' (looked for ' + (u.looked_for || []).join(' / ') + ')'; }).join('; ')) : null,
          (d.ambiguous || []).length ? h('div', null, h('b', null, 'More than one file matched, the first was used: '), d.ambiguous.map(function (u) { return u.doc_code + ' (' + u.names.join(', ') + ')'; }).join('; ')) : null));
      } }, 'Re-link templates');
      relink = h('details', { class: 'card' }, h('summary', null, 'ExCo tools'),
        h('p', { class: 'sub' }, 'After the Templates folder is copied into the MedSoc Drive, press this once so new activities copy from it. It matches template names.'), btn, report);
    }

    draw();
    P.show(h('div', { class: 'stack' },
      h('h2', { style: 'margin:0' }, 'Documents'),
      h('p', { class: 'muted', style: 'margin:0' }, 'Each activity has one Drive folder with its documents. Open the folder, or the activity\'s Paperwork tab for the list.'),
      h('div', { class: 'row' }, aySel, sel(uniq(function (r) { return r.committee; }), 'committee', 'All committees', 'grow'),
        sel(uniq(function (r) { return r.body; }), 'body', 'All groups', 'grow')),
      h('div', { class: 'row' }, search, h('label', { class: 'chk' }, c, 'No folder yet')),
      relink, count, holder));
  }

  P.route('/docs', { public: false, nav: 'docs', fn: view });
})();
