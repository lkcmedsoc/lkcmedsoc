import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createColumnHelper, flexRender, getCoreRowModel, getSortedRowModel, useReactTable, type SortingState } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, FolderOpen, Plus, Search } from 'lucide-react';
import { act } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { ACTIVITY_FIELDS, committeeOf, defaultAy, fetchAll, loadBodies, loadYears, nextKeyDate, STATUS, type Activity, type Body, type Year } from '@/lib/data';
import { daysBetween, fmtShort, relDays, sgToday, whenText } from '@/lib/dates';
import { friendly } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge, BodyChip, Empty, Skeleton } from '@/components/ui/misc';
import { ActivityForm } from '@/screens/ActivityForm';
import { remember, recall } from '@/lib/prefs';

type Row = Activity & { bodyObj?: Body; parentObj?: Body; committee: string };
const col = createColumnHelper<Row>();

export default function ActivitiesScreen() {
  const s = useSession();
  const nav = useNavigate();
  const [years, setYears] = React.useState<Year[]>([]);
  const [ay, setAy] = React.useState<string>(recall('ay') || '');
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [error, setError] = React.useState('');
  const [q, setQ] = React.useState('');
  const [committee, setCommittee] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [sorting, setSorting] = React.useState<SortingState>([{ id: 'when', desc: false }]);
  const [creating, setCreating] = React.useState(false);

  React.useEffect(() => { loadYears().then((ys) => { setYears(ys); if (!ay || !ys.some((y) => y.ay === ay)) setAy(defaultAy(ys) || ''); }).catch((e) => setError(friendly(e))); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const load = React.useCallback(async () => {
    if (!ay) return;
    setRows(null);
    try {
      const [acts, bodies] = await Promise.all([
        fetchAll<Activity>(() => act.from('activities').select(ACTIVITY_FIELDS).eq('ay', ay).order('start_date', { nullsFirst: false }) as never),
        loadBodies(),
      ]);
      const byId = new Map(bodies.map((b) => [b.id, b])), byName = new Map(bodies.map((b) => [b.name, b]));
      setRows(acts.map((a) => {
        const b = byId.get(a.body_id);
        return { ...a, bodyObj: b, parentObj: b?.parent_committee ? byName.get(b.parent_committee) : undefined, committee: committeeOf(b) };
      }));
    } catch (e) { setError(friendly(e)); setRows([]); }
  }, [ay]);
  React.useEffect(() => { load(); }, [load]);

  const today = sgToday();
  const committees = React.useMemo(() => Array.from(new Set((rows || []).map((r) => r.committee).filter(Boolean))).sort(), [rows]);
  const visible = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows || []).filter((r) =>
      (!committee || r.committee === committee) &&
      (!status || STATUS[r.status]?.label === status) &&
      (!needle || [r.title, r.bodyObj?.name, r.committee, r.venue].join(' ').toLowerCase().includes(needle)));
  }, [rows, q, committee, status]);

  const columns = React.useMemo(() => [
    col.accessor('title', {
      header: 'Activity',
      cell: (c) => (
        <div className="min-w-0">
          <Link to={'/a/' + c.row.original.id} className="font-medium text-ink hover:text-p900 hover:underline">{c.getValue()}</Link>
          {c.row.original.venue ? <div className="truncate text-[13px] text-muted" title={c.row.original.venue}>{c.row.original.venue.split('\n')[0]}</div> : null}
        </div>
      ),
    }),
    col.accessor((r) => r.bodyObj?.name || '', {
      id: 'body', header: 'Run by',
      cell: (c) => c.getValue() ? <BodyChip name={c.getValue()} color={c.row.original.bodyObj?.color} parentColor={c.row.original.parentObj?.color} /> : null,
    }),
    col.accessor((r) => r.start_date || '9999', {
      id: 'when', header: 'When',
      cell: (c) => <span className={c.row.original.start_date ? '' : 'text-muted'}>{whenText(c.row.original)}</span>,
    }),
    col.accessor((r) => nextKeyDate(r, today)?.date || '9999', {
      id: 'next', header: 'Next date',
      cell: (c) => {
        const k = nextKeyDate(c.row.original, today);
        if (!k) return <span className="text-muted">–</span>;
        const soon = daysBetween(today, k.date) <= 7;
        return <div><div className={soon ? 'font-medium text-p900' : ''}>{k.label}</div><div className="text-[13px] text-muted">{fmtShort(k.date)}, {relDays(k.date, today)}</div></div>;
      },
    }),
    col.accessor('status', {
      header: 'Status',
      cell: (c) => <Badge tone={STATUS[c.getValue()]?.tone}>{STATUS[c.getValue()]?.label ?? c.getValue()}</Badge>,
    }),
    col.display({
      id: 'folder', header: () => <span className="sr-only">Drive folder</span>,
      cell: (c) => c.row.original.drive_folder_url
        ? <a href={c.row.original.drive_folder_url} target="_blank" rel="noopener" className="inline-flex rounded-full p-1.5 text-muted hover:bg-p100 hover:text-p900" aria-label={'Open the Drive folder for ' + c.row.original.title}><FolderOpen className="size-4" /></a>
        : null,
    }),
  ], [today]);

  const table = useReactTable({ data: visible, columns, state: { sorting }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel() });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold leading-tight">Activities</h1>
          <p className="mt-1 text-muted">{rows ? `${visible.length} of ${rows.length} in ${ay}` : 'Loading…'}</p>
        </div>
        {s.team ? <Button onClick={() => setCreating(true)}><Plus />New activity</Button> : null}
      </div>

      <div className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,11rem))]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, group or venue" className="pl-9" aria-label="Search activities" />
        </div>
        <Select aria-label="Academic year" value={ay} onChange={(v) => { setAy(v); remember('ay', v); }} options={years.map((y) => ({ value: y.ay, label: y.ay + (y.is_open ? '' : ' (closed)') }))} />
        <Select aria-label="Committee" value={committee} onChange={setCommittee} placeholder="All committees" options={committees.map((c) => ({ value: c, label: c }))} />
        <Select aria-label="Status" value={status} onChange={setStatus} placeholder="Any status" options={['Planned', 'Confirmed', 'Done', 'Cancelled'].map((x) => ({ value: x, label: x }))} />
      </div>

      {error ? <p className="mt-4 rounded-lg bg-bad-soft px-3 py-2 text-bad">{error}</p> : null}

      <div className="mt-4">
        {rows === null ? (
          <div className="space-y-3 rounded-[var(--radius-card)] border border-line bg-white p-4">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : visible.length === 0 ? (
          rows.length ? <Empty title="Nothing matches">Try another committee or status, or clear the search.</Empty>
            : <Empty title={`No activities in ${ay} yet`} action={s.team ? <Button onClick={() => setCreating(true)}><Plus />New activity</Button> : null}>
                Each activity is one row of the year's SAO workplan. Add one and its Drive folder, with the forms it needs, is made for you.
              </Empty>
        ) : (
          <>
            {/* Wide screens: a sortable table */}
            <div className="hidden overflow-hidden rounded-[var(--radius-card)] border border-line bg-white lg:block">
              <table className="w-full table-fixed border-collapse text-[15px]">
                <colgroup><col /><col className="w-[13rem]" /><col className="w-[11rem]" /><col className="w-[13rem]" /><col className="w-[7.5rem]" /><col className="w-12" /></colgroup>
                <thead className="bg-p50">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((h) => (
                        <th key={h.id} className="border-b border-line px-4 py-2.5 text-left text-[13px] font-medium text-muted">
                          {h.column.getCanSort() ? (
                            <button className="inline-flex items-center gap-1 hover:text-p900" onClick={h.column.getToggleSortingHandler()}>
                              {flexRender(h.column.columnDef.header, h.getContext())}
                              {h.column.getIsSorted() === 'asc' ? <ArrowUp className="size-3.5" /> : h.column.getIsSorted() === 'desc' ? <ArrowDown className="size-3.5" /> : null}
                            </button>
                          ) : flexRender(h.column.columnDef.header, h.getContext())}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {table.getRowModel().rows.map((r) => (
                    <tr key={r.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-p50/70" onClick={(e) => { if (!(e.target as HTMLElement).closest('a,button')) nav('/a/' + r.original.id); }}>
                      {r.getVisibleCells().map((c) => <td key={c.id} className="px-4 py-3 align-top">{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Phones: one row per activity */}
            <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-white lg:hidden">
              {table.getRowModel().rows.map(({ original: r }) => {
                const k = nextKeyDate(r, today);
                return (
                  <li key={r.id}>
                    <Link to={'/a/' + r.id} className="block px-4 py-3 active:bg-p50">
                      <div className="flex items-start justify-between gap-3">
                        <span className="font-medium">{r.title}</span>
                        <Badge tone={STATUS[r.status]?.tone}>{STATUS[r.status]?.label ?? r.status}</Badge>
                      </div>
                      <div className="mt-1 text-[14px] text-muted">{whenText(r)}</div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {r.bodyObj ? <BodyChip name={r.bodyObj.name} color={r.bodyObj.color} parentColor={r.parentObj?.color} /> : null}
                        {k ? <span className="text-[13px] text-muted">Next: {k.label.toLowerCase()}, {relDays(k.date, today)}</span> : null}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      <ActivityForm open={creating} onOpenChange={setCreating} years={years} onSaved={(id) => { setCreating(false); nav('/a/' + id); }} />
    </div>
  );
}
