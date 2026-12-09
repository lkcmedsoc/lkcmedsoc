# Turns SAO's Annual Workplan spreadsheet into SQL that adds each row as an activity on the activities site.
# Usage: python3 import_workplan.py WORKPLAN.xlsx BODIES.json AY OUT.sql   (needs openpyxl)
# BODIES.json: [{"name","level","parent_committee"}] from records.bodies (the SQL looks each body up by name). Rows are matched to a student group when the
# title names one (or a known short form); otherwise to the committee. Prints the matching so it can be checked before running.
import sys, json, re, datetime, openpyxl

src, bodies_path, ay, out = sys.argv[1:5]
bodies = json.load(open(bodies_path))
by_name = {b['name']: b for b in bodies}
COMMITTEE = {
    'Academics': 'Academic Committee', 'Arts and Culture': 'Arts and Culture Committee', 'Careers': 'Careers Committee',
    'Dinner and Dance': 'Dinner and Dance Committee', 'Freshman Orientation Programme': 'Freshman Orientation Programme Committee',
    'International Relations': 'International Relations Committee', 'Local Community Involvement Projects (LCIPs)': 'Local Community Involvement Committee',
    'Overseas Community Involvement Project (OCIPs)': 'Overseas Community Involvement Committee', 'Publicity and Communications': 'Publicity and Communications Committee',
    'Research': 'Research Committee', 'Sports': 'Sports Committee', 'Welfare': 'Welfare Committee', 'ExCo': 'Executive Committee',
    'Student Interest Groups (SIGs)': 'Careers Committee',
}
ALIASES = {'ccc': 'Constructing Care Collaboration', 'bdd': 'Blood Donation Drive', 'nhs': 'Neighbourhood Health Service', 'tbh': 'Teddy Bear Hospital',
           'aaa': 'Active Ageing Advocates', 'fjc': 'The Final Journey Collective', 'sgmarrow': 'SGMarrow', 'anaes': 'Anaesthesia SIG', 'anaesthesia': 'Anaesthesia SIG',
           'em sig': 'Emergency Medicine SIG', 'emsig': 'Emergency Medicine SIG', 'fm sig': 'Family Medicine SIG', 'fmsig': 'Family Medicine SIG', 'im sig': 'Internal Medicine SIG',
           'imsig': 'Internal Medicine SIG', 'ent': 'ENT Society', 'surgsoc': 'Surgical Society', 'surgical': 'Surgical Society', 'medtech': 'MedTech Society',
           'obgyn': 'OBGYN SIG', 'o&g': 'OBGYN SIG', 'ophth': 'Ophthalmology SIG', 'ortho': 'Orthopaedics SIG', 'paeds': 'Paediatrics SIG', 'psych': 'Psychiatry SIG',
           'phpm': 'Public Health & Preventive Medicine SIG', 'radio': 'Radiology SIG', 'uro': 'Urology SIG', 'patho': 'Pathology SIG', 'medlee': 'MedLee', 'lkcrew': 'LKCrew',
           'trigen': 'Trigenerational Homecare', 'mawf': 'Make-A-Wish', 'make a wish': 'Make-A-Wish', 'chiangmai': 'Project Chiang Mai', 'eyengage': 'Ophthalmology SIG',
           'slit lamp': 'Ophthalmology SIG', 'uroday': 'Urology SIG', 'emed night': 'Emergency Medicine SIG', 'emedsharing': 'Emergency Medicine SIG', 'medtronic': 'MedTech Society'}

def norm(s): return re.sub(r'\s+', ' ', re.sub(r'\b(project|sig|society)\b', ' ', s.lower())).strip()

def match(title, committee):
    t = ' ' + re.sub(r'[^a-z0-9&+-]+', ' ', title.lower()) + ' '
    groups = [b for b in bodies if b.get('parent_committee') == committee and b.get('status', 'Active') == 'Active']
    best = None
    for b in groups:
        n = norm(b['name'])
        if n and (' ' + n + ' ') in t and (not best or len(n) > len(norm(best['name']))): best = b
    if best: return best, 'group'
    for k, name in ALIASES.items():
        if (' ' + k + ' ') in t and name in by_name and by_name[name].get('parent_committee') == committee: return by_name[name], 'alias'
    return by_name.get(committee), 'committee'

def money(v):
    if v in (None, '', 'NA'): return None, None
    if isinstance(v, (int, float)): return float(v), None
    m = re.search(r'[\d,]+(?:\.\d+)?', str(v))
    return (float(m.group(0).replace(',', '')) if m else None), str(v).strip()

def q(v):
    if isinstance(v, tuple): return "(select id from records.bodies where name = " + q(v[1]) + ")"
    if v is None: return 'null'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return repr(v)
    return "'" + str(v).replace("'", "''") + "'"

ws = openpyxl.load_workbook(src, data_only=True).worksheets[0]
rows, sub = [], None
AY_START = 2000 + int(ay[2:4])
def ay_year(month): return AY_START if month >= 9 else AY_START + 1   # Sep-Dec in the first year, Jan-Aug in the second
for cells in ws.iter_rows(min_row=17):
    r = [c.value for c in cells]
    if r[0]: sub = r[0]
    if not r[3] or sub == 'Subcommittee': continue
    committee = COMMITTEE.get(str(sub).strip())
    if not committee: print('UNKNOWN SUBCOMMITTEE', sub, r[3]); continue
    body, how = match(str(r[3]), committee)
    if not body: print('NO BODY', committee); continue
    date = r[7]
    fmt = (cells[7].number_format or '').lower() if cells else ''
    start = None
    if isinstance(date, datetime.datetime):
        # The cell's format shows what was meant: with a day ("d mmm yyyy", "dd/mm/yyyy") it is a date; without one
        # ("mmm-yy", "mmm-d", "mmmm yyyy") it is a month only, and Excel kept the typed year as the day (Jun-27 -> 27 June).
        has_day = 'd' in fmt.replace('dd', 'd') and not re.fullmatch(r'mmm+-d', fmt)
        month_only = not has_day or re.fullmatch(r'mmm+[- ]?(yy|yyyy)', fmt) or fmt == 'mm/yyyy'
        y = ay_year(date.month)
        if date.year < 2020: date = None                     # a broken cell (e.g. 1905): left for the group to fill in
        elif month_only: date = datetime.date(y, date.month, 1).strftime('%b %Y')
        else: start = datetime.date(y if date.year not in (y,) and fmt in ('d mmm',) else date.year, date.month, date.day).isoformat()
    if not start and isinstance(r[7], str):   # dates typed as text: "19/9/26" (day first), "18 November 2026", "28 Feb 2027"
        t = r[7].strip()
        m = re.fullmatch(r'(\d{1,2})/(\d{1,2})/(\d{2}|\d{4})', t)
        if m:
            yy = int(m.group(3)); yy = yy + 2000 if yy < 100 else yy
            try: start = datetime.date(yy, int(m.group(2)), int(m.group(1))).isoformat()
            except ValueError: pass
        for f2 in ('%d %B %Y', '%d %b %Y'):
            if start: break
            try: start = datetime.datetime.strptime(t, f2).date().isoformat()
            except ValueError: pass
    if start and not (f'{AY_START}-09-01' <= start <= f'{AY_START + 1}-08-31'):
        d0 = datetime.date.fromisoformat(start); start = datetime.date(ay_year(d0.month), d0.month, d0.day).isoformat()
    when = None if start else (str(date).strip() if date not in (None, '', 'NA') else None)
    sao, sao_txt = money(r[12]); club, club_txt = money(r[13]); school, school_txt = money(r[14])
    other = [x for x in [str(r[15]).strip() if r[15] not in (None, 0, '0', 'NA', '') else None,
                         ('SAO grant: ' + sao_txt) if sao_txt else None, ('Club fund: ' + club_txt) if club_txt else None,
                         ('School: ' + school_txt) if school_txt else None] if x]
    applying = str(r[9]).strip().lower().startswith('y') if r[9] else False
    size = r[10] if isinstance(r[10], (int, float)) else None
    speakers = None if r[5] is None or str(r[5]).strip().upper() in ('NA', 'N/A', 'NONE', 'NIL', 'TBC', '-', '') else str(r[5]).strip()
    rows.append(dict(body_id=('__BODY__', body['name']), ay=ay, title=str(r[3]).strip(), kind='Event', status='Draft',
        description=(str(r[4]).strip() if r[4] else None), guests_text=speakers, participants_text=(str(int(r[6])) if isinstance(r[6], float) and r[6].is_integer() else str(r[6]).strip() if r[6] not in (None, '') else None),
        start_date=start, when_text=when, venue=(str(r[8]).strip() if r[8] else None), sao_type=(str(r[2]).strip() if r[2] else 'Approval at Workplan Level'),
        committee_applying=applying, committee_size=(int(size) if applying and size else None), committee_reason=(str(r[11]).strip() if applying and r[11] not in (None, 'NA') else None),
        sao_funding_amount=(sao or 0), budget_club=club, budget_school=school, budget_other=('; '.join(other) or None), workplan_sn=(int(r[1]) if isinstance(r[1], (int, float)) else None),
        in_annual_workplan=True, has_guest_of_honour=bool(speakers)))
    print(f"{how:9} {body['name'][:38]:38} <- {str(r[3])[:60]}")

cols = list(rows[0].keys())
with open(out, 'w') as f:
    f.write(f'-- {len(rows)} workplan rows for {ay}, from SAO\'s Annual Workplan. Skips a row already imported (same body, year, title and row number), so it is safe to run again.\n')
    for row in rows:
        f.write(f"insert into activities.activities ({', '.join(cols)}) select {', '.join(q(row[c]) for c in cols)}\n"
                f"where not exists (select 1 from activities.activities x where x.ay = {q(ay)} and x.body_id = {q(row['body_id'])} and lower(x.title) = lower({q(row['title'])}) and x.workplan_sn is not distinct from {q(row['workplan_sn'])});\n")
print('rows:', len(rows), '->', out)

# Compact form: a few statements that read the rows from JSON (smaller to paste into the SQL editor). Written next to OUT as OUT.partN.sql.
TYPES = dict(body='text', ay='text', title='text', kind='text', status='text', description='text', guests_text='text', participants_text='text',
             start_date='date', when_text='text', venue='text', sao_type='text', committee_applying='boolean', committee_size='integer', committee_reason='text',
             sao_funding_amount='numeric', budget_club='numeric', budget_school='numeric', budget_other='text', workplan_sn='integer',
             in_annual_workplan='boolean', has_guest_of_honour='boolean')
recs = []
for row in rows:
    d = {k: v for k, v in row.items() if k != 'body_id'}
    d['body'] = row['body_id'][1]
    recs.append(d)
cols_ins = [c for c in TYPES if c != 'body']
for i in range(0, len(recs), 40):
    chunk = json.dumps(recs[i:i + 40], ensure_ascii=False, separators=(',', ':'))
    sql = (f"insert into activities.activities (body_id, {', '.join(cols_ins)})\n"
           f"select b.id, {', '.join('r.' + c for c in cols_ins)}\n"
           f"from jsonb_to_recordset($wp${chunk}$wp$::jsonb) as r({', '.join(k + ' ' + t for k, t in TYPES.items())})\n"
           f"join records.bodies b on b.name = r.body and b.status = 'Active'\n"
           f"where not exists (select 1 from activities.activities x where x.ay = r.ay and x.body_id = b.id and lower(x.title) = lower(r.title) and x.workplan_sn is not distinct from r.workplan_sn);\n")
    open(f'{out}.part{i // 40 + 1}.sql', 'w').write(sql)
    print('part', i // 40 + 1, len(sql), 'bytes')
