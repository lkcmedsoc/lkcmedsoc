-- Drive integration: each activity gets a folder in the MedSoc shared drive, with copies of the templates it needs.
-- The Supabase Edge Function `drive` does the Drive work (supabase/functions/drive). This file only adds where it keeps track.
-- Safe to run more than once.

-- 1. Where an activity's folder and files are
alter table activities.activities      add column if not exists drive_folder_id text;
alter table activities.checklist_items add column if not exists drive_file_id   text;

-- Last sync result per activity. Kept apart from activities so a sync doesn't touch updated_by or the change log.
create table if not exists activities.drive_sync (
  activity_id uuid primary key references activities.activities(id) on delete cascade,
  synced_at   timestamptz,
  error       text,
  folder_path text
);
alter table activities.drive_sync enable row level security;
drop policy if exists drive_sync_read on activities.drive_sync;
create policy drive_sync_read on activities.drive_sync for select to authenticated
  using (activities.can_see_activity(activity_id));
grant select on activities.drive_sync to authenticated;

-- 2. Folder IDs for the levels above an activity (committee, group, year). Only the function uses it.
create table if not exists activities.drive_folders (
  path       text primary key,          -- e.g. 'Local Community Involvement Committee/BDD/AY26/27'
  folder_id  text not null,
  created_at timestamptz not null default now()
);
alter table activities.drive_folders enable row level security;   -- no policies: service role only

-- 3. Which template each document is copied from
create table if not exists activities.drive_templates (
  doc_code   text primary key references activities.doc_types(code) on update cascade,
  file_id    text not null,             -- Drive file ID of the template
  convert_to text,                      -- 'document' | 'spreadsheet' | 'presentation' to turn an Office file into Google format, null to copy as is
  note       text,
  copy_title text                       -- name of the copy, before " - <activity title>"
);
alter table activities.drive_templates add column if not exists copy_title text;
alter table activities.drive_templates enable row level security;
drop policy if exists drive_templates_read on activities.drive_templates;
drop policy if exists drive_templates_write on activities.drive_templates;
create policy drive_templates_read on activities.drive_templates for select to authenticated using (true);
create policy drive_templates_write on activities.drive_templates for all to authenticated
  using (activities.is_exco()) with check (activities.is_exco());
grant select, insert, update, delete on activities.drive_templates to authenticated;

-- Templates in the shared drive (LKCMedSoc / Templates, rebuilt 2026-11-22). See "0 Start here: which form when" there.
-- Several checklist items share one file: B1 and B4 are both in the closing report; A2 and B2 in the budget sheet.
-- The drive function makes one copy per file and fills in {{TERM}}, {{AY}}, {{ACTIVITY}} and the rest.
-- SAO forms stay Word files because SAO wants them back as Word.
delete from activities.drive_templates where doc_code = 'C1';   -- C1 SCALA slide dropped: not in the Activities bylaw
insert into activities.drive_templates (doc_code, file_id, convert_to, copy_title, note) values
  ('A1',        '1-Fdx_REnUldEoS3KZveeabsxAo_XAOumYLTrxnUT_6Q', null,          'Proposal',              'Templates/Proposal'),
  ('B1',        '1X65QHJR0uBoNcQKNOJKSQY39h6jHjGX-uCGLZhjLZIM', null,          'Closing report',        'Templates/Closing report: write-up'),
  ('B4',        '1X65QHJR0uBoNcQKNOJKSQY39h6jHjGX-uCGLZhjLZIM', null,          'Closing report',        'Templates/Closing report: review'),
  ('A2',        '1JsvKm6brp48QtvRto7--FzMIBmgCHrXS2OMuMRAVZ50', null,          'Budget and accounts',   'Templates/Budget and accounts: Planned columns'),
  ('B2',        '1JsvKm6brp48QtvRto7--FzMIBmgCHrXS2OMuMRAVZ50', null,          'Budget and accounts',   'Templates/Budget and accounts: Actual columns'),
  ('A3',        '1IPJRc_XjlTFTvTDYZ7dH2bACQCKC2ZRxUKSbk33r_zU', null,          'Risk assessment',       'Templates/Risk assessment (NTU method)'),
  ('A4',        '1UwUgaHkLeUZ9jHwRZNQF104FAy1MaMNxejlAvJ4Klgc', null,          'Participant list',      'Templates/1 Proposal/A4 Student Participant List'),
  ('A5',        '1-ROUIk8eAop6TAi4MiobexdRpVOkvJ-T',            'spreadsheet', 'External visitors',     'Templates/1 Proposal/A5 External Visitors to CSB.xlsx'),
  ('A6',        '1evZFfm-kWTaMF-wVfUED2i38DuK-LO42',            'document',    'Indemnity form',        'Templates/1 Proposal/A6 Indemnity Form (Local).docx'),
  ('SAO_LOCAL', '1UAsiFqjj9hlQRfAPypwUCo9ZK3O9Qvlh',            null,          'SAO event application', 'Templates/2 SAO forms/SAO-SGOV-FM-001 Event Application Form.doc'),
  ('SAO_POST',  '10D1GlduZJU9CrL-jb-MIpFTdnw3hZkaq',            null,          'SAO post-event report', 'Templates/2 SAO forms/SAO-SGOV-FM-003 Post-Event Report.docx'),
  ('B3',        '18tZmFljjc0Be6QTjAdrr1fNSlQtavNS7H6zG3iECAY8', null,          'Letter of approval',    'Templates/4 Closing/B3 Financial Secretary''s Letter of Approval'),
  ('B5',        '1FF8JPovKgxoiUIPesrblGwVbzTykgdKH',            'document',    'Prize acknowledgement', 'Templates/4 Closing/B5 Acknowledgement of Prizes.docx')
on conflict (doc_code) do update set file_id = excluded.file_id, convert_to = excluded.convert_to, copy_title = excluded.copy_title, note = excluded.note;
-- Not mapped: SAO_CE (no current form), C1 (dropped). A6 Overseas, F1-F3, OEP/OCEP have no checklist code; people copy them from Templates.

-- 4. The "Template" link on the Paperwork tab points at the copies in the shared drive (two of the old links were binned)
update activities.doc_types d set template_url = 'https://drive.google.com/open?id=' || t.file_id
from activities.drive_templates t where t.doc_code = d.code;
