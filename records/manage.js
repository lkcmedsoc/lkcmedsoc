// "Manage body": one place for everything about a body. First you choose what kind (house, committee, student group, year level; the ExCo's own team is under ExCo view),
// then which one, then a section: its public page, its team, its official email, who can edit it, and (admins) its name and status.
// app.js supplies the helpers and the team editor; pages.js supplies the public page editor.
(function () {
  'use strict';
  var CATS = [
    { key: 'house', level: 'House', label: 'House', noun: 'house', button: 'Manage house', many: 'Houses', hint: 'The houses: their page, representatives and contact' },
    { key: 'committee', level: 'Committee', label: 'Committee', noun: 'committee', button: 'Manage committee', many: 'Committees', hint: 'Committees and their heads and members' },
    { key: 'group', level: 'Student group', label: 'Student group', noun: 'student group', button: 'Manage student group', many: 'Student groups', hint: 'CCAs, projects and clubs' },
    { key: 'year', level: 'Year', label: 'Year level', noun: 'year level', button: 'Manage year levels', many: 'Year levels', hint: 'M1 to M5 and their representatives' }
    // ExCo is not here: its team is under ExCo view > ExCo team, and being on it in the newest open year is what makes someone ExCo.
  ];
  // 'CCA/Project' is the old stored name of 'Student group'; both are accepted until the database is renamed
  var norm = function (l) { return l === 'CCA/Project' ? 'Student group' : l; };
  var HAS_PAGE = { 'CCA/Project': 1, 'Student group': 1, Committee: 1, House: 1 };
  var PERMS = [['page', 'Page'], ['team', 'Team'], ['contact', 'Contact email'], ['events', 'Events'], ['spend', 'Spending'], ['appoint', 'Give access']];
  var when = function (t) { return t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
  var state = { cat: null, bodyId: null, section: null, q: '', showInactive: false };

  window.ManageBody = { view: view };

  async function view(kit) {
    var h = kit.h, sb = kit.sb, me = kit.me;
    kit.show(h('p', { class: 'muted' }, 'Loading…'));

    // Admins see every body (including inactive ones); everyone else sees the active bodies they manage.
    var bodies = await kit.run(async function () {
      return me.is_admin ? kit.must(await sb.from('bodies').select('id,name,level,status,parent_committee').order('level').order('name'))
                         : kit.must(await sb.rpc('my_bodies'));
    });
    if (!bodies) return;
    bodies.forEach(function (b) { if (!b.status) b.status = 'Active'; });
    var catOf = function (level) { return CATS.filter(function (c) { return norm(c.level) === norm(level); })[0]; };
    var inCat = function (c) { return bodies.filter(function (b) { return norm(b.level) === norm(c.level); }); };
    var cats = CATS.filter(function (c) { return me.is_admin || inCat(c).length; });
    if (!cats.length) { kit.show(h('p', { class: 'muted' }, 'You are not set up to manage any body yet. Ask an admin to add you as a manager.')); return; }

    var again = function () { view(kit); };
    var go = function (patch) { Object.assign(state, patch); again(); };
    if (state.cat && !cats.some(function (c) { return c.key === state.cat; })) state.cat = null;
    var cat = state.cat && CATS.filter(function (c) { return c.key === state.cat; })[0];
    var body = state.bodyId && bodies.filter(function (b) { return b.id === state.bodyId; })[0];
    if (state.bodyId && !body && !state.isNew) state.bodyId = null;

    if (!cat) return landing();
    if (state.isNew) return bodyScreen({ id: null, name: '', level: cat.level, status: 'Active', parent_committee: '' }, cat);
    if (!body) return list(cat);
    return bodyScreen(body, catOf(body.level) || cat);

    // ---- 1. What do you want to manage? ----
    function landing() {
      var grid = h('div', { class: 'catgrid' }, cats.map(function (c) {
        var n = inCat(c).length;
        return h('button', { class: 'catbtn', type: 'button', onclick: function () { go({ cat: c.key, bodyId: null, isNew: false, q: '' }); } },
          h('strong', null, c.button), h('span', { class: 'muted' }, c.hint), h('em', null, n + (me.is_admin ? ' in total' : ' you manage')));
      }));
      var parts = [h('h2', null, 'Manage body'), h('p', { class: 'muted' }, 'Choose what you want to manage.'), grid];
      kit.show(h('div', null, parts));
    }

    // ---- 2. Which one? ----
    function list(c) {
      var all = inCat(c);
      var inactiveCount = all.filter(function (b) { return b.status === 'Inactive'; }).length;
      // Inactive bodies are hidden until the toggle is pressed.
      var items = state.showInactive ? all : all.filter(function (b) { return b.status !== 'Inactive'; });
      var q = h('input', { class: 'grow', placeholder: 'Search…', value: state.q, oninput: function () { state.q = q.value; draw(); } });
      var toggle = inactiveCount ? h('button', { class: 'ghost sm', type: 'button', onclick: function () { go({ showInactive: !state.showInactive }); } },
        state.showInactive ? 'Hide inactive' : 'Show inactive (' + inactiveCount + ')') : null;
      var out = h('div');
      function draw() {
        var f = state.q.trim().toLowerCase();
        var shown = items.filter(function (b) { return !f || (b.name + ' ' + (b.parent_committee || '')).toLowerCase().indexOf(f) >= 0; });
        var groups = {};
        shown.forEach(function (b) { var k = (c.level === 'CCA/Project' || c.level === 'Student group') ? (b.parent_committee || 'Independent') : ''; (groups[k] = groups[k] || []).push(b); });
        out.replaceChildren(shown.length ? Object.keys(groups).sort().map(function (k) {
          return h('div', null, k ? h('h3', null, k) : null, h('div', { class: 'bodylist' }, groups[k].map(function (b) {
            return h('button', { class: 'bodybtn', type: 'button', onclick: function () { go({ bodyId: b.id, section: null }); } }, b.name,
              b.status === 'Inactive' ? h('span', { class: 'pill bad' }, 'Inactive') : null);
          })));
        }) : h('p', { class: 'muted' }, 'Nothing found.'));
      }
      draw();
      kit.show(h('div', null,
        h('button', { class: 'ghost sm', type: 'button', onclick: function () { go({ cat: null }); } }, '← Manage body'),
        h('h2', null, c.many),
        h('div', { class: 'row' }, items.length > 8 ? q : null, toggle, me.is_admin ? h('button', { class: 'btn', type: 'button', onclick: function () { go({ isNew: true, bodyId: null, section: 'details' }); } }, 'New ' + c.noun) : null),
        out));
    }

    // ---- 3. One body ----
    async function bodyScreen(b, c) {
      var hasPage = !!HAS_PAGE[b.level];
      var all = { page: true, team: true, contact: true, events: true, spend: true, appoint: true };
      // what this person may do on this body (admins: everything); the sections below only show what they can use
      var caps = me.is_admin || state.isNew ? all : (await kit.run(async function () { return kit.must(await sb.rpc('my_caps', { b: b.id })); })) || {};
      var sections = [];
      if (!state.isNew) {
        if (hasPage && caps.page) sections.push(['page', 'Public page']);
        if (caps.team) sections.push(['team', 'Team']);
        if (caps.contact) sections.push(['contact', 'Contact email']);
        sections.push(['access', 'Access']);
      }
      if (me.is_admin) sections.push(['details', state.isNew ? 'Create' : 'Name and status']);
      var section = sections.some(function (s) { return s[0] === state.section; }) ? state.section : sections[0][0];
      var slot = h('div');
      kit.show(h('div', null,
        h('button', { class: 'ghost sm', type: 'button', onclick: function () { go({ bodyId: null, isNew: false, section: null }); } }, '← ' + c.many),
        h('div', { class: 'row' }, h('h2', { style: 'margin:0' }, state.isNew ? 'New ' + c.noun : b.name), b.status === 'Inactive' ? h('span', { class: 'pill bad' }, 'Inactive') : null),
        h('div', { class: 'subtabs' }, sections.map(function (s) {
          return h('button', { class: s[0] === section ? 'on' : '', type: 'button', onclick: function () { state.section = s[0]; bodyScreen(b, c); } }, s[1]);
        })), slot));
      if (section === 'page') kit.pageEditor(slot, b);
      else if (section === 'team') kit.roster(slot, b);
      else if (section === 'contact') contact(slot, b);
      else if (section === 'access') access(slot, b, caps);
      else details(slot, b, c);
    }

    // ---- Contact email ----
    async function contact(slot, b) {
      slot.replaceChildren(h('p', { class: 'muted' }, 'Loading…'));
      var current = await kit.run(async function () { return kit.must(await sb.rpc('my_body_contact', { b: b.id })); });
      if (current === undefined) return;
      var input = h('input', { class: 'grow', value: current || '', placeholder: 'name@example.com, other@example.com' });
      slot.replaceChildren(h('div', { class: 'card' }, h('strong', null, 'Official email'),
        h('p', { class: 'muted' }, 'The contact address for ' + b.name + '. Up to five, separated by commas. It is used for the body’s email group and is not shown on the website. (To show an email on the public page, add it under Public page, Links.)'),
        input, h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: async function () {
          var ok = await kit.run(async function () { kit.must(await sb.rpc('save_my_body_contact', { b: b.id, p_emails: input.value })); return true; }, 'Saved');
          if (ok) contact(slot, b);
        } }, 'Save'))));
    }

    // ---- Access: who may do what on this body ----
    // The body's top leaders have everything automatically. Everyone else (including outside emails such as a group's Gmail) has only the boxes
    // ticked here. Anyone with "Give access" can add people, change boxes and remove people, but only with boxes they hold themselves.
    async function access(slot, b, caps) {
      var d = await kit.run(async function () { return kit.must(await sb.rpc('access_list', { b: b.id })); });
      if (!d) return;
      caps = caps || {};
      var canGive = !!caps.appoint && (b.level !== 'ExCo' || me.is_admin);
      var reload = function () { access(slot, b, caps); };
      var boxes = function (perms, onchange, mine) {
        return PERMS.map(function (p) {
          var cb = h('input', { type: 'checkbox', checked: !!perms[p[0]], disabled: !canGive || !caps[p[0]] || mine, 'aria-label': p[1] });
          if (onchange) cb.addEventListener('change', function () { onchange(p[0], cb.checked, cb); });
          return cb;
        });
      };
      var rows = d.people.map(function (m) {
        var mine = m.email === me.email && !me.is_admin;
        var cur = Object.assign({}, m.perms);
        var cells = boxes(cur, async function (k, v, cb) {
          cur[k] = v;
          var ok = await kit.run(async function () { kit.must(await sb.rpc('grant_access', { b: b.id, p_email: m.email, p_perms: cur })); return true; });
          if (!ok) reload();
        }, mine);
        return [h('span', null, h('strong', null, m.name || m.email), h('span', { class: 'acct-sub' }, m.name ? m.email : '')),
          cells[0], cells[1], cells[2], cells[3], cells[4], cells[5],
          h('span', { class: 'acct-sub' }, m.added_by ? 'by ' + m.added_by + (m.added_at ? ' · ' + when(m.added_at) : '') : (m.source === 'manual' ? 'Added by an admin' : '')),
          canGive && !mine ? h('button', { class: 'danger', type: 'button', onclick: async function () {
            if (!confirm('Remove ' + (m.name || m.email) + ' from the access list of ' + b.name + '?')) return;
            var ok = await kit.run(async function () { kit.must(await sb.rpc('revoke_access', { b: b.id, p_email: m.email })); return true; }, 'Removed');
            if (ok) reload();
          } }, 'Remove') : ''];
      });
      var em = h('input', { type: 'email', class: 'grow', placeholder: 'name@e.ntu.edu.sg, or any email' });
      var addBoxes = boxes({}, null, false);
      var leaders = d.leaders.length ? h('ul', { class: 'pp-list' }, d.leaders.map(function (l) { return h('li', null, h('strong', null, l.name), ' · ', l.title || '', ' · ', l.ay); }))
        : h('p', { class: 'muted' }, 'Nobody is a top leader of this body in an open year yet.');
      slot.replaceChildren(
        h('h3', null, 'Leaders'),
        h('p', { class: 'muted' }, 'Top leaders of ' + b.name + ' have everything, automatically, for as long as their year is open.'),
        leaders,
        h('h3', null, 'Everyone else with access'),
        h('p', { class: 'muted' }, canGive ? 'Tick what each person may do. Changes save straight away. You can only give what you can do yourself, and not change your own access.'
          : 'You can see who has access. Only people with “Give access” can change it.'),
        rows.length ? kit.table(['Person'].concat(PERMS.map(function (p) { return p[1]; }), ['Added', '']), rows) : h('p', { class: 'muted' }, 'Nobody else has access yet.'),
        canGive ? h('div', { class: 'card' }, h('strong', null, 'Give someone access'),
          h('p', { class: 'muted' }, 'Anyone, including an outside email. Adding an email also lets it sign up. Nothing is ticked to start with; tick what they need.'),
          h('div', { class: 'row' }, em),
          h('div', { class: 'row' }, PERMS.map(function (p, i) { return h('label', { class: 'chk' }, addBoxes[i], ' ' + p[1]); })),
          h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: async function () {
            var perms = {}; PERMS.forEach(function (p, i) { perms[p[0]] = addBoxes[i].checked; });
            var v = em.value.trim().toLowerCase(); if (v && v.indexOf('@') < 0) v += '@e.ntu.edu.sg';
            if (!v) { kit.toast('Type an email', true); return; }
            var ok = await kit.run(async function () { kit.must(await sb.rpc('grant_access', { b: b.id, p_email: v, p_perms: perms })); return true; }, 'Access given');
            if (ok) reload();
          } }, 'Give access'))) : null);
    }

    // ---- Name, level, status, parent committee (admins) ----
    async function details(slot, b, c) {
      var levels = await kit.run(async function () { return kit.must(await sb.from('positions').select('level')); });
      if (!levels) return;
      levels = levels.map(function (x) { return x.level; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
      if (levels.indexOf(b.level) < 0) levels.push(b.level);
      var committees = bodies.filter(function (x) { return x.level === 'Committee'; }).map(function (x) { return x.name; });
      if (b.parent_committee && committees.indexOf(b.parent_committee) < 0) committees.push(b.parent_committee);
      var f = {
        name: h('input', { value: b.name || '' }),
        level: h('select', null, levels.map(function (l) { return h('option', { value: l, selected: l === b.level }, l); })),
        status: h('select', null, ['Active', 'Inactive'].map(function (s) { return h('option', { value: s, selected: s === b.status }, s); })),
        parent_committee: h('select', null, h('option', { value: '' }, 'None'), committees.map(function (n) { return h('option', { value: n, selected: n === b.parent_committee }, n); }))
      };
      // Only student groups have a parent committee; the box follows the chosen level.
      var isGroup = function (l) { return l === 'Student group' || l === 'CCA/Project'; };
      var parentBox = field('Parent committee', f.parent_committee);
      var syncParent = function () { parentBox.style.display = isGroup(f.level.value) ? '' : 'none'; };
      f.level.addEventListener('change', syncParent);
      syncParent();
      slot.replaceChildren(h('div', { class: 'card' },
        field('Name', f.name), field('Level', f.level), field('Status', f.status), parentBox,
        h('p', { class: 'muted' }, 'Making a body inactive hides it from the website and from Manage body for everyone except admins.'),
        h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: async function () {
          var rec = { name: f.name.value.trim(), level: f.level.value, status: f.status.value, parent_committee: isGroup(f.level.value) ? (f.parent_committee.value || null) : null };
          if (!rec.name) { kit.toast('Name needed', true); return; }
          var saved = await kit.run(async function () {
            if (b.id) { kit.must(await sb.from('bodies').update(rec).eq('id', b.id)); return { id: b.id }; }
            return kit.must(await sb.from('bodies').insert(rec).select('id').single());
          }, 'Saved');
          if (saved) go({ isNew: false, bodyId: saved.id, section: b.id ? 'details' : 'page' });
        } }, b.id ? 'Save' : 'Create'))));
    }
    function field(label, input) { return h('div', null, h('label', null, label), input); }

  }
})();
