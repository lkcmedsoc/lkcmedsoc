// Budget: one small card per activity. Planned and spent amounts by category (spend), and where the money comes from (income).
// The numbers live in activities.budget; the Drive "Budget and accounts" sheet remains the full record.
(function () {
  'use strict';
  var P = window.P, h = P.h, L = P.L;

  function money(v) { return L.money(Number(v) || 0); }

  P.tabs.budget = { label: 'Budget', show: async function (ctx) {
    var id = ctx.id, a = ctx.a;
    var data = await Promise.all([
      P.act.from('budget_cats').select('name,kind,ord').order('ord'),
      P.act.from('budget').select('category,planned,spent').eq('activity_id', id),
      P.years()
    ]);
    var cats = P.must(data[0]), rows = P.must(data[1]), ays = data[2];
    var yr = ays.filter(function (y) { return y.ay === a.ay; })[0];
    var editable = P.exco || !!(yr && yr.is_open);
    var cur = {};
    rows.forEach(function (r) { cur[r.category] = { planned: Number(r.planned) || 0, spent: Number(r.spent) || 0 }; });

    var totals = {};   // kind -> { planned: el, spent: el }
    var net = h('span', { id: 'bd-net' });
    function sum(kind, key) {
      return cats.filter(function (c) { return c.kind === kind; }).reduce(function (s, c) { return s + ((cur[c.name] || {})[key] || 0); }, 0);
    }
    function redraw() {
      ['spend', 'income'].forEach(function (k) {
        totals[k].planned.textContent = money(sum(k, 'planned'));
        totals[k].spent.textContent = money(sum(k, 'spent'));
      });
      var left = sum('income', 'planned') - sum('spend', 'planned');
      net.textContent = money(left);
      net.className = left < 0 ? 'neg' : 'good';
    }

    function input(cat, key) {
      var v = (cur[cat.name] || {})[key];
      var i = h('input', { type: 'number', min: 0, step: '0.01', value: v ? v : '', placeholder: '0', disabled: !editable, 'data-cat': cat.name, 'data-key': key });
      i.addEventListener('change', async function () {
        var val = i.value === '' ? 0 : Number(i.value);
        if (!(val >= 0)) { P.toast('Enter an amount of zero or more', true); return; }
        var next = Object.assign({ planned: 0, spent: 0 }, cur[cat.name]);
        next[key] = val;
        var ok = await P.run(async function () {
          P.must(await P.act.from('budget').upsert({ activity_id: id, category: cat.name, planned: next.planned, spent: next.spent }, { onConflict: 'activity_id,category' }).select('category'));
        }, 'Saved');
        if (ok) { cur[cat.name] = next; redraw(); } else { i.value = (cur[cat.name] || {})[key] || ''; }
      });
      return i;
    }

    function section(kind, title, spentLabel) {
      var list = cats.filter(function (c) { return c.kind === kind; });
      totals[kind] = { planned: h('b', null), spent: h('b', null) };
      return h('div', { class: 'scroll' }, h('table', null,
        h('thead', null, h('tr', null, [h('th', null, title), h('th', { class: 'num' }, 'Planned'), h('th', { class: 'num' }, spentLabel)])),
        h('tbody', null, list.map(function (c) {
          return h('tr', { 'data-cat': c.name }, h('td', null, c.name), h('td', { class: 'cell' }, input(c, 'planned')), h('td', { class: 'cell' }, input(c, 'spent')));
        })),
        h('tfoot', null, h('tr', null, h('th', null, 'Total'), h('th', { class: 'num' }, totals[kind].planned), h('th', { class: 'num' }, totals[kind].spent)))));
    }

    // The budget-and-accounts sheet is the file in the activity's Drive folder named after the A2/B2 template's copy title.
    var sheetLink = h('span', { id: 'bd-sheet' });
    if (a.drive_folder_url) {
      (async function () {
        var t = await P.act.from('drive_templates').select('copy_title').eq('doc_code', 'A2').maybeSingle();
        var want = String((t.data && t.data.copy_title) || 'Budget and accounts').toLowerCase();
        var r = await P.driveFiles(id);
        var f = r.data && (r.data.files || []).filter(function (x) { return String(x.name).toLowerCase().indexOf(want) === 0; })[0];
        if (f) sheetLink.replaceChildren(h('a', { href: f.url, target: '_blank', rel: 'noopener', class: 'btn-link solid' }, 'Open the Drive budget sheet'));
      })().catch(function () {});
    }

    var card = h('div', { class: 'card stack', id: 'budget-card' },
      h('div', { class: 'row', style: 'justify-content:space-between;align-items:center;margin:0' },
        h('h3', { style: 'margin:0' }, 'Budget'),
        sheetLink),
      section('spend', 'Spending', 'Spent'),
      section('income', 'Income', 'Received'),
      h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', null, 'Planned income less planned spending'), net),
      editable ? null : h('p', { class: 'muted' }, 'This year is closed, so the budget is read-only.'),
      h('p', { class: 'muted' }, 'Rough totals for the Treasurer. The full budget and accounts stay in the Drive sheet.'));
    redraw();
    return card;
  } };
})();
