// One activity: header, tabs, overview (details and status) and paperwork (the Drive folder and its documents).
(function () {
  'use strict';
  var P = window.P, h = P.h, L = P.L;
  P.tabs = {};   // tab name -> { label, show(ctx) }
  var ORDER = ['overview', 'paperwork', 'budget', 'page', 'day'];
  var driveTried = {};   // activity id -> the Paperwork tab already tried a quiet Drive sync

  async function load(id) {
    var a = P.must(await P.act.from('activities').select('*').eq('id', id).maybeSingle());
    if (!a) return null;
    var l = P.must(await P.act.from('activity_list').select('*').eq('id', id).maybeSingle());
    return { id: id, a: a, l: l || {} };
  }

  async function page(params) {
    P.loading();
    var ctx = await load(params.id);
    if (!ctx) { P.show(h('div', { class: 'card' }, h('h2', null, 'Not found'), h('p', { class: 'muted' }, 'This activity does not exist, or you cannot see it.'), P.link('#/activities', 'Back to activities'))); return; }
    var tab = P.tabs[params.tab] ? params.tab : 'overview';
    var a = ctx.a;
    ctx.exco = P.exco;
    ctx.editable = true;   // the database decides: ExCo, or the event team while the year is open
    ctx.reload = function () { page(params); };
    var body = h('div', null, h('p', { class: 'muted' }, 'Loading…'));
    var tabs = h('div', { class: 'subtabs' }, ORDER.filter(function (t) { return P.tabs[t]; }).map(function (t) {
      return h('a', { class: 'chip' + (t === tab ? ' on' : ''), href: '#/a/' + params.id + '/' + t, style: 'text-decoration:none' }, P.tabs[t].label);
    }));
    P.show(h('div', { class: 'stack' },
      h('div', null, P.link('#/activities', '← Activities')),
      h('div', null,
        h('h2', { style: 'margin-bottom:4px' }, a.title),
        h('div', { class: 'meta', style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center' },
          P.statusPill(a.status), P.pill(a.kind),
          h('span', { class: 'sub' }, (ctx.l.body || '') + (ctx.l.parent_committee ? ' · ' + ctx.l.parent_committee : '') + ' · ' + a.ay))),
      tabs, body));
    try { body.replaceChildren(await P.tabs[tab].show(ctx)); }
    catch (e) { body.replaceChildren(h('p', { class: 'pill bad' }, P.friendly(e))); }
  }

  // ---------- overview ----------
  P.tabs.overview = { label: 'Overview', show: async function (ctx) {
    var a = ctx.a, id = ctx.id;
    var parts = [];

    // facts
    parts.push(h('div', { class: 'card' }, h('dl', { class: 'kv' },
      h('dt', null, 'When'), h('dd', null, a.start_date ? L.whenText(a) : (a.when_text || L.whenText(a))),
      h('dt', null, 'Venue'), h('dd', null, a.venue || '\u2013'),
      h('dt', null, 'Participants'), h('dd', null, (a.expected_pax === null || a.expected_pax === undefined ? '\u2013' : '~' + a.expected_pax) + (a.guests_text ? ' \u00b7 Guests: ' + a.guests_text : '')),
      h('dt', null, 'Submitted to'), h('dd', null, a.sao_type || '\u2013'),
      h('dt', null, 'TriMedSoc'), h('dd', null, a.trimedsoc ? 'Category ' + a.trimedsoc : '\u2013'),
      h('dt', null, 'How people join'), h('dd', null, a.rsvp_open ? 'RSVP (open)' : a.takes_rsvp ? 'RSVP (closed)' : 'No RSVP'),
      a.remarks ? h('dt', null, 'Remarks') : null, a.remarks ? h('dd', null, a.remarks) : null,
      h('dt', null, 'Drive folder'), h('dd', null, a.drive_folder_url ? h('a', { href: a.drive_folder_url, target: '_blank', rel: 'noopener' }, 'Open') : 'Not set up yet (see Paperwork)')),
      a.description ? h('p', { style: 'white-space:pre-wrap' }, a.description) : null));

    // status: Draft until it is confirmed, then Approved (RSVP and check-in can open), then Completed once it has happened
    var STATUS = ['Draft', 'Approved', 'Completed', 'Cancelled'];
    var opts = STATUS.indexOf(a.status) >= 0 ? STATUS : [a.status].concat(STATUS);
    var st = P.select(opts, a.status, { id: 'ov-status' });
    parts.push(h('div', { class: 'card stack' }, h('h3', { style: 'margin-top:0' }, 'Status'),
      h('div', { class: 'row' }, st, h('button', { class: 'btn', id: 'ov-set', onclick: async function () {
        if (st.value === a.status) return;
        if (st.value === 'Cancelled' && !confirm('Cancel this activity?')) return;
        if (await P.run(async function () { P.must(await P.act.rpc('set_activity_status', { aid: id, new_status: st.value })); }, 'Status changed')) ctx.reload();
      } }, 'Set status')),
      h('div', { class: 'sub' }, 'Approved means the activity is confirmed: its event page can take RSVPs and check-in opens. Mark it Completed once it has taken place.')));

    // ExCo tools
    if (P.exco) {
      var ex = P.select(['Draft', 'Approved', 'Completed', 'Cancelled'], a.status, { id: 'ov-exco-status' });
      var why = h('input', { id: 'ov-why', placeholder: 'Reason (required)', class: 'grow' });
      parts.push(h('details', { class: 'card' }, h('summary', null, 'ExCo tools'),
        h('div', { class: 'row' }, ex, why, h('button', { class: 'ghost', onclick: async function () {
          if (await P.run(async function () { P.must(await P.act.rpc('exco_set_status', { aid: id, new_status: ex.value, reason: why.value })); }, 'Status changed')) ctx.reload();
        } }, 'Set status (any date)'))));
    }

    // edit
    var termYears = (P.exco || (P.me && P.me.is_admin)) ? await P.years() : null;   // only ExCo can move an activity to another term
    var was = {};
    P.must(await P.act.from('budget').select('category,planned').eq('activity_id', id).in('category', ['SAO Grant', 'Subscription Fees', 'MedSoc Fund', 'SAG'])).forEach(function (r) { was[r.category] = Number(r.planned) || 0; });
    parts.push(h('details', { class: 'card', id: 'edit-box' }, h('summary', null, 'Edit details'),
      P.activityForm(a, { activityId: id, funding: was, ays: termYears, ayHint: 'Moves the activity and its write-ups to another term. Budgets stay with the activity.', saveLabel: 'Save changes', save: async function (v, extra) {
        var r = await P.run(async function () {
          var rows = P.must(await P.act.from('activities').update(v).eq('id', id).select('id'));
          if (!rows.length) throw new Error((window.LKCAccess ? window.LKCAccess.add("You don't have permission for that, or it is locked at this stage.") : "You don't have permission for that, or it is locked at this stage."));
          await P.afterActivitySave(id, a, extra, was);
        }, 'Saved');
        if (r) { await P.driveSync(id, { quiet: true }); ctx.reload(); }   // a new title carries over to Drive
      } })));
    return h('div', { class: 'stack' }, parts);
  } };

  // ---------- paperwork ----------
  // The documents copied into the activity's Drive folder from the templates. Drive is the record: this is the list of links.
  P.tabs.paperwork = { label: 'Paperwork', show: async function (ctx) {
    var id = ctx.id, a = ctx.a;
    var tpls = {}, sync = null;
    try { P.must(await P.act.from('drive_templates').select('doc_code')).forEach(function (t) { tpls[t.doc_code] = true; }); } catch (e) { /* Drive not installed yet */ }
    try { sync = P.must(await P.act.from('drive_sync').select('*').eq('activity_id', id).maybeSingle()); } catch (e) { /* Drive not installed yet */ }
    var items = P.must(await P.act.from('checklist_items').select('*').eq('activity_id', id)).filter(function (it) { return tpls[it.doc_code]; });
    var types = P.must(await P.act.from('doc_types').select('*').order('ord'));
    var byCode = {}; types.forEach(function (t) { byCode[t.code] = t; });
    // Anything missing (Drive set up after the activity): fill it in quietly the first time someone opens this tab.
    var missing = items.filter(function (it) { return !it.doc_url; });
    if ((!items.length || missing.length) && !driveTried[id] && a.status !== 'Cancelled') {
      driveTried[id] = true;   // once per page load, so a failing copy can't loop
      if (await P.driveSync(id, { quiet: true })) { ctx.reload(); return h('p', { class: 'muted' }, 'Loading\u2026'); }
    }
    items.sort(function (x, y) { return ((byCode[x.doc_code] || {}).ord || 99) - ((byCode[y.doc_code] || {}).ord || 99); });
    function save(it, patch) {
      return P.run(async function () {
        var rows = P.must(await P.act.from('checklist_items').update(patch).eq('activity_id', id).eq('doc_code', it.doc_code).select('doc_code'));
        if (!rows.length) throw new Error((window.LKCAccess ? window.LKCAccess.add("You don't have permission for that, or it is locked at this stage.") : "You don't have permission for that, or it is locked at this stage."));
      }, 'Saved');
    }
    function row(it) {
      var t = byCode[it.doc_code] || { code: it.doc_code, title: it.doc_code };
      var url = h('input', { type: 'url', placeholder: 'Link to your copy', value: it.doc_url || '', class: 'grow', onchange: function () { save(it, { doc_url: P.blank(url.value) }); } });
      return h('div', { class: 'item', 'data-doc': it.doc_code },
        h('div', { class: 'row', style: 'justify-content:space-between;margin:0' },
          h('div', null, h('span', { class: 't' }, t.code.replace(/_/g, ' ') + ' \u00b7 ' + t.title))),
        h('div', { class: 'row' },
          it.doc_url ? h('a', { href: it.doc_url, target: '_blank', rel: 'noopener', class: 'btn-link solid' }, 'Open') : null,
          t.template_url ? h('a', { href: t.template_url, target: '_blank', rel: 'noopener' }, it.drive_file_id ? 'Blank template' : 'Template') : null),
        it.drive_file_id ? null : h('div', { class: 'row' }, url));
    }
    var driveBtn = h('button', { class: 'ghost', id: 'drive-sync', onclick: async function () {
      driveBtn.disabled = true; driveBtn.textContent = 'Working\u2026';
      var d = await P.driveSync(id);
      if (d) ctx.reload(); else { driveBtn.disabled = false; driveBtn.textContent = 'Try again'; }
    } }, a.drive_folder_url ? 'Fill in missing documents' : 'Set up Drive folder');
    var driveBox = h('div', { class: 'card stack', id: 'drive-box' },
      h('div', { class: 'row', style: 'justify-content:space-between;align-items:center;margin:0' },
        a.drive_folder_url ? h('a', { href: a.drive_folder_url, target: '_blank', rel: 'noopener', class: 'btn-link solid' }, 'Open the Drive folder') : h('span', { class: 'muted' }, 'No Drive folder yet.'),
        a.status === 'Cancelled' ? null : driveBtn,
        a.drive_folder_url ? h('button', { class: 'ghost', onclick: function () { P.copy(a.drive_folder_url); } }, 'Copy link for your team') : null),
      sync && sync.folder_path ? h('div', { class: 'sub' }, 'In the MedSoc shared drive: Activities / ' + sync.folder_path) : null,
      sync && sync.error ? h('div', { class: 'pill warn' }, sync.error) : null,
      h('div', { class: 'sub' }, 'The documents this activity uses are copied into its folder when it is set up, with its details filled in.'));
    return h('div', null, driveBox, items.length ? h('div', { class: 'list' }, items.map(row)) : h('p', { class: 'muted' }, 'No documents yet. Set up the Drive folder to copy them in.'));
  } };

  P.route('/a/:id/:tab?', { public: false, nav: 'activities', fn: page });
})();
