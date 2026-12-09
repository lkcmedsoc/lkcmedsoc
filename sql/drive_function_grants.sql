-- The Drive function (supabase/functions/drive) runs as the server-only service role. The activities schema had never
-- granted that role anything, so the function could not read an activity. Grant exactly what it uses. Safe to run again.
grant usage on schema activities to service_role;
grant select, update                 on activities.activities      to service_role;   -- read the activity; write its folder link
grant select, update                 on activities.checklist_items to service_role;   -- write each copy's link
grant select                         on activities.drive_templates to service_role;
grant select, insert, update         on activities.drive_sync      to service_role;
grant select, insert, update         on activities.drive_folders   to service_role;
grant select                         on activities.claims          to service_role;   -- the Treasurer's claims sheet
grant select, insert                 on activities.posts           to service_role;   -- Gazette drafts from closing reports
-- (records.body_managers is retired: the function reads records.exco_emails() for the ExCo accounts it shares with)
-- records.exco_emails() is defined in sql/body_managers_retire.sql and granted to service_role there.
